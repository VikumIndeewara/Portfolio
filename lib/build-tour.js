/*
 * build-tour.js — simultaneous agent-cursor replay
 *
 * Many cursors move at the same time. Each one flies to a component, drags a
 * selection box around it in its role's colour, shows a label, then lets go.
 * The tour walks the page section by section ("chapters"). It is deliberately
 * a little messy: cursors wobble and overshoot, thin lines connect nearby
 * cursors, and short-lived decorative "noise" flickers around the viewport.
 *
 * Usage:
 *   import { BuildTour } from './build-tour.js';
 *   const tour = new BuildTour({ steps, roles });
 *   tour.start();          // tour.skip() (or Escape) to stop; skip() is idempotent
 *   tour.replay();         // run again (ignores onlyFirstVisit)
 *   tour.destroy();        // stop and remove everything, incl. the replay button
 *
 * Options (besides steps/roles): stepDuration, stagger, scrollPause,
 *   chapterOverlap, scrollDuration, onlyFirstVisit, onEnd,
 *   traceHref (adds a link in the bar), note (muted text in the bar),
 *   replayButton (show a floating "Replay animation" button after the tour ends),
 *   onStart(chapterNames) at the start of every run (incl. replay),
 *   onChapter({ name, index, total, phase: 'start'|'done', skipped? }) — 'done' once
 *     every cursor of that chapter has finished (on skip: fired synchronously for
 *     all unfinished chapters, with skipped: true),
 *   onFinish('complete'|'skip') after the run ends. destroy() fires none of these.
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
const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
// overshoots past 1 and settles back: the cursor flies a little past its target
const easeOutBack = (t, s = 1.6) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const hash = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const safeColor = (c, fallback = '#ccc') => (typeof c === 'string' && HEX_COLOR.test(c) ? c : fallback);

const STATUS_COLORS = { ok: '#a3e635', fixed: '#4ade80', error: '#f87171', retried: '#fbbf24' };
const SVG_NS = 'http://www.w3.org/2000/svg';
const GLYPHS = ['{ }', '</>', 'ok', '✓', '#', '=>', '++', 'fix', '0x1f', '~/', '[ ]', '//'];
const NOISE_MAX = 10;
const BAR_CLEARANCE = 96; // keep noise out of the bottom strip where the bar sits

export class BuildTour {
  constructor({
    steps,
    roles,
    stepDuration = 2000,   // how long one cursor works on one box (ms)
    stagger = 100,         // delay between cursors starting in the same chapter (ms)
    scrollPause = 250,     // wait after a chapter's scroll starts before cursors start (ms)
    chapterOverlap = 0.5,  // next chapter starts when the last cursor is this far done
    scrollDuration = 350,  // scroll tween between chapters (ms, engine clock)
    onlyFirstVisit = false,
    replayButton = true,
    onEnd = () => {},
    onStart,               // (chapterNames: string[]) => void, every run
    onChapter,             // ({ name, index, total, phase, skipped? }) => void
    onFinish,              // (reason: 'complete' | 'skip') => void
    traceHref,             // optional: adds a "Build trace" link to the bar
    note,                  // optional: small muted text at the end of the bar
  }) {
    this.steps = steps;
    this.roles = roles;
    this.opt = {
      stepDuration, stagger, scrollPause, chapterOverlap, scrollDuration,
      onlyFirstVisit, replayButton, traceHref, note,
    };
    this.onEnd = onEnd;
    this.hooks = { onStart, onChapter, onFinish };
    this.speed = 1;
    this.active = [];
    this.started = false;  // a run is (or was) in progress
    this.ended = false;    // the current run has finished (or skip() came before start())
    this.disposed = false; // destroy() was called: never show anything again
    this.completing = false; // the run reached its natural end (skip() is called internally)
  }

  // Observer callbacks must never break the engine.
  #emit(name, arg) {
    const fn = this.hooks[name];
    if (typeof fn !== 'function') return;
    try { fn(arg); } catch (err) { console.error(err); }
  }

  #chapterDone(i, skipped = false) {
    if (this.chapterDoneFlags[i]) return;
    this.chapterDoneFlags[i] = true;
    const ch = this.chapters[i];
    this.#emit('onChapter', {
      name: ch.name, index: i, total: this.chapters.length, phase: 'done', ...(skipped ? { skipped: true } : {}),
    });
  }

  start() {
    if (this.started || this.ended || this.disposed) return;
    if (this.opt.onlyFirstVisit) {
      try {
        if (localStorage.getItem('buildTourSeen')) return BuildTour.#clearPending();
      } catch {}
    }
    if (this.#run() && this.opt.onlyFirstVisit) {
      try { localStorage.setItem('buildTourSeen', '1'); } catch {}
    }
  }

  // Plays the tour again from the top, regardless of onlyFirstVisit.
  // No-op while a run is in progress or after destroy().
  replay() {
    if (this.disposed || (this.started && !this.ended)) return;
    this.#removeReplay();
    this.started = false;
    this.ended = false;
    scrollTo({ top: 0, behavior: 'instant' });
    this.#run();
  }

  // Ends a running tour (shows the replay button), or removes the replay
  // button if the tour already ended. Safe to call more than once and before
  // start(); onEnd fires once per run, and only if that run actually started.
  skip() {
    if (!this.started) { this.ended = true; return; }
    if (this.ended) { this.#removeReplay(); return; }
    this.ended = true;
    const reason = this.completing ? 'complete' : 'skip';
    this.completing = false;
    cancelAnimationFrame(this.raf);
    cancelAnimationFrame(this.resizeRaf);
    this.resizeRaf = 0;
    this.scrollTw = null;
    document.removeEventListener('keydown', this.#onKey);
    removeEventListener('resize', this.#onResize);
    const hadFocus = !!this.bar?.contains(document.activeElement);
    this.layer?.remove();
    this.bar?.remove();
    this.active = [];
    this.noise = [];
    this.hidden?.forEach(el => this.#reveal(el, true));
    this.revealing?.forEach(el => el.removeAttribute('data-bt-revealing'));
    this.revealing?.clear();
    BuildTour.#clearPending();
    if (hadFocus) BuildTour.#focusMain();
    this.onEnd();
    if (!this.disposed) {
      // chapters that never finished are reported done (in order) before onFinish
      for (let i = 0; i < this.chapters.length; i++) this.#chapterDone(i, true);
      this.#emit('onFinish', reason);
    }
    if (!this.disposed && this.opt.replayButton) this.#showReplay();
    else this.#removeCss();
  }

  // Stops everything for good (e.g. component unmount): no replay button, no onEnd after this.
  destroy() {
    if (this.disposed) return;
    this.disposed = true;
    this.skip();
    this.#removeReplay();
  }

  static #clearPending() {
    document.documentElement.classList.remove('bt-pending');
  }

  // Shared by start() and replay(). Returns true if a run began.
  #run() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { BuildTour.#clearPending(); return false; }
    this.#buildChapters();
    if (!this.chapters.length) { BuildTour.#clearPending(); return false; }
    this.started = true;
    this.ended = false;
    this.completing = false;
    this.speed = 1;
    // cursors still to finish per chapter; a chapter is 'done' when its count hits 0
    this.chapterLeft = this.chapters.map(c => c.plan.length);
    this.chapterDoneFlags = this.chapters.map(() => false);
    this.active = [];
    this.noise = [];
    this.workingN = -1;
    this.lastOrch = null;
    this.scrollTw = null;
    this.uid = 0;
    this.#mountUI(); // injects the stylesheet that #hideAll relies on
    this.#hideAll();
    BuildTour.#clearPending();
    document.addEventListener('keydown', this.#onKey);
    addEventListener('resize', this.#onResize);
    this.chapterIndex = -1;
    this.clock = 0;
    this.noiseNext = 120;
    this.last = performance.now();
    this.#emit('onStart', this.chapters.map(c => c.name));
    this.#nextChapter();
    this.raf = requestAnimationFrame(this.#tick);
    return true;
  }

  // Ignore an Escape another handler already consumed (e.g. closing a menu).
  #onKey = e => {
    if (e.key === 'Escape' && !e.defaultPrevented) this.skip();
  };

  // Re-fit the layer and re-measure active boxes/pills on the next frame.
  #onResize = () => {
    if (this.resizeRaf) return;
    this.resizeRaf = requestAnimationFrame(() => {
      this.resizeRaf = 0;
      if (this.ended) return;
      this.#sizeLayer();
      for (const a of this.active) { a.box = null; a.pillW = 0; }
    });
  };

  // An element holding focus is being removed: move focus to <main> instead of <body>.
  static #focusMain() {
    const main = document.querySelector('main');
    if (!main) return;
    if (!main.hasAttribute('tabindex')) {
      main.setAttribute('tabindex', '-1');
      main.style.outline = 'none';
      main.addEventListener('blur', () => {
        main.removeAttribute('tabindex');
        main.style.outline = '';
      }, { once: true });
    }
    main.focus({ preventScroll: true });
  }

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
      el.removeEventListener('animationend', onEnd);
      if (!this.revealing.delete(el)) return;
      el.removeAttribute('data-bt-revealing');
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
    if (!this.css) {
      const css = document.createElement('style');
      css.textContent = BuildTour.#STYLES;
      document.head.appendChild(css);
      this.css = css;
    }

    this.layer = document.createElement('div');
    this.layer.className = 'bt-layer';
    this.layer.setAttribute('aria-hidden', 'true');
    this.links = document.createElementNS(SVG_NS, 'svg');
    this.links.setAttribute('class', 'bt-links');
    this.links.setAttribute('aria-hidden', 'true');
    this.layer.appendChild(this.links);
    this.linePool = [];
    document.body.appendChild(this.layer);
    this.#sizeLayer();

    this.bar = document.createElement('div');
    this.bar.className = 'bt-bar';
    this.bar.setAttribute('role', 'region');
    this.bar.setAttribute('aria-label', 'Build tour');
    this.bar.innerHTML = `<span class="bt-dots" aria-hidden="true"></span><span class="bt-working"></span>
      <span class="bt-chap"></span><button class="bt-speed" aria-label="Playback speed 1×">1×</button><button class="bt-skip">Skip tour</button>
      <span class="bt-hint">Esc to skip</span>`;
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
    // first in <body> so keyboard users reach Skip early (position:fixed, so no visual change)
    document.body.prepend(this.bar);
    this.workingEl = this.bar.querySelector('.bt-working');
    this.bar.querySelector('.bt-skip').onclick = () => this.skip();
    this.bar.querySelector('.bt-speed').onclick = e => {
      this.speed = this.speed === 1 ? 2 : 1;
      e.currentTarget.textContent = this.speed + '×';
      e.currentTarget.setAttribute('aria-label', `Playback speed ${this.speed}×`);
    };
    this.roleCounters = {};
  }

  #removeCss() {
    this.css?.remove();
    this.css = null;
  }

  // Floating button shown after a run ends. Not focused automatically; it is
  // simply reachable by keyboard (last in <body>).
  #showReplay() {
    if (this.replayEl) return;
    const wrap = document.createElement('div');
    wrap.className = 'bt-replay';
    const go = document.createElement('button');
    go.type = 'button';
    go.className = 'bt-rp-go';
    go.innerHTML = '<span aria-hidden="true">↻</span> Replay animation';
    go.onclick = () => this.replay();
    const x = document.createElement('button');
    x.type = 'button';
    x.className = 'bt-rp-x';
    x.setAttribute('aria-label', 'Dismiss replay button');
    x.textContent = '×';
    x.onclick = () => this.#removeReplay();
    wrap.append(go, x);
    document.body.appendChild(wrap);
    this.replayEl = wrap;
  }

  #removeReplay() {
    const el = this.replayEl;
    if (el) {
      this.replayEl = null;
      const hadFocus = el.contains(document.activeElement);
      el.remove();
      if (hadFocus) BuildTour.#focusMain();
    }
    // the stylesheet stays only while a run is in progress
    if (!this.started || this.ended) this.#removeCss();
  }

  // Never wider than the viewport (no horizontal page scroll); overflow is clipped.
  #sizeLayer() {
    const de = document.documentElement;
    this.layerW = de.clientWidth;
    this.layerH = de.scrollHeight;
    this.layer.style.width = this.layerW + 'px';
    this.layer.style.height = this.layerH + 'px';
    this.links.setAttribute('width', this.layerW);
    this.links.setAttribute('height', this.layerH);
  }

  #spawn({ step, els }, startAt, viewTop, chapter) {
    const color = safeColor(this.roles[step.role]);
    const n = (this.roleCounters[step.role] = (this.roleCounters[step.role] || 0) + 1);
    // the box is measured lazily on the cursor's first frame (see #measure), once
    // scrolling and the page's own reveal transforms have settled
    // cursors enter from a random spot inside the viewport we are scrolling to
    const h = hash(step.id + n);
    const from = { x: (h % 1000) / 1000 * innerWidth, y: viewTop + ((h >> 10) % 1000) / 1000 * innerHeight };
    // per-cursor wobble: amplitude (px), number of half-waves, phase
    const wob = { amp: 5 + (h >> 4) % 10, waves: 2 + (h >> 8) % 3, phase: ((h >> 12) % 628) / 100 };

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
    const who = document.createElement('b');
    who.textContent = `${step.role}-${n}`;
    label.append(who, ` · ${step.action}`);
    const st = document.createElement('span');
    st.className = 'bt-st';
    st.hidden = true;
    st.textContent = String(step.status ?? '');
    pill.append(label, st);
    cur.appendChild(pill);
    cur.style.opacity = 0;

    this.layer.append(boxEl, cur);
    const a = {
      id: ++this.uid, h, color, wob, step, els, box: null, from, boxEl, cur, pill, pillW: 0, startAt, chapter,
      st, stShown: false, revealed: false, px: from.x, py: from.y, op: 0,
    };
    this.active.push(a);
    if (step.role === 'orchestrator') this.lastOrch = a;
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
    this.#sizeLayer();
    const maxTop = Math.max(0, document.documentElement.scrollHeight - innerHeight);
    const top = clamp(ch.el.getBoundingClientRect().top + scrollY - 60, 0, maxTop);
    // custom tween on the engine clock, so the 2× toggle speeds scrolling too
    this.scrollTw = { from: scrollY, to: top, at: this.clock };
    const { stepDuration, stagger, scrollPause, chapterOverlap } = this.opt;
    const begin = this.clock + scrollPause;
    ch.plan.forEach((p, i) => this.#spawn(p, begin + i * stagger, top, this.chapterIndex));
    // next chapter starts when the last cursor here is partly done, so chapters overlap
    this.chapterEnd = begin + (ch.steps.length - 1) * stagger + stepDuration * chapterOverlap;
    this.#renderBar();
    this.#emit('onChapter', {
      name: ch.name, index: this.chapterIndex, total: this.chapters.length, phase: 'start',
    });
  }

  #stepScroll() {
    const tw = this.scrollTw;
    if (!tw) return;
    const k = clamp((this.clock - tw.at) / this.opt.scrollDuration);
    // 'instant' so html{scroll-behavior:smooth} does not fight the tween
    scrollTo({ top: tw.from + (tw.to - tw.from) * easeOutCubic(k), behavior: 'instant' });
    if (k >= 1) this.scrollTw = null;
  }

  #renderBar() {
    const dots = this.bar.querySelector('.bt-dots');
    if (!dots.children.length) {
      dots.innerHTML = this.chapters.map(() => '<i></i>').join('');
    }
    [...dots.children].forEach((d, i) => {
      d.className = i < this.chapterIndex ? 'on' : i === this.chapterIndex ? 'on cur' : '';
      d.style.setProperty('--c', safeColor(Object.values(this.roles)[i % Object.values(this.roles).length]));
    });
    const ch = this.chapters[this.chapterIndex];
    this.bar.querySelector('.bt-chap').textContent =
      ch ? `${ch.name} ${this.chapterIndex + 1} / ${this.chapters.length}` : '';
  }

  #tick = now => {
    this.clock += (now - this.last) * this.speed;
    this.last = now;
    if (this.clock >= this.chapterEnd) this.#nextChapter();
    this.#stepScroll();

    const D = this.opt.stepDuration;
    let working = 0;
    const finished = [];
    this.active = this.active.filter(a => {
      const t = (this.clock - a.startAt) / D;
      if (t < 0) return true;
      if (t > 1) {
        a.els.forEach(e => this.#reveal(e)); a.boxEl.remove(); a.cur.remove();
        finished.push(a.chapter);
        return false;
      }
      working++;
      if (!a.box) this.#measure(a);
      this.#draw(a, t);
      return true;
    });
    for (const i of finished) if (--this.chapterLeft[i] === 0) this.#chapterDone(i);
    if (this.ended) return; // an onChapter observer ended the run
    this.#drawLinks();
    this.#stepNoise();

    if (working !== this.workingN) {
      this.workingN = working;
      this.workingEl.textContent = `${working} agents working`;
    }
    if (this.chapterIndex >= this.chapters.length && !this.active.length) {
      this.completing = true;
      return this.skip();
    }
    this.raf = requestAnimationFrame(this.#tick);
  };

  // One cursor's life, t = 0..1:
  // 0.00–0.26 fly to the box's top-left corner (curved, wobbly path that overshoots)
  // 0.26–0.56 drag to bottom-right, box grows with the (jittery) cursor
  // 0.56–0.80 hold, status chip appears
  // 0.80–1.00 box fades, cursor drifts off and fades
  #draw(a, t) {
    const { box, from, wob } = a;
    let x, y, bw = 0, bh = 0, boxOpacity = 1, curOpacity = 1;

    if (t < 0.26) {
      const u = t / 0.26;
      const k = easeOutBack(u);
      const dx = box.x - from.x, dy = box.y - from.y;
      const midX = (from.x + box.x) / 2 + dy * 0.15; // slight arc
      const midY = (from.y + box.y) / 2 - dx * 0.15;
      x = (1 - k) ** 2 * from.x + 2 * (1 - k) * k * midX + k * k * box.x;
      y = (1 - k) ** 2 * from.y + 2 * (1 - k) * k * midY + k * k * box.y;
      // sideways wobble, zero at both ends of the flight
      const len = Math.hypot(dx, dy) || 1;
      const w = wob.amp * Math.sin(u * Math.PI * wob.waves + wob.phase) * Math.sin(u * Math.PI);
      x += (-dy / len) * w;
      y += (dx / len) * w;
      boxOpacity = 0;
      curOpacity = clamp(t / 0.05);
    } else if (t < 0.56) {
      const k = ease((t - 0.26) / 0.3);
      bw = box.w * k; bh = box.h * k;
      x = box.x + bw + rand(-1.5, 1.5); y = box.y + bh + rand(-1.5, 1.5);
    } else if (t < 0.8) {
      // box is fully drawn: the component appears inside it
      if (!a.revealed) { a.revealed = true; a.els.forEach(e => this.#reveal(e)); }
      bw = box.w; bh = box.h;
      x = box.x + box.w; y = box.y + box.h;
      if (!a.stShown) { a.st.hidden = false; a.stShown = true; a.pillW = 0; }
    } else {
      const k = ease((t - 0.8) / 0.2);
      bw = box.w; bh = box.h;
      x = box.x + box.w + 40 * k; y = box.y + box.h + 30 * k;
      boxOpacity = 1 - k; curOpacity = 1 - k;
    }

    a.px = x; a.py = y; a.op = curOpacity;
    a.cur.style.transform = `translate(${x}px,${y}px)`;
    // flip the pill to the cursor's left when it would overflow the layer,
    // then clamp it so neither edge leaves the layer (4px inset)
    if (!a.pillW) a.pillW = a.pill.offsetWidth;
    let rel = x + 16 + a.pillW > this.layerW ? -(a.pillW + 4) : 16;
    rel = Math.max(4 - x, Math.min(rel, this.layerW - a.pillW - 4 - x));
    a.pill.style.left = rel + 'px';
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

  /* ---------- mess: connector lines + noise ---------- */

  // Thin diagonal lines: each visible cursor to its 1–2 nearest neighbours,
  // plus a faint line to the newest orchestrator cursor. <line>s are pooled.
  #drawLinks() {
    const pts = this.active.filter(a => a.box && a.op > 0.08);
    const seen = new Set();
    let n = 0;
    const put = (a, b, alpha) => {
      const key = a.id < b.id ? `${a.id}:${b.id}` : `${b.id}:${a.id}`;
      if (seen.has(key)) return;
      seen.add(key);
      let ln = this.linePool[n];
      if (!ln) {
        ln = document.createElementNS(SVG_NS, 'line');
        ln.setAttribute('stroke-width', '1');
        this.links.appendChild(ln);
        this.linePool.push(ln);
      }
      n++;
      // tip of the cursor arrow is at (2,1); jitter the ends so lines look scrappy
      ln.setAttribute('x1', (a.px + 2 + rand(-2.5, 2.5)).toFixed(1));
      ln.setAttribute('y1', (a.py + 1 + rand(-2.5, 2.5)).toFixed(1));
      ln.setAttribute('x2', (b.px + 2 + rand(-2.5, 2.5)).toFixed(1));
      ln.setAttribute('y2', (b.py + 1 + rand(-2.5, 2.5)).toFixed(1));
      ln.setAttribute('stroke', a.color);
      ln.setAttribute('stroke-opacity', (alpha * Math.min(a.op, b.op)).toFixed(3));
      ln.setAttribute('stroke-dasharray', (a.h + b.h) % 3 === 0 ? '4 3' : 'none');
      ln.style.display = '';
    };
    for (const a of pts) {
      const near = [];
      for (const b of pts) {
        if (b === a) continue;
        near.push([b, (b.px - a.px) ** 2 + (b.py - a.py) ** 2]);
      }
      near.sort((p, q) => p[1] - q[1]);
      const k = 1 + (a.h & 1);
      for (let i = 0; i < Math.min(k, near.length); i++) put(a, near[i][0], 0.35 + ((a.h >> 3) % 10) / 100);
    }
    const o = this.lastOrch;
    if (o && pts.includes(o)) for (const a of pts) if (a !== o) put(a, o, 0.2);
    for (let i = n; i < this.linePool.length; i++) {
      if (this.linePool[i].style.display !== 'none') this.linePool[i].style.display = 'none';
    }
  }

  // Short-lived decorative bits at random spots in the current viewport.
  #stepNoise() {
    this.noise = this.noise.filter(z => {
      if (this.clock < z.until) return true;
      z.el.remove();
      return false;
    });
    if (this.clock < this.noiseNext) return;
    this.noiseNext = this.clock + rand(150, 400);
    if (this.noise.length >= NOISE_MAX) return;

    const colors = Object.values(this.roles).map(c => safeColor(c));
    const color = pick(colors);
    const life = rand(300, 700);
    const el = document.createElement('div');
    el.style.setProperty('--c', color);
    el.style.animationDuration = Math.round(life / this.speed) + 'ms';
    const kind = pick(['box', 'dots', 'cross', 'glyph']);
    let w = 24, hgt = 24;
    if (kind === 'box') {
      el.className = 'bt-nz bt-nz-box';
      w = rand(20, 80); hgt = rand(20, 80);
      el.style.width = w + 'px'; el.style.height = hgt + 'px';
    } else if (kind === 'dots') {
      el.className = 'bt-nz bt-nz-dots';
      for (let i = 0; i < 6; i++) {
        const d = document.createElement('i');
        const ang = (i / 6) * Math.PI * 2 + rand(-0.4, 0.4);
        const r = rand(8, 16);
        d.style.setProperty('--dx', (Math.cos(ang) * r).toFixed(1) + 'px');
        d.style.setProperty('--dy', (Math.sin(ang) * r).toFixed(1) + 'px');
        d.style.animationDuration = el.style.animationDuration;
        el.appendChild(d);
      }
    } else if (kind === 'cross') {
      el.className = 'bt-nz bt-nz-cross';
    } else {
      el.className = 'bt-nz bt-nz-glyph';
      el.textContent = pick(GLYPHS);
      w = 48; hgt = 16;
    }
    const maxX = Math.max(8, this.layerW - w - 8);
    const viewH = Math.max(40, innerHeight - BAR_CLEARANCE - hgt);
    const x = rand(8, maxX);
    const y = Math.min(scrollY + rand(8, viewH), this.layerH - hgt - 4);
    el.style.left = x.toFixed(1) + 'px';
    el.style.top = y.toFixed(1) + 'px';
    this.layer.appendChild(el);
    this.noise.push({ el, until: this.clock + life });
  }

  static #STYLES = `
    .bt-layer{position:absolute;left:0;top:0;pointer-events:none;z-index:9999;overflow:hidden}
    .bt-links{position:absolute;left:0;top:0;overflow:visible;pointer-events:none}
    [data-bt-hidden]{opacity:0!important;transition:none!important}
    [data-bt-revealing]{animation:bt-in .45s ease both}
    @keyframes bt-in{from{opacity:0;translate:0 6px}to{opacity:1;translate:0 0}}
    .bt-box{position:absolute;border:1.5px solid var(--c);background:color-mix(in srgb,var(--c) 7%,transparent);box-sizing:border-box}
    .bt-h{position:absolute;width:6px;height:6px;background:var(--c);transform:translate(-50%,-50%)}
    .bt-cur{position:absolute;left:0;top:0;width:18px;height:18px;will-change:transform}
    .bt-cur svg{display:block;filter:drop-shadow(0 1px 1px rgba(0,0,0,.4))}
    .bt-pill{position:absolute;left:16px;top:18px;white-space:nowrap;font:500 11px/1.2 var(--font-geist-mono),ui-monospace,Menlo,monospace;
      padding:3px 6px;border-radius:4px;background:var(--c);color:#111;display:flex;gap:6px;align-items:center;
      max-width:min(300px,calc(100vw - 24px));box-shadow:0 2px 8px rgba(0,0,0,.35)}
    .bt-pill>span:first-child{overflow:hidden;text-overflow:ellipsis;min-width:0}
    .bt-pill b{font-weight:700}
    .bt-st{flex:none;padding:1px 4px;border-radius:3px;background:#111;color:var(--s)}
    @media (max-width:479px){.bt-pill{max-width:220px;font-size:10px;padding:2px 5px;gap:4px}}
    .bt-nz{position:absolute;pointer-events:none;animation:bt-nz 500ms linear both}
    @keyframes bt-nz{0%{opacity:0}20%{opacity:.7}65%{opacity:.6}100%{opacity:0}}
    .bt-nz-box{box-sizing:border-box;border:1px dashed var(--c);background:color-mix(in srgb,var(--c) 5%,transparent)}
    .bt-nz-dots{width:0;height:0}
    .bt-nz-dots i{position:absolute;left:-2px;top:-2px;width:4px;height:4px;border-radius:50%;background:var(--c);
      animation:bt-burst 500ms ease-out both}
    @keyframes bt-burst{from{translate:0 0;scale:1}to{translate:var(--dx) var(--dy);scale:.4}}
    .bt-nz-cross{width:14px;height:14px;background:
      linear-gradient(var(--c),var(--c)) center/100% 1px no-repeat,linear-gradient(var(--c),var(--c)) center/1px 100% no-repeat}
    .bt-nz-glyph{color:var(--c);font:600 11px/1 var(--font-geist-mono),ui-monospace,Menlo,monospace;white-space:nowrap}
    .bt-bar{position:fixed;left:50%;bottom:max(12px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:10000;
      display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:0 10px;box-sizing:border-box;width:max-content;
      max-width:calc(100vw - 24px);padding:0 6px 0 16px;border-radius:999px;
      background:rgba(18,24,33,.92);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);
      border:1px solid rgba(255,255,255,.08);box-shadow:0 8px 28px rgba(0,0,0,.45);
      color:#e6edf3;font:500 12px/1.3 var(--font-geist-mono),ui-monospace,Menlo,monospace}
    .bt-bar button,.bt-bar a,.bt-replay button{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;
      min-height:44px;min-width:44px;justify-content:center;padding:0 10px;border-radius:999px;color:#e6edf3;
      text-decoration:underline;text-decoration-color:rgba(230,237,243,.35);text-underline-offset:3px;transition:color .15s}
    .bt-bar button:hover,.bt-bar a:hover,.bt-replay button:hover{color:#22d3ee;text-decoration-color:currentColor}
    .bt-bar button:focus-visible,.bt-bar a:focus-visible,.bt-replay button:focus-visible{outline:2px solid #22d3ee;outline-offset:-4px}
    .bt-working{font-variant-numeric:tabular-nums}
    .bt-chap{color:#8b98a5;font-variant-numeric:tabular-nums}
    .bt-note{color:#8b98a5;font-size:11px;padding-right:10px}
    .bt-hint{color:#8b98a5;font-size:11px}
    @media (max-width:479px){.bt-hint{display:none}}
    @media (max-width:640px){
      .bt-bar{border-radius:18px;padding:6px 8px 8px;gap:0 6px}
      .bt-note{flex-basis:100%;text-align:center;padding:0}}
    .bt-dots{display:flex;gap:4px}
    .bt-dots i{width:7px;height:7px;border-radius:50%;box-shadow:inset 0 0 0 1.5px rgba(139,152,165,.55)}
    .bt-dots i.on{background:var(--c);box-shadow:none}
    .bt-dots i.cur{box-shadow:0 0 0 2px color-mix(in srgb,var(--c) 35%,transparent)}
    .bt-replay{position:fixed;right:16px;bottom:max(16px,env(safe-area-inset-bottom));z-index:10000;display:flex;align-items:center;
      padding:0 2px 0 6px;border-radius:999px;background:rgba(18,24,33,.92);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);
      border:1px solid rgba(255,255,255,.08);box-shadow:0 8px 28px rgba(0,0,0,.45);
      font:500 12px/1.3 var(--font-geist-mono),ui-monospace,Menlo,monospace}
    .bt-replay .bt-rp-go{gap:6px}
    .bt-replay .bt-rp-x{text-decoration:none;font-size:16px;color:#8b98a5}`;
}
