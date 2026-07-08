# Design System — The Artifact · The Artifact Layer

Source of truth for visual, typographic, and interaction decisions across the marketing site, dashboard, docs, and any future surface. Read this before making any visual change. If you want to deviate, update this file first or get explicit user approval.

## Product Context

- **What this is:** API-first hosting service for AI-generated artifacts. Developers and agents POST HTML, JSON specs, images, CSV, datasets, or multi-page app specs and get back a stable public URL.
- **Who it's for:** Developers building with AI agents; agents themselves; teams that need to hand AI output to clients or stakeholders via a URL.
- **Space / industry:** AI infrastructure / developer tooling. Adjacent: Vercel, Netlify, S3, Pastebin, CodePen. Direct competitors: pushagent.run, here.now, NXdot, Pubby, HTMLPub.
- **Project type:** Hybrid — marketing site + authenticated developer dashboard + API reference docs + public artifact renderer.

## Aesthetic Direction — "Industrial Archive"

- **Direction:** Industrial / editorial hybrid. Artifacts are physical things — stored, catalogued, shipped, stamped. The interface is the paperwork around that warehouse.
- **Decoration level:** Intentional. Hairline rules, tick marks, uppercase monospace metadata tags, subtle paper grain on large surfaces. No glow blobs. No gradient buttons. No decorative shapes.
- **Mood:** Grounded, considered, editorial, premium, crafted. Opposite of glowy AI-SaaS.
- **Reference mental models:** Museum catalogue card, shipping waybill, Bauhaus printwork, Swiss editorial grid, freight signage.

## Typography

Three fonts. Each does one job. No overlap.

- **Display / Hero:** **Cabinet Grotesk** (weight 900 / ExtraBold)
  - Wide industrial grotesk. Reads like freight stencil. Used for large display headings, always uppercase, tracking -4.5%, line-height 0.88.
  - Source: Fontshare. Self-host in production.
  - Fallback: `"Archivo" (Google Fonts, weight 900), ui-sans-serif, sans-serif`
- **Body / UI:** **Geist Sans** (weights 400 / 500 / 600 / 700)
  - Clean geometric sans with tabular figures. Used for all body copy, UI text, labels, buttons.
  - Font features: `"ss01"` (stylistic alternates), `"tnum"` on data.
  - Source: Google Fonts / Vercel's Geist package.
  - Fallback: `ui-sans-serif, system-ui, -apple-system, sans-serif`
- **Mono / Code / Metadata:** **JetBrains Mono** (weights 400 / 500 / 600)
  - Used for code blocks, API references, uppercase small metadata labels (tracking 0.14em), eyebrow tags, artifact IDs.
  - Source: Google Fonts.
  - Fallback: `ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace`

**Never use:** Inter, Roboto, Arial, Helvetica, Open Sans, Lato, Montserrat, Poppins as primary. Never use decorative scripts.

### Typographic Scale

| Role | Size | Weight | Tracking | Line-height | Notes |
|------|------|--------|----------|-------------|-------|
| Hero display | `clamp(56px, 11.5vw, 184px)` | 900 | -0.045em | 0.88 | Uppercase, left-aligned |
| Section display | `clamp(32px, 4.5vw, 56px)` | 800 | -0.035em | 1.0 | Uppercase |
| Subhead | `clamp(17px, 1.6vw, 22px)` | 400 | 0 | 1.45 | Graphite color |
| Body large | 18px | 400 | 0 | 1.55 | Max 56ch |
| Body | 15px | 400 | 0 | 1.55 | Default |
| Body small | 13.5px | 400 | 0 | 1.5 | Nav, captions |
| Mono metadata | 11px | 500 | 0.14em | 1.4 | Uppercase |
| Code | 12.5–13px | 400 | 0 | 1.7 | JetBrains Mono |

## Color

Restrained palette. One signal color, earned. Dark mode is first-class (developers live there); light mode redesigns the surfaces rather than inverting.

### Dark mode (default)

| Token | Hex | Role |
|-------|-----|------|
| `--paper` | `#0E0E0C` | Background, surface base (warm near-black) |
| `--ink` | `#F6F2E9` | Primary text, heavy marks (warm off-white) |
| `--graphite` | `#8A857B` | Metadata, secondary text |
| `--graphite-strong` | `#A8A298` | Emphasized secondary text |
| `--rule` | `#24231F` | Hairlines, borders |
| `--surface` | `#161613` | Cards, table hover, code blocks |
| `--surface-2` | `#1C1B18` | Elevated surface |
| `--signal` | `#E85D1F` | CTAs, brand mark, active state — **rare** |
| `--signal-ink` | `#FFF4EC` | Text on signal backgrounds |

### Light mode

| Token | Hex | Role |
|-------|-----|------|
| `--paper` | `#F6F2E9` | Background (warm off-white) |
| `--ink` | `#0E0E0C` | Primary text (warm near-black) |
| `--graphite` | `#5C5C58` | Metadata, secondary text |
| `--graphite-strong` | `#3A3A36` | Emphasized secondary text |
| `--rule` | `#E5DFD2` | Hairlines, borders |
| `--surface` | `#EFEADC` | Cards, table hover, code blocks |
| `--surface-2` | `#E8E2D0` | Elevated surface |
| `--signal` | `#C94A15` | CTAs, brand mark — slightly deeper for AA contrast on paper |
| `--signal-ink` | `#FFF4EC` | Text on signal backgrounds |

### Semantic colors (same in both modes)

| Token | Dark hex | Light hex | Role |
|-------|----------|-----------|------|
| `--success` | `#6FA378` | `#2D7A3F` | Live status, 2xx responses |
| `--warning` | `#D8A44B` | `#9A6B14` | Expiring, quota near limit |
| `--error` | `#D2715F` | `#B23A2B` | Failed, flagged |
| `--info` | `#6B8FB6` | `#1F4F8C` | Neutral notifications |

All semantic colors are muted, never candy. Alerts use a left-border treatment (3px) over a 10% color-mixed surface — never a full-saturation background.

### Signal color discipline

The signal orange has a budget. Use it for:
- Primary CTA buttons (one per viewport, ideally one per page)
- Brand mark (the small square)
- Focus rings on inputs
- Active/selected state in nav, tabs, and table rows
- Dot indicators for "new" or "active" status

Do NOT use it for:
- Decorative elements (dividers, backgrounds, illustrations)
- Secondary buttons
- Link color in body copy (use `--ink` with dotted underline instead)
- Icons that aren't part of a CTA

## Spacing

- **Base unit:** 4px
- **Density:** Comfortable. Not compact, not airy.
- **Scale:** `4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 · 96 · 128`

Tailwind mapping (if used): `1 · 2 · 3 · 4 · 6 · 8 · 12 · 16 · 24 · 32`.

## Layout

- **Approach:** Grid-disciplined with editorial touches.
- **Grid:** 12 columns for marketing/docs, 8 columns for dashboard.
- **Max content width:** 1280px (marketing), 1440px (dashboard).
- **Gutters:** 32px desktop, 16px mobile.
- **Border radius:** `0`. Hard corners. Use radius only when strictly necessary for touch affordance (e.g., avatar) at `9999px` (circle). Never `4px`, `8px`, `12px` rounded corners — those soften the aesthetic.
- **Hero composition:** Left-aligned asymmetric. Display type breaks at meaningful line boundaries. No centered heroes.
- **Recurring motifs:**
  - **Metadata strip:** thin horizontal row of uppercase mono labels (`KEY value · KEY value · ...`) used between sections and in page headers.
  - **Section eyebrow:** `§ 0N · Section Name` in mono small caps above every section heading.
  - **Hairline rule:** `1px solid var(--rule)` between all major sections. No decorative dividers.
  - **Tick row:** row of 1px tick marks (every 5th darker) as a horizontal accent below hero copy.

## Motion

- **Approach:** Minimal-functional. Artifacts don't bounce — they thud.
- **Easing:**
  - Enter/exit: `ease-out`
  - Move: `ease-in-out`
  - Never `cubic-bezier(0.34, 1.56, 0.64, 1)` or any bounce/overshoot.
- **Duration:**
  - Micro (hover color, focus ring): 100–120ms
  - Short (button press, arrow advance): 150–200ms
  - Medium (modal, drawer): 220–280ms
  - No long-duration animations.
- **Scroll:** No scroll-linked parallax, no scroll-driven choreography. Scrolling is for reading.
- **Page transitions:** Crossfade at most. No slide/wipe.

## Components

- **Buttons:** Hard corners (`border-radius: 0`). Three variants:
  - `primary` — `--signal` background, `--signal-ink` text. One per viewport.
  - `secondary` — transparent with `1px solid --rule` border.
  - `ghost` — underline on the bottom edge only, no border box.
- **Inputs:** `1px solid --rule` border, hard corners, focus border becomes `--signal`. No box-shadow rings.
- **Cards:** `1px solid --rule` border on `--surface` background. No elevation, no shadow.
- **Code blocks:** `--surface` background, `1px solid --rule`, mono font 12.5px, header strip with `POST /path` and tool name.
- **Tables:** `1px solid --rule` between rows. Uppercase mono headers. Tabular figures on all numeric columns. Row hover = `--surface`.
- **Tags:** Uppercase mono 10.5px with tracking, `1px solid --rule` border, no fill. Signal variant uses signal border + signal text for accent tags.
- **Alerts:** 3px left border in semantic color, muted tinted background via `color-mix`.

## Decisions Log

| Date | Decision | Rationale |
|------|----------|-----------|
| 2026-04-17 | Initial design system created ("Industrial Archive" direction) | Built via `/design-consultation`. Direction chosen to break from gradient-heavy AI-tool category aesthetic and lean into the "artifact = physical object" mental model established by the office-hours rebrand. |
| 2026-04-17 | Signal orange (`#E85D1F`) chosen as only accent | Every direct competitor uses blue or purple. Orange is distinctive, reads as hazard tape / freight stencil, pairs with the warehouse metaphor. |
| 2026-04-17 | Cabinet Grotesk for display, Geist for body, JetBrains Mono for metadata | Three-font system with zero overlap. Cabinet's wide industrial weight carries the freight-label feel; Geist keeps the UI modern and developer-friendly; JetBrains Mono handles code and metadata tags. |
| 2026-04-17 | Hard corners (`border-radius: 0`) by default | Soft rounded corners read "friendly SaaS" and undercut the industrial aesthetic. Hard corners match shipping labels, catalog cards, and archival documents. |
