// Static checker for the PWA contract. Dependency-free: `node scripts/check.mjs`.
// Fails (exit 1) on: bad manifest fields, missing or wrong-size icons, precache URLs that do not exist,
// missing CSP, inline scripts/handlers/styles, or any external request in HTML, CSS or JS.

import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
const fail = (m) => failures.push(m);
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const exists = (p) => existsSync(join(ROOT, p));
let passed = 0;
const ok = (cond, msg) => { if (cond) passed++; else fail(msg); };

// ---- PNG size from the IHDR chunk
function pngSize(p) {
  const b = readFileSync(join(ROOT, p));
  if (b.readUInt32BE(0) !== 0x89504e47) return null;
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

// ---- manifest
let manifest = {};
try { manifest = JSON.parse(read('manifest.webmanifest')); } catch (e) { fail(`manifest.webmanifest is not valid JSON: ${e.message}`); }
for (const k of ['id', 'name', 'short_name', 'description', 'start_url', 'scope', 'display', 'background_color', 'theme_color']) ok(manifest[k], `manifest: missing ${k}`);
ok(manifest.display === 'standalone', 'manifest: display must be standalone');
for (const k of ['id', 'start_url', 'scope']) ok(typeof manifest[k] === 'string' && !/^(\/|[a-z]+:)/i.test(manifest[k]), `manifest: ${k} must be a relative URL (got ${manifest[k]})`);
for (const k of ['background_color', 'theme_color']) ok(/^#[0-9a-fA-F]{6}$/.test(manifest[k] || ''), `manifest: ${k} must be a hex colour`);
ok((manifest.short_name || '').length <= 12, 'manifest: short_name should be 12 characters or fewer');

const icons = manifest.icons || [];
const hasIcon = (size, purpose) => icons.some((i) => i.sizes === size && (i.purpose || 'any').split(' ').includes(purpose));
ok(hasIcon('192x192', 'any'), 'manifest: needs a 192x192 icon');
ok(hasIcon('512x512', 'any'), 'manifest: needs a 512x512 icon');
ok(hasIcon('512x512', 'maskable'), 'manifest: needs a 512x512 maskable icon');
for (const i of icons) {
  ok(i.src && !/^(\/|[a-z]+:)/i.test(i.src), `manifest icon ${i.src}: must be relative`);
  if (!exists(i.src)) { fail(`manifest icon ${i.src} does not exist`); continue; }
  if (i.type === 'image/png') {
    const s = pngSize(i.src);
    ok(s && `${s[0]}x${s[1]}` === i.sizes, `manifest icon ${i.src}: declared ${i.sizes}, file is ${s ? s.join('x') : 'not a PNG'}`);
  }
}
ok(exists('icons/apple-touch-icon.png') && (pngSize('icons/apple-touch-icon.png') || []).join('x') === '180x180', 'icons/apple-touch-icon.png must be 180x180');

ok(Array.isArray(manifest.shortcuts) && manifest.shortcuts.length > 0, 'manifest: shortcuts missing');
for (const s of manifest.shortcuts || []) {
  ok(s.name && s.url && !/^(\/|[a-z]+:)/i.test(s.url), `manifest shortcut ${s.name}: needs name and relative url`);
  for (const i of s.icons || []) ok(exists(i.src) && (pngSize(i.src) || []).join('x') === i.sizes, `manifest shortcut icon ${i.src}: missing or wrong size`);
}
const shots = manifest.screenshots || [];
ok(shots.some((s) => s.form_factor === 'narrow') && shots.some((s) => s.form_factor === 'wide'), 'manifest: needs narrow and wide screenshots');
for (const s of shots) {
  if (!exists(s.src)) { fail(`manifest screenshot ${s.src} does not exist`); continue; }
  const sz = pngSize(s.src);
  ok(sz && `${sz[0]}x${sz[1]}` === s.sizes, `manifest screenshot ${s.src}: declared ${s.sizes}, file is ${sz ? sz.join('x') : 'not a PNG'}`);
}

// ---- service worker precache list
const sw = read('sw.js');
const m = sw.match(/const PRECACHE = (\[[\s\S]*?\]);/);
let precache = [];
if (!m) fail('sw.js: PRECACHE array not found'); else precache = vm.runInNewContext(m[1]);
ok(/const VERSION = '[^']+'/.test(sw), 'sw.js: VERSION constant missing');
const seen = new Set();
for (const u of precache) {
  ok(!/^(\/|[a-z]+:)/i.test(u), `sw.js: precache URL must be relative: ${u}`);
  const file = u === './' ? 'index.html' : u.replace(/^\.\//, '');
  ok(exists(file), `sw.js: precached file does not exist: ${u}`);
  ok(!seen.has(u), `sw.js: duplicate precache entry ${u}`); seen.add(u);
}
for (const must of ['./index.html', './offline.html', './manifest.webmanifest']) ok(precache.includes(must), `sw.js: ${must} must be precached`);
// every JS module and CSS file the app ships must be in the precache, or offline breaks
const walk = (d) => readdirSync(join(ROOT, d)).flatMap((n) => { const p = `${d}/${n}`; return statSync(join(ROOT, p)).isDirectory() ? walk(p) : [p]; });
for (const f of [...walk('assets/js'), ...walk('assets/css'), ...walk('assets/fonts').filter((x) => x.endsWith('.woff2'))]) ok(precache.includes(`./${f}`), `sw.js: ${f} is not in PRECACHE`);
for (const needle of ['skipWaiting', 'clients.claim', "'sync'", 'offline.html']) ok(sw.includes(needle), `sw.js: expected to contain ${needle}`);
ok(!/self\.skipWaiting\(\);\s*\n\s*\}\);\s*\n\s*self\.addEventListener\('activate'/.test(sw), 'sw.js: install must not skipWaiting on its own');

// ---- HTML pages
const htmlFiles = ['index.html', 'offline.html'];
for (const f of htmlFiles) {
  const h = read(f);
  const csp = h.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/);
  ok(csp, `${f}: CSP meta missing`);
  if (csp) {
    ok(/script-src 'self'(;|$)/.test(csp[1]) && !/unsafe-inline|unsafe-eval/.test(csp[1]), `${f}: CSP must allow only 'self' scripts`);
    ok(/default-src 'self'/.test(csp[1]), `${f}: CSP default-src must be 'self'`);
  }
  const inline = [...h.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(([, attrs, body]) => !/\bsrc=/.test(attrs) || body.trim());
  ok(inline.length === 0, `${f}: inline <script> found`);
  ok(!/\son[a-z]+\s*=\s*["']/i.test(h), `${f}: inline event handler attribute found`);
  ok(!/\sstyle\s*=\s*["']/i.test(h) && !/<style\b/i.test(h), `${f}: inline style found (CSP)`);
  ok(/viewport-fit=cover/.test(h), `${f}: viewport-fit=cover missing`);
}
const index = read('index.html');
ok(/<link rel="manifest" href="manifest\.webmanifest">/.test(index), 'index.html: manifest link missing or not relative');
ok(/name="theme-color"/.test(index), 'index.html: theme-color meta missing');
ok(/rel="apple-touch-icon"/.test(index), 'index.html: apple-touch-icon missing');
const headers = read('_headers');
for (const h of ['Content-Security-Policy', 'X-Content-Type-Options: nosniff', 'Referrer-Policy: strict-origin-when-cross-origin', 'Permissions-Policy', 'X-Frame-Options: DENY']) ok(headers.includes(h), `_headers: ${h} missing`);

// ---- relative local references in HTML and CSS must resolve
for (const f of htmlFiles) {
  for (const [, , u] of read(f).matchAll(/\b(href|src)="([^"#]+)"/g)) {
    if (u.startsWith('#') || u.startsWith('./') && u === './') continue;
    ok(!/^(\/|[a-z]+:)/i.test(u), `${f}: URL must be relative: ${u}`);
    if (!/^(\/|[a-z]+:)/i.test(u)) ok(exists(u.split('?')[0]), `${f}: referenced file missing: ${u}`);
  }
}
for (const [, u] of read('assets/css/app.css').matchAll(/url\("?([^")]+)"?\)/g)) ok(exists(join('assets/css', u)), `app.css: url() target missing: ${u}`);

// ---- no external requests anywhere
const SOURCES = ['index.html', 'offline.html', 'sw.js', 'manifest.webmanifest', ...walk('assets/js'), ...walk('assets/css')];
for (const f of SOURCES) {
  const text = read(f);
  for (const [url] of text.matchAll(/https?:\/\/[^\s"'`)<>]+/g)) {
    if (url.startsWith('http://www.w3.org/2000/svg')) continue;
    // URLs inside comments are documentation (sync.js shows where an endpoint goes)
    const line = text.split('\n').find((l) => l.includes(url)) || '';
    if (/^\s*(\/\/|\*|\/\*|<!--)/.test(line) || /\/\/.*https?:/.test(line)) continue;
    fail(`${f}: external URL in code: ${url}`);
  }
  ok(!/@import|fonts\.googleapis|fonts\.gstatic/.test(text), `${f}: @import or font CDN found`);
}
for (const f of walk('assets/js')) {
  const t = read(f);
  ok(!/localStorage|sessionStorage/.test(t.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')), `${f}: localStorage/sessionStorage are not used in this design`);
  ok(!/\.innerHTML\s*=|insertAdjacentHTML|document\.write/.test(t), `${f}: no innerHTML; use the h() helper`);
  ok(!/\.setAttribute\(\s*['"]style['"]/.test(t) && !/\.style\.cssText/.test(t), `${f}: setAttribute('style') / cssText would be blocked by the CSP`);
}

if (failures.length) {
  console.error(`\ncheck: ${failures.length} problem(s)\n` + failures.map((f) => `  - ${f}`).join('\n'));
  process.exit(1);
}
console.log(`check: ok (${passed} assertions, ${precache.length} precached files, ${icons.length} icons, ${shots.length} screenshots)`);
