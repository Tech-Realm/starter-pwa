# starter-pwa

[![Edit this app](https://logicpacks.io/badge/edit.svg)](https://logicpacks.io/Tech-Realm/starter-pwa/edit)

A small installable PWA: a habit tracker that works offline, saves to localStorage and is built for a 390 px phone screen. Manifest, service worker and icons included; no framework, no build step.

<img src="docs/screenshot.png" alt="starter-pwa on a 390 px phone screen" width="320">

Open as a pack: https://logicpacks.io/Tech-Realm/starter-pwa

## Run it (one command, no keys)

```bash
./dev.sh
```

Then open http://127.0.0.1:5173 (service workers need `localhost`/`127.0.0.1` or HTTPS). `npm run dev` does the same. It needs only `python3` (or Node for `npx serve`).

Try offline: open DevTools, Network, set Offline, reload. The app and your habits are still there.
Install: Chrome or Edge shows an Install button in the header; on iPhone use Share, Add to Home Screen.

To deploy, upload the folder to any static host with HTTPS (GitHub Pages, Cloudflare Pages, Netlify). There is nothing to build.

## Keys

None. Data stays on the device in `localStorage`, so there is nothing to mock.

If you add sync later (Supabase, Firebase, your own API), keep any secret key on a server and list the NAMES in `.env.example`. Example for `SUPABASE_ANON_KEY`:

To go live, add your own key to your local LogicPacks vault (the value never goes into the repo or a chat):

```bash
logicpacks key add SUPABASE_ANON_KEY
```

or put it in a local `.env` (copy `.env.example`; `.env` is gitignored). Never paste key values into code, issues or an agent chat.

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

## What is inside

```
index.html              the single screen
manifest.webmanifest    name, colours, icons (installable)
sw.js                   service worker: precache the shell, offline navigation
assets/app.js           habits in localStorage, streaks, render, install prompt
assets/app.css          mobile-first layout (390 px)
assets/nova.css         colour tokens, fonts, buttons, badges
assets/fonts/           Fraunces, Geist, Geist Mono (woff2, OFL)
icons/                  192, 512, maskable 512, apple-touch-icon
.logicpacks/            repo pack: pack.yaml, rules.yaml, Super Skill make-it-look-great
```

## Make it look great

The repo carries a Super Skill for agents: `.logicpacks/skills/make-it-look-great/SKILL.md`. Ask your agent to restyle or extend
the app and point it there. It holds the design rules (colours, type, motion, mobile, speed) and a checklist.

## License

MIT. Fonts (Fraunces, Geist, Geist Mono) are under the SIL Open Font License 1.1, see `assets/fonts/LICENSE.txt`.
