# starter-pwa: Tallyday

[![Edit this app](https://logicpacks.io/badge/edit.svg)](https://logicpacks.io/Tech-Realm/starter-pwa/edit)

Live demo: https://pwa.demo.logicpacks.io/

Tallyday is a complete, installable, offline-first daily planner: habits with streaks, tasks with due dates and repeats, and one line of journal a day. It is plain HTML, CSS and JavaScript modules. No framework, no build step, no dependencies, no backend and no running cost. Your data lives in the browser (IndexedDB).

It is also a reference for doing a PWA properly: every part of the checklist below is implemented, tested, and mapped to the file that holds it.

<img src="docs/screenshot.png" alt="Tallyday on a desktop screen: habits and tasks side by side" width="720">
<img src="docs/screenshot-mobile.png" alt="Tallyday on a 390 px phone" width="240">

Open as a pack: https://logicpacks.io/Tech-Realm/starter-pwa

## Run it (one command, no keys)

```bash
./dev.sh          # python3 http.server on http://127.0.0.1:5350
npm test          # node tests + static PWA checker, no network, about 1 second
```

Service workers need `localhost`/`127.0.0.1` or HTTPS. Open the app, choose "Try with sample data" on the empty Today screen, and look around. Try offline: DevTools, Network, Offline, then reload. Everything still works and changes queue in the outbox.

## What the app does

- **Today**: habits to tick (tap a counted habit like "8 glasses" to add one), tasks due today, a one-line note, a this-week strip, share or copy a day summary.
- **Habits**: create, edit, archive, schedule by weekday, daily targets, current and best streak, a 12-week heat map per habit drawn in SVG.
- **Tasks**: inbox, overdue, today, upcoming; due dates; repeat rules (daily, weekdays, weekly, every 2 weeks, monthly); reorder with buttons or by dragging the handle; swipe right on touch to finish a task, Space or Enter on its box with a keyboard; undo for delete.
- **Insights**: weekly completion chart (hand-drawn SVG), this-week bars, all-habits heat map, best streaks, recent journal lines.
- **Settings**: theme (device, light, dark), week start, reminders, export and import JSON backup (validated), erase all data, storage use and persistent storage, sync status and log.

## PWA checklist and where the code lives

| Feature | Where | How it works |
|---|---|---|
| Web app manifest | `manifest.webmanifest` | `id`, `start_url` and `scope` are relative (`./`), so it installs from a sub-path. `display: standalone`, theme and background colours, icons 192, 512 and maskable 512, `shortcuts` (Add task, Today), `share_target` (GET), `screenshots` narrow and wide. |
| Icons | `icons/` | `icon.svg` and `icon-maskable.svg` are the sources; the PNGs are rendered from them (maskable keeps the mark inside the central 60 percent). Re-render with any headless browser, or replace them with your own. |
| Service worker | `sw.js` | Versioned precache (`VERSION`, `PRECACHE`), cache-first for assets, navigation to the cached shell, `offline.html` for unknown routes, `activate` deletes old caches then `clients.claim()`. Relative URLs only. |
| Update prompt | `sw.js`, `assets/js/update.js`, `index.html` (`#update`) | A new worker installs and waits. A banner says "A new version is ready" with a Reload button; pressing it posts `SKIP_WAITING`, and the page reloads once on `controllerchange`. Never a silent reload. |
| IndexedDB with migrations | `assets/js/db.js`, `assets/js/store.js` | A 60-line promise wrapper. `STEPS[n]` upgrades one schema version at a time. No localStorage anywhere (the checker enforces it). Backup files are versioned and migrated in `assets/js/lib/backup.js`. |
| Install prompt | `assets/js/install.js`, Today and Settings views, top bar | Captures `beforeinstallprompt` and shows an "Install app" button; detects iOS Safari and shows the Share, Add to Home Screen steps; hides everything once `display-mode: standalone`. |
| Background sync | `assets/js/lib/outbox.js`, `assets/js/store.js`, `sw.js` (`sync` event), `assets/js/app.js` | Every change is queued in the IndexedDB outbox. Chromium registers the `tallyday-outbox` sync tag so the worker flushes even with the tab closed. Browsers without Background Sync flush on `online` and when the page becomes visible. Retries use backoff and keep order. |
| Sync target (stub) | `assets/js/sync.js` | One function, `deliver(evt)`, resolves locally; the "Sync log" screen shows what a server would have received. A comment shows where a real endpoint goes. `sw.js` has a mirrored copy for the background path. |
| Offline indicator | `assets/js/app.js` (`updateStatus`) | A pill in the top bar: "Offline, 2 waiting", or "3 waiting to sync" while online. |
| Notifications | `assets/js/notify.js`, Settings, `sw.js` | An explainer comes first, then the permission prompt. Reminders use `registration.showNotification()` from a timer while the app is open. Notification Triggers and Periodic Background Sync are used only when feature-detected. Settings lists what the current browser supports. |
| Web Push seam | comment at the end of `sw.js` | VAPID subscribe and `push` handler outlined. Off, because it needs your own server. |
| App badge | `assets/js/notify.js` (`setBadge`) | Tasks due today or overdue, where `navigator.setAppBadge` exists. |
| Share | Today view, `assets/js/notify.js` (`shareText`) | `navigator.share` for the day summary, clipboard fallback. The manifest `share_target` opens Tasks with the shared text ready to add. |
| Safe areas, themes, taps | `assets/css/app.css`, `index.html` | `viewport-fit=cover` with `env(safe-area-inset-*)`, per-theme `theme-color` (set in `assets/js/app.js`), `touch-action: manipulation`, pull-to-refresh left alone, full keyboard use with visible focus. |
| Security | `index.html`, `offline.html`, `_headers` | Strict CSP meta (self only, no inline script or style) plus the same CSP and security headers for Cloudflare Pages. |

### Browser support, honestly

- Install prompt and Background Sync: Chromium browsers (Chrome, Edge, Samsung Internet). Safari and Firefox use the manual Add to Home Screen path and the online or visibility flush.
- Reminders: the notification API works in all modern browsers, and in iOS 16.4+ for an app added to the Home Screen. Reminders fire while the app is open or running in the background. Exact-time reminders with the app fully closed need Notification Triggers (behind a flag in Chrome) or Web Push from a server, which this template does not include. Periodic Background Sync only runs for installed Chromium apps and the browser picks when.
- App badge: installed apps on Chromium desktop and Android, Safari for Home Screen apps.

## Test

`npm test` runs `node --test tests/*.test.mjs` (streak calculation, repeat rules, date helpers, outbox queue, backup validation and migration) and then `node scripts/check.mjs` (manifest fields, icon and screenshot pixel sizes, every precached file exists and every JS, CSS and font file is precached, CSP present, no inline scripts or styles, no external requests, no localStorage). It needs only Node 20 or newer.

For a real-browser pass: open the app, add a habit and a task, tick them, set DevTools to Offline, reload, add another task, go back online and open Settings, Sync log to see the outbox flush. In Chrome, DevTools, Application, Manifest shows the installability checks.

## Deploy

Upload the folder to any static HTTPS host (Cloudflare Pages, GitHub Pages, Netlify). `_headers` is read by Cloudflare Pages and Netlify. There is nothing to build. A `Dockerfile` serves the folder on `$PORT` (default 8080).

When you ship a change to a cached file: add new files to `PRECACHE` in `sw.js` and bump `VERSION`. Installed copies then show the update banner.

## Make it yours

1. Rename it: `name`, `short_name` and `description` in `manifest.webmanifest`, the `<title>` and brand in `index.html`, `APP_ID` in `assets/js/lib/backup.js`, the database name in `assets/js/db.js` and `sw.js`.
2. Colours and fonts: the tokens at the top of `assets/css/app.css`; replace the two woff2 files and update the preloads, the `@font-face` rules and `PRECACHE`.
3. Icons: edit `icons/icon.svg` and `icons/icon-maskable.svg`, render the PNGs at 192, 512, 512 (maskable), 180 (Apple touch) and 96 (shortcuts), keep the names.
4. Data: add a field by bumping `VERSION` in `assets/js/db.js`, adding a step to `STEPS`, and adding a matching step to `MIGRATIONS` in `assets/js/lib/backup.js` with a test.
5. Sync: put your endpoint in `assets/js/sync.js` (and mirror it in `sw.js`), add its origin to `connect-src` in both HTML files and `_headers`. Keep secrets on the server.

## What is mocked

- Sync: `assets/js/sync.js` pretends the server accepted each change. There is no server.
- Push: none. Reminders are local.
- Sample data (`assets/js/sample.js`) is fictional and only loaded when you ask for it.

## Keys

None. Nothing leaves the device. If you add a real sync endpoint later, keep any secret on the server and list its NAME, commented out, in `.env.example`.

To go live, add your own key to your local LogicPacks vault (the value never goes into the repo or a chat):

```bash
logicpacks key add NAME   # NAME = the variable your server code reads
```

## Start from this template

```bash
uvx logicpacks@latest remix github.com/Tech-Realm/starter-pwa
```

`remix` is in logicpacks 1.0.22 and later. With an older logicpacks, do it by hand:

```bash
gh repo fork Tech-Realm/starter-pwa --clone=false
gh repo clone <you>/starter-pwa && cd starter-pwa
uvx logicpacks@latest add github.com/Tech-Realm/starter-pwa --clone   # pack + local mocks in your clone
# add the credit line below to README.md, commit, push
```

Credit line for your copy:

```markdown
[![Edit this app](https://logicpacks.io/badge/edit.svg)](https://logicpacks.io/<you>/starter-pwa/edit)

Remixed from [Tech-Realm/starter-pwa](https://github.com/Tech-Realm/starter-pwa) ([original on LogicPacks](https://logicpacks.io/Tech-Realm/starter-pwa)). Make your own flavour: https://logicpacks.io/<you>/starter-pwa/edit
```

## Make it look great

The repo carries a Super Skill for agents: `.logicpacks/skills/make-it-look-great/SKILL.md`. Ask your agent to restyle or extend the app and point it there: it holds the tokens, type, the tactile tick and tally-mark identity, mobile and speed rules, and a checklist.

## License

MIT. Fonts (Bricolage Grotesque, Figtree) are under the SIL Open Font License 1.1, see `assets/fonts/LICENSE.txt`.

## Deploy in one command

`./deploy.sh` publishes the site to Cloudflare Pages in your own account (it copies only the served files into `dist/`). Any static host works too.
