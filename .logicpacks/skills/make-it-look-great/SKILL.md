---
name: make-it-look-great
description: Restyle or extend the starter-pwa habit tracker (installable, offline, mobile first) in the NovaMotion look: near-black, Fraunces headlines, Geist UI, one amber accent. Use before changing index.html, assets/, sw.js or the manifest.
---
# Make it look great (starter-pwa)

Use this when you restyle, extend or add a screen to this app. Follow the rules below exactly; they keep every screen in one
visual language (dark, calm, one warm accent, serif headlines) and keep the page fast on a phone.

## Where the look lives

- `assets/nova.css` lines 26-39: colour tokens, fonts, easing, buttons, badges, `.rise`.
- `assets/app.css`: the column, summary ring, habit rows (lines 31-43), add form, 400 px breakpoint.
- `assets/app.js`: `load`, `streak`, `render` (lines 50-86), toggle, install prompt, service worker registration.
- `sw.js`: precache list and caching strategy. `manifest.webmanifest`: name, colours, icons.

Run it first and look at it: `./dev.sh` (no keys needed), then open http://127.0.0.1:5173 (service workers need localhost or HTTPS). Check 1440 px wide and 390 px wide.

## Colour (use the tokens, never new hex values)

| token | value | use |
|---|---|---|
| `--bg` | `#121212` | page background |
| `--panel` | `#1b1b1b` | cards, panels, inputs on hover |
| `--line` | `#2c2c2c` | 1 px borders and dividers |
| `--ink` | `#ececea` | body text and headlines |
| `--muted` | `#a3a3a1` | secondary text, labels |
| `--accent` | `#efb548` | ONE warm accent: the primary button, the one number or word that matters, focus rings |

- One accent per view. If two things are amber, one of them is wrong.
- No gradients on text, no glows, no drop shadows heavier than a 1 px line. Depth comes from `--panel` on `--bg`.
- Status colours are allowed only inside small badges (mock = amber, live = green).

## Type

- Headlines: **Fraunces** (`var(--display)`), weight 400-600, letter-spacing -0.02em, line-height 1.05. Big: `clamp(2.6rem, 7vw, 5.2rem)` for h1.
- UI and body: **Geist** (`var(--sans)`), 15-17 px, line-height 1.55. Labels, numbers, code, eyebrows: **Geist Mono** (`var(--mono)`), 11-13 px, uppercase with 0.12em tracking for eyebrows.
- Fonts are self-hosted woff2 from the OFL `@fontsource-variable` packages in `assets/fonts/`, with `font-display: swap`. Never add a Google Fonts link or a second font family.
- Line length 45-75 characters for paragraphs (`max-width: 60ch`).

## Composition: one asset carries the page, the UI is the hero

- Each view has ONE thing that carries it: the habit list with today's ring above it; the UI is the hero, there is no decorative background. Everything else is quiet text on dark.
- No stock photos, no illustration packs, no icon soup. If you need an image, use a real capture of the app.
- Generous space: sections at least 96 px apart on desktop, 64 px on mobile. Align to one 1120 px column.

## Motion explains, it does not decorate

- Entrances: elements rise 14 px and fade in once, `0.8s cubic-bezier(0.22, 1, 0.36, 1)`, staggered 80 ms (`.rise .d1 .d2 ...`). Nothing loops except the hero field.
- Background field (if this view has one): canvas 2D dot matrix with slow wave lines, capped at 30 fps, devicePixelRatio capped at 1.5, paused when off-screen (IntersectionObserver) and in hidden tabs (visibilitychange), one still frame under `prefers-reduced-motion`. Quieter dots behind the headline so it always reads. No video backgrounds, no Lottie, no WebGL for decoration.
- Hover: border colour or 1 px lift only, 200 ms with the same easing.
- Every animation must respect `prefers-reduced-motion: reduce`.

## Mobile first (390 px)

- Design at 390 px first, then widen. No horizontal scroll at 390 px (`document.documentElement.scrollWidth <= 390`).
- Tap targets at least 44 px tall. Inputs at least 16 px font so iOS does not zoom.
- Stack columns below 720 px; keep the primary action visible without scrolling.

## Speed (LCP under 1.5 s on mobile)

- The LCP element is the headline text, not an image. Preload the Fraunces woff2 used by the h1.
- No render-blocking third-party scripts, no analytics in the template, no web fonts from CDNs.
- Images: WebP or AVIF, explicit width and height, `loading="lazy"` below the fold.
- Keep JS for the first view small: the whole app is about 6 KB of JavaScript; keep it under 20 KB and never add a framework for a screen this size.

## This template

### The phone screen is the whole product
- One column, max 560 px wide, centred. Design every change at 390 x 844 first; desktop just gets more margin.
- Top: date eyebrow (Geist Mono), one Fraunces h1 of at most three words, the online/offline badge and the Install button (shown only when the browser fires `beforeinstallprompt`).
- Summary card: the progress ring (`.ring`, amber stroke) is the one accent of the top half. The count inside is Fraunces, the total in Geist Mono.

### Habit rows (`assets/app.css` lines 31-43, `render` in `assets/app.js` lines 50-86)
- The whole left part of a row is one button (min 56 px tall): tap to toggle today. Never make the user hit a small checkbox.
- Done = amber check and a warm border; not done = an empty ring. The 7-day dots are grey, with today's dot amber when done.
- Streak text is Geist Mono 11 px under the name. Names wrap, never truncate.
- The delete control is quiet (`#5a5a58`) and at least 44 px tall. Do not add swipe gestures without an undo.

### Offline and install
- `sw.js` precaches the shell (lines 3-15). Every file the first screen needs must be in `SHELL`, fonts included. When you change any of them, bump `VERSION`.
- Never cache cross-origin requests in the service worker; the template ignores them on purpose.
- Data lives in `localStorage` under `streak:v1`. If you change its shape, write a migration and bump the key.
- Icons: `icons/icon-192.png`, `icons/icon-512.png` and a maskable 512 with the mark inside the central 60 %.

### Motion
- No background field here: the list is the hero. Only the first-load `.rise` entrance, the ring fill transition (0.6 s, same easing) and border-colour changes.


## Checklist before you finish

- [ ] Only the six colour tokens are used; one amber accent per view.
- [ ] Headlines in Fraunces, UI in Geist, numbers and labels in Geist Mono; no new font files or font links.
- [ ] Entrance rises use `cubic-bezier(0.22, 1, 0.36, 1)` and run once; nothing else loops.
- [ ] `prefers-reduced-motion: reduce` shows a still page.
- [ ] 390 px wide: no horizontal scroll, tap targets >= 44 px, primary action above the fold.
- [ ] Lighthouse mobile: LCP < 1.5 s, CLS < 0.05.
- [ ] Rows are tappable across their full width, at least 56 px tall; works one-handed at 390 px.
- [ ] `sw.js` VERSION bumped if any precached file changed; the app reloads offline (DevTools > Network > Offline).
- [ ] Manifest still has 192 and 512 icons plus a maskable one; Lighthouse PWA installable check passes.
- [ ] `python3 scripts/check.py` prints ok.
- [ ] No key values anywhere (code, docs, screenshots). Keys are names in `.env.example` only.

## Verify

```bash
./dev.sh &
python3 scripts/check.py
curl -s http://127.0.0.1:5173/manifest.webmanifest | python3 -m json.tool >/dev/null && echo manifest ok
```
