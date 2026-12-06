# AGENTS.md

Static PWA (Tallyday): `index.html`, `offline.html`, `assets/` (css, js modules, fonts), `sw.js`, `manifest.webmanifest`, `icons/`, `_headers`. No build step, no dependencies, no backend.
Data is IndexedDB (`assets/js/db.js`, schema versioned). Pure logic lives in `assets/js/lib/` and is covered by `tests/`. `npm test` runs the Node tests and `scripts/check.mjs` (manifest, icon sizes, precache coverage, CSP, no external requests).
When a precached file changes: add it to `PRECACHE` in `sw.js` and bump `VERSION`. Keep every URL relative. No inline scripts or styles (CSP). Never use `innerHTML`.

<!-- logicpacks:start -->
## LogicPacks: how to run and change this repo
Run on mocks (no keys, no account): `./dev.sh`. There are no paid APIs and no keys in this template.
Or: `uvx logicpacks@latest add github.com/Tech-Realm/starter-pwa --clone`, then `./lp-mock.sh &` and `./lp-run.sh ./dev.sh`.
- Pack: `.logicpacks/pack.yaml`. Rules: `.logicpacks/rules.yaml`.
- Keys (names only): none.
- Keys rule: never paste or print key values, never commit `.env`. Add a real key with `logicpacks key add NAME`.
- Super Skill `make-it-look-great`: `.logicpacks/skills/make-it-look-great/SKILL.md` (read it before any UI change).
- Before you finish: serve it with `./dev.sh`, check 390 px wide and an offline reload; `npm test` must pass.
<!-- logicpacks:end -->
