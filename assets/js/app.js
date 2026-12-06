// Boot, routing, theme, status indicators. Everything else lives in the modules it imports.

import { $, $$, h, icon, mount } from './lib/dom.js';
import * as store from './store.js';
import { state, subscribe, flushOutbox, dueTodayCount } from './store.js';
import { renderToday } from './views/today.js';
import { renderHabits } from './views/habits.js';
import { renderTasks, setPrefill } from './views/tasks.js';
import { renderInsights } from './views/insights.js';
import { renderSettings, renderSyncLog } from './views/settings.js';
import { registerServiceWorker, onUpdateReady, applyUpdate } from './update.js';
import { initInstall, onInstallChange, installState, promptInstall } from './install.js';
import { tickReminder, syncReminderSchedule, setBadge } from './notify.js';
import { taskSheet } from './sheets.js';
import { toast } from './ui.js';

const ROUTES = {
  today: { render: renderToday, nav: 'today' },
  habits: { render: renderHabits, nav: 'habits' },
  tasks: { render: renderTasks, nav: 'tasks' },
  insights: { render: renderInsights, nav: 'insights' },
  settings: { render: renderSettings, nav: 'settings' },
  sync: { render: renderSyncLog, nav: 'settings' },
};

const main = $('#view');
let current = 'today';
let renderToken = 0;

const routeFromHash = () => {
  const r = location.hash.replace(/^#\/?/, '').split('?')[0];
  return ROUTES[r] ? r : 'today';
};
export const navigate = (r) => { if (routeFromHash() === r) render(); else location.hash = `#/${r}`; };
const ctx = { navigate };

// ---- rendering with state preserved -----------------------------------------------------

function snapshotUI() {
  const keep = {};
  $$('[data-keep]', main).forEach((el) => {
    keep[el.dataset.keep] = el.tagName === 'DETAILS' ? { open: el.open } : { value: el.value, sel: [el.selectionStart, el.selectionEnd] };
  });
  const a = document.activeElement;
  return { keep, focus: a && main.contains(a) ? a.dataset.fk || a.dataset.keep || null : null, focusIsKeep: !!(a && a.dataset && a.dataset.keep), scroll: window.scrollY };
}

function restoreUI(snap, { focus = true } = {}) {
  $$('[data-keep]', main).forEach((el) => {
    const k = snap.keep[el.dataset.keep];
    if (!k) return;
    if (el.tagName === 'DETAILS') el.open = k.open; else if (k.value !== undefined) el.value = k.value; // keep what the person was typing
  });
  if (focus && snap.focus && !document.querySelector('dialog[open]')) {
    const el = $(`[data-fk="${CSS.escape(snap.focus)}"]`, main) || $(`[data-keep="${CSS.escape(snap.focus)}"]`, main);
    if (el) {
      el.focus({ preventScroll: true });
      const k = snap.keep[snap.focus];
      if (k && k.sel && el.setSelectionRange && el.type === 'text') { try { el.setSelectionRange(k.sel[0], k.sel[1]); } catch {} }
    }
  }
  window.scrollTo(0, snap.scroll);
}

async function render({ focusTitle = false } = {}) {
  const token = ++renderToken;
  const route = ROUTES[current];
  const snap = focusTitle ? null : snapshotUI();
  const el = await route.render(ctx);
  if (token !== renderToken) return;
  mount(main, el);
  if (snap) restoreUI(snap);
  if (focusTitle) { window.scrollTo(0, 0); $('[data-title]', main)?.focus({ preventScroll: true }); }
  $$('.nav a').forEach((a) => (a.dataset.route === route.nav ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  document.title = `${current === 'today' ? '' : `${current[0].toUpperCase()}${current.slice(1)} · `}Tallyday`;
  setBadge(dueTodayCount());
}

function onRoute(first = false) {
  current = routeFromHash();
  render({ focusTitle: !first });
}

// ---- theme -------------------------------------------------------------------------------------

const COLORS = { light: '#E9EEE6', dark: '#0F1814' };
function applyTheme() {
  const t = state.settings.theme;
  document.documentElement.dataset.theme = t;
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  $$('meta[name="theme-color"]').forEach((m) => {
    const media = m.getAttribute('media') || '';
    m.setAttribute('content', t === 'auto' ? (media.includes('dark') ? COLORS.dark : COLORS.light) : dark ? COLORS.dark : COLORS.light);
  });
}

// ---- status: offline pill, outbox, install button, update banner ---------------------------------

function updateStatus() {
  const online = navigator.onLine;
  const pill = $('#net');
  const n = state.pending;
  if (!online) { pill.hidden = false; pill.className = 'pill offline'; mount(pill, icon('offline', 16), n ? `Offline, ${n} waiting` : 'Offline'); }
  else if (n > 0) { pill.hidden = false; pill.className = 'pill syncing'; mount(pill, icon('refresh', 16), `${n} waiting to sync`); }
  else pill.hidden = true;
  document.documentElement.classList.toggle('is-offline', !online);
}

function updateInstallButton() {
  const btn = $('#install-btn');
  btn.hidden = installState() !== 'prompt';
}

// ---- boot --------------------------------------------------------------------------------------------

async function boot() {
  initInstall();
  onInstallChange(() => { updateInstallButton(); if (current === 'today' || current === 'settings') render(); });
  $('#install-btn').addEventListener('click', promptInstall);

  await store.init();
  applyTheme();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

  subscribe((what) => {
    if (what === 'note') return;
    if (what === 'settings') { applyTheme(); syncReminderSchedule(); }
    updateStatus();
    if (what === 'sync' && current !== 'settings' && current !== 'sync') return;
    render();
  });
  document.addEventListener('tally:rerender', () => render());

  window.addEventListener('hashchange', () => onRoute());
  handleLaunchParams();
  onRoute(true);
  updateStatus();
  updateInstallButton();

  // No Background Sync (Safari, Firefox)? Flush when the connection returns or the app comes back to the front.
  window.addEventListener('online', () => { updateStatus(); flushOutbox({ force: true }); toast('Back online'); });
  window.addEventListener('offline', () => { updateStatus(); toast('You are offline. Changes are saved on this device.'); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { flushOutbox(); tickReminder(); } });
  flushOutbox();

  // In-page reminders while the app is open; the SW covers more where the browser allows.
  setInterval(tickReminder, 30_000);
  tickReminder();
  syncReminderSchedule();

  navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data && e.data.type === 'flush-outbox') flushOutbox(); });

  onUpdateReady(() => {
    $('#update').hidden = false;
  });
  $('#update-btn').addEventListener('click', applyUpdate);
  $('#update-dismiss').addEventListener('click', () => { $('#update').hidden = true; });
  await registerServiceWorker();
}

/** Manifest shortcut (?action=add-task) and Web Share Target (?share-title, ?share-text, ?share-url). */
function handleLaunchParams() {
  const q = new URLSearchParams(location.search);
  if (![...q.keys()].some((k) => k === 'action' || k.startsWith('share-'))) return;
  const shared = [q.get('share-title'), q.get('share-text'), q.get('share-url')].filter(Boolean).join(' ').trim();
  history.replaceState(null, '', `${location.pathname}#/tasks`);
  if (shared) setPrefill(shared.slice(0, 200));
  else if (q.get('action') === 'add-task') setTimeout(() => taskSheet(), 60);
  else if (q.get('action') === 'add-habit') location.hash = '#/habits';
}

boot().catch((e) => {
  console.error(e);
  mount(main, h('section', { class: 'card empty', role: 'alert' },
    h('h2', {}, 'Could not open local storage'),
    h('p', { class: 'muted' }, 'Tallyday keeps your data in the browser database. Private browsing in some browsers blocks it. Open the app in a normal window and try again.')));
});
