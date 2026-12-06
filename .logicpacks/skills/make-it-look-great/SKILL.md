---
name: make-it-look-great
description: Restyle or extend Tallyday (starter-pwa), the installable offline daily planner: pine green and marigold on sage paper, Bricolage Grotesque headings, Figtree text, tactile pressable controls and tally-mark streaks. Use before changing index.html, assets/, sw.js or the manifest.
---
# Make it look great (starter-pwa / Tallyday)

Use this when you restyle, extend or add a screen. It keeps every screen in one language (warm paper, one deep green, one marigold accent,
controls that feel like keys you press) and keeps the app fast, installable and offline-safe.

## Where the look lives

- `assets/css/app.css`: tokens (`:root`, then the dark overrides), shell and nav, cards, the tick control, forms, sheets, swipe, heat map, charts.
- `assets/js/components.js`: `habitRow`, `taskRow`, swipe (`attachSwipe`) and drag (`attachDrag`).
- `assets/js/ui.js`: toast, sheets, `tally()` glyph, `heatmap()`, `weeklyChart()`, `weekStrip()` (hand-drawn SVG, no chart library).
- `assets/js/views/*.js`: one file per screen. `assets/js/lib/dom.js`: the `h()` element builder and the icon set.
- `sw.js` and `manifest.webmanifest`: precache list, strategies, install metadata.

Run it first and look at it: `./dev.sh`, open http://127.0.0.1:5350 (service workers need localhost or HTTPS), load sample data from the empty state,
then check 390 px and 1440 px wide, light and dark.

## Colour (tokens only, never new hex values in components)

| token | light | dark | use |
|---|---|---|---|
| `--bg` | `#E9EEE6` | `#0F1814` | page (sage paper / night pine) |
| `--surface` | `#FBFCF8` | `#172420` | cards, inputs, sheets |
| `--ink` | `#16241D` | `#E9F0EA` | text, the pressed-key outline of ticks |
| `--muted` | `#50615A` | `#9FB2A7` | secondary text (AA on both surfaces) |
| `--primary` | `#1D5A43` | `#5FC79B` | buttons, done states, heat-map full, focus on light |
| `--accent` | `#F0B429` | `#F5C451` | streak tallies, progress pips, the current week bar, offline pill |
| `--danger` | `#B3361F` | `#FF8E78` | overdue, delete |

- Two colours do all the work: green means done or primary, marigold means momentum (streaks, progress, today). Never use marigold for buttons.
- No gradients (the multi-count ring is the one `conic-gradient`), no glass, no coloured shadows. Depth is a 1.5 px `--line` border plus the soft `--shadow`.
- Theme switching is `data-theme` on `<html>` (auto, light, dark); keep both blocks of tokens in step.

## Type

- Headings and numbers: **Bricolage Grotesque** (`--display`), weight 650 to 700, letter-spacing -0.02em to -0.035em. h1 is the weekday or screen name: `clamp(2rem, 8.5vw, 3.1rem)`, 3.6rem from 900 px.
- Body and controls: **Figtree** (`--sans`), 16 px minimum for inputs (stops iOS zoom), line-height 1.5, sentence case everywhere.
- Both are self-hosted variable woff2 in `assets/fonts/` with `font-display: swap`, preloaded in `index.html`, and listed in the precache. Never link a font CDN or add a third family.

## The memorable thing: tactile ticks and tally marks

- Every check (`.tick`) is a key: 2 px ink outline, a 3 px solid underside, and it sinks 2 px when pressed or done (`.tick.is-done`). Buttons (`.btn`) do the same with a 2 px edge. Do not replace them with flat checkboxes.
- Streaks are drawn as tally marks (`tally()` in `ui.js`): one stroke per day, the fifth crosses the four. Use the glyph plus the number; never an emoji flame.
- Habits with a target above 1 use the ring variant (`.is-multi`, progress in `--p`): tap adds one, the small minus removes one.
- Radius: 12 px controls, 18 px cards, 24 px sheets. Hit areas at least 44 px; the visible tick is 48 px.

## Composition

- Phone first: one column, bottom tab bar (5 destinations), sticky top bar with the brand, the offline pill and the Install button.
- From 900 px: a left rail with the brand and navigation, content up to 1100 px. Today becomes two panes (habits and this-week strip on the left, tasks and the one-line note on the right); Habits, Insights, Settings and Tasks use two columns of cards.
- Sheets (native `<dialog>`) rise from the bottom on phones and centre on desktop. Confirmations use the same sheet.
- Structure carries meaning: card titles name the content, the count badge is the number of items, the dashed heat-map cells mean "not scheduled that day".
- Empty states say what to do next and offer "Try with sample data". Errors say what went wrong and how to fix it, with no apology.

## Motion

- Only motion that answers a touch: the key press, swipe-to-complete, the sheet rising, toasts. Nothing animates on its own.
- `prefers-reduced-motion: reduce` collapses every transition and animation (rule at the end of `app.css`).

## Mobile and speed

- Design at 390 px, then widen. No horizontal scroll at 390 px. Safe-area insets are applied to the top bar and the tab bar (`viewport-fit=cover`).
- `touch-action: manipulation` on `body` removes the tap delay; rows use `touch-action: pan-y` so vertical scrolling and pull-to-refresh keep working.
- The LCP element is the weekday heading in the static HTML shell. Both fonts are preloaded. First load is about 120 KB with no third-party requests.

## Rules that keep the PWA working

- Strict CSP: no inline scripts, no inline event handlers and no `style=` attributes. Dynamic values go through `el.style.setProperty('--x', v)` (the `vars` prop of `h()`).
- Never use `innerHTML`; build nodes with `h()` so user text cannot become markup.
- When any precached file changes, add it to `PRECACHE` in `sw.js` (the checker fails if a JS, CSS or font file is missing) and bump `VERSION`.
- Data is IndexedDB only. To change the shape: bump `VERSION` in `db.js`, add a step to `STEPS`, add the matching step in `lib/backup.js`, add a test.
- Keep every URL relative so the app works from a sub-path.
- `sync.js` is the only place that talks to a server. It is a stub; keep secrets on a server.

## Checklist before you finish

- [ ] Only the tokens above are used; marigold appears for streaks and progress, never for buttons.
- [ ] Headings in Bricolage Grotesque, text in Figtree; no new font files or links.
- [ ] 390 px: no horizontal scroll, tap targets at least 44 px, primary action reachable with one thumb. 1440 px: two-pane layout holds.
- [ ] Light and dark both read at AA contrast; focus ring visible on every control; the whole app works with the keyboard alone.
- [ ] `prefers-reduced-motion: reduce` shows a still page.
- [ ] `sw.js` VERSION bumped and PRECACHE updated if any shell file changed; the app reloads offline (DevTools, Network, Offline).
- [ ] `npm test` exits 0 (logic tests and the static PWA checker).
- [ ] No key values anywhere (code, docs, screenshots).

## Verify

```bash
npm test
./dev.sh &
curl -s http://127.0.0.1:5350/manifest.webmanifest | python3 -m json.tool >/dev/null && echo manifest ok
```
