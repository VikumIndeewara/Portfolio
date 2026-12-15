# Portfolio Homepage Plan

Owner: Statistics & Operations Research student, University of Peradeniya
Stack: Next.js 16 (App Router), TypeScript, Tailwind v4, Framer Motion

## Decisions (confirmed)

| Topic      | Decision                                                                 |
|------------|--------------------------------------------------------------------------|
| Layout     | Single scrolling page with sticky nav that jumps to each section         |
| Contact    | Links only (email via `mailto:`, LinkedIn, GitHub). No backend           |
| Style      | Dark, bold, data-flavoured: dark background, one strong accent colour, subtle chart/grid motifs that nod to statistics & OR |
| Motion     | Expressive: animated hero text, staggered reveals, scroll-linked effects. Must still respect `prefers-reduced-motion` |

## Conventions

- Every section's root element has `data-section="Name"` (Hero, About, Projects, Skills, Contact; Nav and Footer too).
- Each section also has an `id` (`#about`, `#projects`, ...) so the nav can anchor to it, with `scroll-margin-top` to clear the sticky nav.
- Content (text, project list, skills, links) lives in `content/site.ts`, separate from components, so copy can change without touching layout.
- Next.js 16 has breaking changes. Read `node_modules/next/dist/docs/` before writing code (see AGENTS.md).

## File structure

```
app/
  layout.tsx          # metadata, fonts, dark theme on <html>, Nav + Footer
  page.tsx            # composes the sections in order
  globals.css         # theme tokens (bg, surface, text, muted, accent, grid line)
components/
  Nav.tsx             # sticky, highlights the active section (IntersectionObserver)
  sections/
    Hero.tsx
    About.tsx
    Projects.tsx
    Skills.tsx
    Contact.tsx
  ui/
    Reveal.tsx        # shared Framer Motion wrapper (reduced-motion aware)
    ProjectCard.tsx
    GridBackdrop.tsx  # faint SVG grid / axis motif
content/
  site.ts             # all copy, projects, skills, links
public/
  images/             # project thumbnails, headshot
```

## Sections

### 1. Hero (`data-section="Hero"`)
- **Content:** name; one-line role ("Statistics & Operations Research student · builds data and ML tools"); short tagline; two CTAs: "View projects" (→ `#projects`) and "Get in touch" (→ `#contact`).
- **Visual:** full-viewport dark panel over `GridBackdrop`; an animated SVG line or scatter plot that draws itself on load as the data motif.
- **Motion:** headline animates in word by word (staggered); plot path uses `pathLength` 0→1; CTAs fade up last; a scroll cue arrow pulses.

### 2. About (`data-section="About"`)
- **Content:** 2–3 short paragraphs: studies at University of Peradeniya, interests (optimisation, applied ML/RAG, media); optional headshot; 3 quick facts (degree, location, currently exploring...).
- **Motion:** text block and image slide in from opposite sides on scroll.

### 3. Projects (`data-section="Projects"`)
Three cards in a responsive grid (1 col on mobile, 2–3 on desktop):

| Project | Summary | Tags |
|---|---|---|
| RAG chatbot over lecture notes | Question-answering over course material using retrieval-augmented generation | Python, LLMs, embeddings, vector search |
| Goal programming model for a manufacturer | Multi-objective optimisation model for production planning | Operations Research, goal programming, LP solver |
| Perabeats media club | Video and photo production for the university media club | Video editing, photography, creative direction |

- **Card:** thumbnail, title, 1–2 line summary, tag chips, links (GitHub / demo / gallery where available).
- **Motion:** staggered reveal of cards; hover lift + accent border glow; thumbnail subtle zoom.

### 4. Skills (`data-section="Skills"`)
- **Groups:** Statistics & Analysis (R, Python, statistical modelling); Optimisation / OR (LP, goal programming, solvers); ML & AI (RAG, embeddings); Web (Next.js, TypeScript, Tailwind); Media (video editing, photography).
- **Visual:** grouped chip lists. No self-rated percentage bars (they read as arbitrary).
- **Motion:** groups stagger in; chips pop in sequentially.

### 5. Contact (`data-section="Contact"`)
- **Content:** short invitation line ("Open to internships and collaborations"); large email link (`mailto:`), plus LinkedIn and GitHub icon buttons; optional "Download CV" link to `/cv.pdf`.
- **Motion:** heading reveal; buttons fade up.

### Nav & Footer
- Nav: name/logo on the left; section links on the right; collapses into a menu on mobile; active link underlined in accent.
- Footer: © year, "Built with Next.js", back-to-top link.

## Design tokens (starting point; `designer` to refine)

- Background `#0b0f14`, surface `#121821`, text `#e6edf3`, muted `#8b98a5`, accent `#22d3ee` (cyan) or `#a3e635` (lime), grid lines at ~6% white.
- Type: Geist Sans for UI, Geist Mono for labels/tags (fits the data feel).
- Accessibility: AA contrast for all text; visible focus rings; motion disabled under `prefers-reduced-motion`.

## Implementation steps

| # | Task | Agent |
|---|---|---|
| 1 | Install `framer-motion`; set up theme tokens, fonts, metadata in `layout.tsx` | builder |
| 2 | Create `content/site.ts` with placeholder copy | builder |
| 3 | Build Nav + Hero (incl. GridBackdrop and animated plot) | builder |
| 4 | Build About, Projects, Skills, Contact, Footer | builder |
| 5 | Add the `Reveal` wrapper and motion across sections | builder → designer |
| 6 | Visual polish pass: spacing, colour, responsive check | designer |
| 7 | Review: lint, build, a11y, reduced motion, `data-section` attributes present | reviewer |
| 8 | Commit after each verified step (orchestrator only) | main session |

Each step is logged to `trace/trace.jsonl`.

## Open items (need from you)

- Full name as it should appear, and the email / LinkedIn / GitHub URLs
Full Name:Vikum Indeewara
Email:Vikum.i.bandara@gmail.com
LinkedIn:www.linkedin.com/in/vikum-bandara-559267252
Github:https://github.com/VikumIndeewara
- Headshot and project thumbnails (or use generated placeholders for now)
Use Placeholders
- Links for each project (repo, demo, Perabeats gallery/channel), if public
Use Placeholders
- CV PDF (optional)
I'll add later
- Accent colour preference: cyan or lime
cyan
