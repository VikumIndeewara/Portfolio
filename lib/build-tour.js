/*
 * build-tour.js — simultaneous agent-cursor replay
 *
 * Many cursors move at the same time. Each one flies to a component, drags a
 * selection box around it in its role's colour, shows a label, then lets go.
 * The tour walks the page section by section ("chapters").
 *
 * Usage:
 *   import { BuildTour } from './build-tour.js';
 *   const tour = new BuildTour({ steps, roles });
 *   tour.start();          // tour.skip() (or Escape) to stop; skip() is idempotent
 *
 * Options (besides steps/roles): stepDuration, stagger, scrollPause,
 *   onlyFirstVisit, onEnd, traceHref (adds a link in the bar), note (muted text in the bar).
 *
 * steps: [{ id, role, action, status, sections: ['About'], target?: 'css selector' }]
 * roles: { orchestrator: '#f4f4f5', 'implementation-worker': '#fb923c', ... }
 * Page:  every section needs data-section="About" etc.
 *        Optional: mark good box targets inside a section with data-tour-target.
 *
 * The page starts blank: every piece of content in a toured section is hidden,
 * and each one fades in the moment a cursor finishes drawing its box.
 * To avoid a flash of content before the script runs, add to <head>:
 *   a style rule:    html.bt-pending [data-section] *{opacity:0}
 *   an inline script: document.documentElement.classList.add('bt-pending');
 *     setTimeout(()=>document.documentElement.classList.remove('bt-pending'),6000)
 */

const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const hash = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const safeColor = (c, fallback = '#ccc') => (typeof c === 'string' && HEX_COLOR.test(c) ? c : fallback);

const STATUS_COLORS = { ok: '#a3e635', fixed: '#4ade80', error: '#f87171', retried: '#fbbf24' };

export class BuildTour {
  constructor({
    steps,
    roles,
    stepDuration = 4200,  // how long one cursor works on one box (ms)
    stagger = 260,        // delay between cursors starting in the same chapter (ms)
    scrollPause = 700,    // wait after scrolling before cursors start (ms)
    onlyFirstVisit = false,
    onEnd = () => {},
    traceHref,            // optional: adds a "Build trace" link to the bar
    note,                 // optional: small muted text at the end of the bar
  }) {
    this.steps = steps;
    this.roles = roles;
    this.opt = { stepDuration, stagger, scrollPause, onlyFirstVisit, traceHref, note };
    this.onEnd = onEnd;
    this.speed = 1;
    this.active = [];
    this.started = false;
    this.ended = false;
  }

  start() {
    if (this.started || this.ended) return;
    const done = () => document.documentElement.classList.remove('bt-pending');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return done();
    if (this.opt.onlyFirstVisit) {
      try { if (localStorage.getItem('buildTourSeen')) return done(); localStorage.setItem('buildTourSeen', '1'); } catch {}
    }
    this.#buildChapters();
    if (!this.chapters.length) return done();
    this.started = true;
    this.#mountUI(); // injects the stylesheet that #hideAll relies on
    this.#hideAll();
    done();
    document.addEventListener('keydown', this.#onKey);
    this.chapterIndex = -1;
    this.clock = 0;
    this.last = performance.now();
    this.#nextChapter();
    this.raf = requestAnimationFrame(this.#tick);
  }

  // Safe to call more than once and before start(); onEnd fires at most once,
  // and only if the tour actually ran.
  skip() {
    if (this.ended) return;
    this.ended = true;
    cancelAnimationFrame(this.raf);
    document.removeEventListener('keydown', this.#onKey);
    this.layer?.remove();
    this.bar?.remove();
    this.hidden?.forEach(el => this.#reveal(el, true));
    this.revealing?.forEach(el => el.removeAttribute('data-bt-revealing'));
    this.revealing?.clear();
    this.css?.remove();
    document.documentElement.classList.remove('bt-pending');
    if (this.started) this.onEnd();
  }

  #onKey = e => {
    if (e.key === 'Escape') this.skip();
  };

  /* ---------- planning ---------- */

  #buildChapters() {
    const sections = [...document.querySelectorAll('[data-section]')];
    this.chapters = sections
      .map(el => {
        // a step listing several sections appears in each of them
        const steps = this.steps.filter(s => (s.sections || []).includes(el.dataset.section));
        return { name: el.dataset.section, el, steps, plan: steps.length ? this.#plan(steps, el) : [] };
      })
      .filter(c => c.steps.length);
  }

  // Every visible piece of content in a section: [data-tour-target] elements,
  // plus any other text/image/button block that is not inside one of them.
  static contentBlocks(sectionEl) {
    const marked = [...sectionEl.querySelectorAll('[data-tour-target]')];
    const isBlock = e =>
      /^(IMG|SVG|VIDEO|CANVAS|BUTTON|INPUT|A|PICTURE)$/i.test(e.tagName) ||
      [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    const auto = [...sectionEl.querySelectorAll('*')].filter(e =>
      isBlock(e) && !e.closest('[data-tour-target]') && e.getClientRects().length);
    const all = [...marked, ...auto];
    // keep only the outermost: drop blocks that sit inside another block
    return all.filter(e => !all.some(o => o !== e && o.contains(e)));
  }

  // Give each step one or more elements to box and reveal, so that every block
  // in the section is revealed by some cursor. Blocks go out in page order.
  #plan(steps, sectionEl) {
    const pool = BuildTour.contentBlocks(sectionEl);
    const fixed = steps.map(s => s.target && (sectionEl.querySelector(s.target)));
    const free = pool.filter(e => !fixed.some(f => f && (f === e || f.contains(e))));
    const open = steps.map((s, i) => (fixed[i] ? null : i)).filter(i => i !== null);
    const groups = steps.map((s, i) => (fixed[i] ? [fixed[i]] : []));
    if (open.length) {
      if (free.length <= open.length) {
        // more cursors than blocks: later cursors revisit blocks (a "review pass")
        open.forEach((si, k) => groups[si].push(free.length ? free[k % free.length] : sectionEl));
      } else {
        // fewer cursors than blocks: each cursor takes a run of neighbouring blocks
        open.forEach((si, k) => {
          const a = Math.floor((k * free.length) / open.length);
          const b = Math.floor(((k + 1) * free.length) / open.length);
          groups[si].push(...free.slice(a, b));
        });
      }
    }
    return steps.map((step, i) => ({ step, els: groups[i] }));
  }

  // Hiding is done with attributes + !important rules from the injected
  // stylesheet, never inline styles, so it cannot fight the page's own
  // animations (e.g. framer-motion writing inline opacity/transform).
  #hideAll() {
    this.hidden = new Set();
    this.revealing = new Set();
    for (const ch of this.chapters) for (const p of ch.plan) for (const el of p.els) {
      if (el === ch.el || this.hidden.has(el)) continue;
      el.setAttribute('data-bt-hidden', '');
      this.hidden.add(el);
    }
  }

  #reveal(el, instant = false) {
    if (!this.hidden?.has(el)) return;
    this.hidden.delete(el);
    el.removeAttribute('data-bt-hidden');
    if (instant) return;
    // CSS animation (opacity + individual `translate`) overrides inline opacity
    // while it runs and leaves the inline `transform` untouched.
    el.setAttribute('data-bt-revealing', '');
    this.revealing.add(el);
    const finish = () => {
      if (!this.revealing.delete(el)) return;
      el.removeAttribute('data-bt-revealing');
      el.removeEventListener('animationend', onEnd);
    };
    const onEnd = e => { if (e.target === el && e.animationName === 'bt-in') finish(); };
    el.addEventListener('animationend', onEnd);
    setTimeout(finish, 500);
  }

  // Box around a group of elements
  static groupRect(els) {
    const rs = els.map(BuildTour.tightRect);
    const l = Math.min(...rs.map(r => r.left)), t = Math.min(...rs.map(r => r.top));
    const r = Math.max(...rs.map(r => r.right)), b = Math.max(...rs.map(r => r.bottom));
    return { left: l, top: t, width: r - l, height: b - t };
  }

  // Text blocks (h1, p, div of text) stretch to full width; box the actual text instead.
  // Marked targets, images, buttons and links keep their own box.
  static tightRect(el) {
    const r = el.getBoundingClientRect();
    if (el.hasAttribute('data-tour-target') || /^(IMG|SVG|VIDEO|CANVAS|BUTTON|INPUT|A|PICTURE)$/i.test(el.tagName)) return r;
    const range = document.createRange();
    range.selectNodeContents(el);
    const t = range.getBoundingClientRect();
    return t.width > 0 ? t : r;
  }

  /* ---------- UI ---------- */

  #mountUI() {
    const css = document.createElement('style');
    css.textContent = `
      .bt-layer{position:absolute;left:0;top:0;pointer-events:none;z-index:9999;overflow:hidden}
      [data-bt-hidden]{opacity:0!important;transition:none!important}
      [data-bt-revealing]{animation:bt-in .45s ease both}
      @keyframes bt-in{from{opacity:0;translate:0 6px}to{opacity:1;translate:0 0}}
      .bt-box{position:absolute;border:1.5px solid var(--c);background:color-mix(in srgb,var(--c) 7%,transparent);box-sizing:border-box}
      .bt-h{position:absolute;width:6px;height:6px;background:var(--c);transform:translate(-50%,-50%)}
      .bt-cur{position:absolute;left:0;top:0;width:18px;height:18px;will-change:transform}
      .bt-cur svg{display:block;filter:drop-shadow(0 1px 1px rgba(0,0,0,.4))}
      .bt-pill{position:absolute;left:16px;top:18px;white-space:nowrap;font:600 11px/1 ui-monospace,Menlo,monospace;
        padding:4px 6px;border-radius:4px;background:var(--c);color:#111;display:flex;gap:6px;align-items:center;
        max-width:min(340px,calc(100vw - 32px));overflow:hidden;text-overflow:ellipsis}
      .bt-st{padding:2px 4px;border-radius:3px;background:#111;color:var(--s)}
      .bt-bar{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:10000;display:flex;flex-wrap:wrap;justify-content:center;
        gap:6px 14px;align-items:center;box-sizing:border-box;width:max-content;max-width:calc(100vw - 24px);
        background:#111;color:#ddd;font:500 12px ui-monospace,Menlo,monospace;padding:8px 14px;border-radius:999px;box-shadow:0 6px 24px rgba(0,0,0,.3)}
      @media (max-width:640px){.bt-bar{border-radius:16px}}
      .bt-bar button,.bt-bar a{all:unset;cursor:pointer;color:#fff;text-decoration:underline}
      .bt-bar button:focus-visible,.bt-bar a:focus-visible{outline:2px solid #fff;outline-offset:2px}
      .bt-note{color:#8a8a8a;font-size:11px}
      .bt-dots{display:flex;gap:3px}.bt-dots i{width:6px;height:6px;border-radius:50%;opacity:.25}.bt-dots i.on{opacity:1}`;
    document.head.appendChild(css);
    this.css = css;

    this.layer = document.createElement('div');
    this.layer.className = 'bt-layer';
    document.body.appendChild(this.layer);
    this.#sizeLayer();

    this.bar = document.createElement('div');
    this.bar.className = 'bt-bar';
    this.bar.innerHTML = `<span class="bt-dots"></span><span class="bt-working"></span>
      <span class="bt-chap"></span><button class="bt-speed">1×</button><button class="bt-skip">Skip tour</button>`;
    if (this.opt.traceHref) {
      const link = document.createElement('a');
      link.className = 'bt-trace';
      link.setAttribute('href', this.opt.traceHref);
      link.textContent = 'Build trace';
      this.bar.appendChild(link);
    }
    if (this.opt.note) {
      const note = document.createElement('span');
      note.className = 'bt-note';
      note.textContent = this.opt.note;
      this.bar.appendChild(note);
    }
    document.body.appendChild(this.bar);
    this.bar.querySelector('.bt-skip').onclick = () => this.skip();
    this.bar.querySelector('.bt-speed').onclick = e => {
      this.speed = this.speed === 1 ? 2 : 1;
      e.target.textContent = this.speed + '×';
    };
    this.roleCounters = {};
  }

  // Never wider than the viewport (no horizontal page scroll); overflow is clipped.
  #sizeLayer() {
    const de = document.documentElement;
    this.layerW = de.clientWidth;
    this.layer.style.width = this.layerW + 'px';
    this.layer.style.height = de.scrollHeight + 'px';
  }

  #spawn({ step, els }, startAt, viewTop) {
    const color = safeColor(this.roles[step.role]);
    const n = (this.roleCounters[step.role] = (this.roleCounters[step.role] || 0) + 1);
    // the box is measured lazily on the cursor's first frame (see #measure), once
    // smooth scrolling and the page's own reveal transforms have settled
    // cursors enter from a random spot inside the viewport we are scrolling to
    const h = hash(step.id + n);
    const from = { x: (h % 1000) / 1000 * innerWidth, y: viewTop + ((h >> 10) % 1000) / 1000 * innerHeight };

    const boxEl = document.createElement('div');
    boxEl.className = 'bt-box';
    boxEl.style.setProperty('--c', color);
    boxEl.innerHTML = '<i class="bt-h"></i><i class="bt-h"></i><i class="bt-h"></i><i class="bt-h"></i>';
    boxEl.style.opacity = 0;

    const cur = document.createElement('div');
    cur.className = 'bt-cur';
    cur.style.setProperty('--c', color);
    cur.style.setProperty('--s', STATUS_COLORS[step.status] || '#ddd');
    // static markup only; the colour is a validated hex value
    cur.innerHTML = `<svg viewBox="0 0 18 18" width="18" height="18"><path d="M2 1l13 7-6 1.5L6 16z" fill="${color}" stroke="#111" stroke-width="1"/></svg>`;
    const pill = document.createElement('span');
    pill.className = 'bt-pill';
    const label = document.createElement('span');
    label.textContent = `${step.role}-${n} · ${step.action}`;
    const st = document.createElement('span');
    st.className = 'bt-st';
    st.hidden = true;
    st.textContent = String(step.status ?? '');
    pill.append(label, st);
    cur.appendChild(pill);
    cur.style.opacity = 0;

    this.layer.append(boxEl, cur);
    this.active.push({ step, els, box: null, from, boxEl, cur, pill, pillW: 0, startAt, st, stShown: false, revealed: false });
  }

  #measure(a) {
    const r = BuildTour.groupRect(a.els);
    const pad = 6;
    a.box = {
      x: r.left + scrollX - pad, y: r.top + scrollY - pad,
      w: r.width + pad * 2, h: r.height + pad * 2,
    };
  }

  /* ---------- timeline ---------- */

  #nextChapter() {
    this.chapterIndex++;
    const ch = this.chapters[this.chapterIndex];
    if (!ch) { this.chapterEnd = Infinity; return; }
    const top = ch.el.getBoundingClientRect().top + scrollY - 60;
    scrollTo({ top, behavior: 'smooth' });
    this.#sizeLayer();
    const { stepDuration, stagger, scrollPause } = this.opt;
    const begin = this.clock + scrollPause;
    ch.plan.forEach((p, i) => this.#spawn(p, begin + i * stagger, top));
    // next chapter starts when the last cursor here is ~70% done, so they overlap a little
    this.chapterEnd = begin + (ch.steps.length - 1) * stagger + stepDuration * 0.7;
    this.#renderBar();
  }

  #renderBar() {
    const dots = this.bar.querySelector('.bt-dots');
    if (!dots.children.length) {
      dots.innerHTML = this.chapters.map(() => '<i></i>').join('');
    }
    [...dots.children].forEach((d, i) => {
      d.className = i <= this.chapterIndex ? 'on' : '';
      d.style.background = Object.values(this.roles)[i % Object.values(this.roles).length];
    });
    const ch = this.chapters[this.chapterIndex];
    this.bar.querySelector('.bt-chap').textContent =
      ch ? `${ch.name} ${this.chapterIndex + 1} / ${this.chapters.length}` : '';
  }

  #tick = now => {
    this.clock += (now - this.last) * this.speed;
    this.last = now;
    if (this.clock >= this.chapterEnd) this.#nextChapter();

    const D = this.opt.stepDuration;
    let working = 0;
    this.active = this.active.filter(a => {
      const t = (this.clock - a.startAt) / D;
      if (t < 0) return true;
      if (t > 1) { a.els.forEach(e => this.#reveal(e)); a.boxEl.remove(); a.cur.remove(); return false; }
      working++;
      if (!a.box) this.#measure(a);
      this.#draw(a, t);
      return true;
    });

    this.bar.querySelector('.bt-working').textContent = `${working} agents working`;
    if (this.chapterIndex >= this.chapters.length && !this.active.length) return this.skip();
    this.raf = requestAnimationFrame(this.#tick);
  };

  // One cursor's life, t = 0..1:
  // 0.00–0.28 fly to the box's top-left corner (curved path)
  // 0.28–0.58 drag to bottom-right, box grows with the cursor
  // 0.58–0.82 hold, status chip appears
  // 0.82–1.00 box fades, cursor drifts off and fades
  #draw(a, t) {
    const { box, from } = a;
    let x, y, bw = 0, bh = 0, boxOpacity = 1, curOpacity = 1;

    if (t < 0.28) {
      const k = ease(t / 0.28);
      const midX = (from.x + box.x) / 2 + (box.y - from.y) * 0.15; // slight arc
      const midY = (from.y + box.y) / 2 - (box.x - from.x) * 0.15;
      x = (1 - k) ** 2 * from.x + 2 * (1 - k) * k * midX + k * k * box.x;
      y = (1 - k) ** 2 * from.y + 2 * (1 - k) * k * midY + k * k * box.y;
      boxOpacity = 0;
      curOpacity = clamp(t / 0.06);
    } else if (t < 0.58) {
      const k = ease((t - 0.28) / 0.3);
      bw = box.w * k; bh = box.h * k;
      x = box.x + bw; y = box.y + bh;
    } else if (t < 0.82) {
      // box is fully drawn: the component appears inside it
      if (!a.revealed) { a.revealed = true; a.els.forEach(e => this.#reveal(e)); }
      bw = box.w; bh = box.h;
      x = box.x + box.w; y = box.y + box.h;
      if (!a.stShown) { a.st.hidden = false; a.stShown = true; a.pillW = 0; }
    } else {
      const k = ease((t - 0.82) / 0.18);
      bw = box.w; bh = box.h;
      x = box.x + box.w + 40 * k; y = box.y + box.h + 30 * k;
      boxOpacity = 1 - k; curOpacity = 1 - k;
    }

    a.cur.style.transform = `translate(${x}px,${y}px)`;
    // flip the pill to the cursor's left when it would overflow the layer
    if (!a.pillW) a.pillW = a.pill.offsetWidth;
    a.pill.style.left = x + 16 + a.pillW > this.layerW ? -(a.pillW + 4) + 'px' : '';
    a.cur.style.opacity = curOpacity;
    const s = a.boxEl.style;
    s.left = box.x + 'px'; s.top = box.y + 'px';
    s.width = bw + 'px'; s.height = bh + 'px';
    s.opacity = boxOpacity;
    // corner handles
    const hs = a.boxEl.children;
    const pts = [[0, 0], [bw, 0], [0, bh], [bw, bh]];
    for (let i = 0; i < 4; i++) { hs[i].style.left = pts[i][0] + 'px'; hs[i].style.top = pts[i][1] + 'px'; }
  }
}
