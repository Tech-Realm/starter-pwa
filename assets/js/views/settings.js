import { h, icon } from '../lib/dom.js';
import { state, setSettings, exportData, importData, eraseAll, loadSample, flushOutbox, getSyncLog, clearSyncLog, today } from '../store.js';
import { capabilities, permission, askPermission, syncReminderSchedule, showReminder, storageInfo, requestPersistent } from '../notify.js';
import { installState, promptInstall, isStandalone } from '../install.js';
import { swVersion } from '../update.js';
import { confirmBox, toast } from '../ui.js';
import { validateBackup } from '../lib/backup.js';
import { DAY_LONG } from '../lib/dates.js';

const rerender = () => document.dispatchEvent(new CustomEvent('tally:rerender'));
const fmtBytes = (n) => (n == null ? 'unknown' : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`);
let storage = null;
let version = null;
let importMsg = null;

export function renderSettings({ navigate }) {
  if (!storage) storageInfo().then((s) => { storage = s; rerender(); });
  if (!version) swVersion().then((v) => { version = v || 'not installed yet'; rerender(); });
  const caps = capabilities();
  const perm = permission();
  const inst = installState();

  const seg = (name, options, current, onPick) => h('div', { class: 'seg', role: 'radiogroup', 'aria-label': name },
    options.map(([v, l]) => h('label', { class: 'seg-item' },
      h('input', { type: 'radio', name, value: String(v), checked: String(current) === String(v), on: { change: () => onPick(v) } }), h('span', {}, l))));

  const reminders = () => {
    if (!caps.notifications) return h('p', { class: 'hint' }, 'This browser cannot show notifications from an installed web app.');
    if (perm === 'denied') return h('p', { class: 'hint warn' }, 'Notifications are blocked for this site. Allow them in your browser or system settings, then come back.');
    if (perm !== 'granted') {
      return h('div', { class: 'explainer' },
        h('p', {}, 'Tallyday can remind you once a day at a time you choose. Before your browser asks:'),
        h('ul', { class: 'bullets' },
          h('li', {}, 'Reminders are created on this device. No account, no server, nothing is sent anywhere.'),
          h('li', {}, 'They arrive while the app is open or running in the background. Some browsers can also wake the app on a schedule, many cannot.'),
          h('li', {}, 'You can switch them off here at any time.')),
        h('button', { class: 'btn btn-primary', type: 'button', on: { click: async () => {
          const r = await askPermission();
          if (r === 'granted') { await setSettings({ reminderOn: true }); await syncReminderSchedule(); toast('Reminders are on'); }
          rerender();
        } } }, icon('bell', 18), 'Turn on reminders'));
    }
    return h('div', { class: 'stack-s' },
      h('label', { class: 'switch-row' }, h('span', {}, 'Daily reminder'),
        h('input', { type: 'checkbox', role: 'switch', checked: state.settings.reminderOn, on: { change: async (e) => { await setSettings({ reminderOn: e.target.checked }); await syncReminderSchedule(); } } })),
      h('label', { class: 'field inline' }, h('span', { class: 'field-label' }, 'Time'),
        h('input', { type: 'time', value: state.settings.reminderTime, disabled: !state.settings.reminderOn, on: { change: async (e) => { if (e.target.value) { await setSettings({ reminderTime: e.target.value }); await syncReminderSchedule(); } } } })),
      h('button', { class: 'btn btn-quiet', type: 'button', on: { click: async () => { (await showReminder()) ? toast('Test reminder sent') : toast('Could not show a notification'); } } }, 'Send a test reminder'));
  };

  const yes = (b) => (b ? 'Available' : 'Not in this browser');
  const supportRows = [
    ['Notifications while the app is open or in the background', caps.notifications],
    ['Reminders at an exact time with the app closed (Notification Triggers)', caps.triggers],
    ['Periodic background wake-ups (installed Chromium apps)', caps.periodicSync],
    ['Background Sync for the outbox', caps.backgroundSync],
    ['App badge for tasks due today', caps.badge],
    ['Native share sheet', caps.share],
    ['Request persistent storage', caps.persist],
  ];

  const importInput = h('input', { type: 'file', accept: 'application/json,.json', class: 'sr-file', id: 'import-file', on: { change: async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 20_000_000) { importMsg = { ok: false, text: 'That file is larger than 20 MB.' }; rerender(); return; }
    const text = await file.text();
    const check = validateBackup(text);
    if (!check.ok) { importMsg = { ok: false, text: `Could not import: ${check.errors.slice(0, 3).join('; ')}` }; rerender(); return; }
    const d = check.data;
    if (!(await confirmBox({ title: 'Replace everything?', message: `This backup has ${d.habits.length} habits, ${d.tasks.length} tasks and ${d.logs.length} check-ins. Importing replaces what is on this device now.`, ok: 'Replace with backup' }))) return;
    const r = await importData(text);
    importMsg = r.ok ? { ok: true, text: 'Backup imported.' } : { ok: false, text: r.errors[0] };
    rerender();
  } } });

  const usedPct = storage && storage.quota ? Math.max(1, Math.round((storage.usage / storage.quota) * 100)) : 0;

  return h('div', { class: 'view settings' },
    h('header', { class: 'view-head' }, h('div', {}, h('h1', { tabindex: -1, 'data-title': '' }, 'Settings'), h('p', { class: 'date-line' }, 'Everything here is saved on this device.'))),
    h('div', { class: 'settings-grid' },
      h('section', { class: 'card', 'aria-labelledby': 's-look' },
        h('div', { class: 'card-head' }, h('h2', { id: 's-look' }, 'Appearance')),
        h('div', { class: 'pad-x pad-b stack-s' },
          h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Theme'), seg('theme', [['auto', 'Match device'], ['light', 'Light'], ['dark', 'Dark']], state.settings.theme, (v) => setSettings({ theme: v }))),
          h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Week starts on'), seg('weekStart', [[1, DAY_LONG[1]], [0, DAY_LONG[0]], [6, DAY_LONG[6]]], state.settings.weekStart, (v) => setSettings({ weekStart: Number(v) }))))),

      h('section', { class: 'card', 'aria-labelledby': 's-rem' },
        h('div', { class: 'card-head' }, h('h2', { id: 's-rem' }, 'Reminders')),
        h('div', { class: 'pad-x pad-b stack-s' }, reminders(),
          h('details', { class: 'support', 'data-keep': 'support' }, h('summary', {}, 'What this browser supports'),
            h('ul', { class: 'support-list' }, supportRows.map(([l, ok]) => h('li', {}, h('span', { class: ok ? 'ok' : 'no', 'aria-hidden': 'true' }, ok ? icon('check', 16) : icon('minus', 16)), h('span', {}, l), h('span', { class: 'sr' }, ': ' + yes(ok))))),
            h('p', { class: 'hint' }, 'There is no push server behind this app, so a reminder can only appear when the browser lets this app run: while it is open, in the background, or on a schedule where your browser supports it. Chrome on Android installed apps do best. iPhone needs the app added to the Home Screen, and may delay or skip reminders when the app has been closed. To get reliable closed-app reminders you need Web Push with your own server; the seam is marked in sw.js.')))),

      h('section', { class: 'card', 'aria-labelledby': 's-inst' },
        h('div', { class: 'card-head' }, h('h2', { id: 's-inst' }, 'Install')),
        h('div', { class: 'pad-x pad-b stack-s' },
          inst === 'installed' && h('p', {}, h('b', {}, 'Installed.'), ' You are running Tallyday as an app.'),
          inst === 'prompt' && [h('p', { class: 'muted' }, 'Add Tallyday to your device. It opens in its own window and works offline.'), h('button', { class: 'btn btn-primary', type: 'button', on: { click: promptInstall } }, icon('install', 18), 'Install app')],
          inst === 'ios' && h('ol', { class: 'steps' }, h('li', {}, 'Tap the Share button in Safari.'), h('li', {}, 'Scroll down and tap Add to Home Screen.'), h('li', {}, 'Tap Add. Open Tallyday from your Home Screen.')),
          inst === 'none' && h('p', { class: 'muted' }, isStandalone() ? 'Running as an app.' : 'Your browser has not offered to install yet. Use its menu (Install app or Add to Home Screen) if it has one. Some browsers only offer it after a little use.'))),

      h('section', { class: 'card', 'aria-labelledby': 's-data' },
        h('div', { class: 'card-head' }, h('h2', { id: 's-data' }, 'Your data')),
        h('div', { class: 'pad-x pad-b stack-s' },
          h('p', { class: 'muted' }, 'Habits, tasks and notes live in this browser\'s IndexedDB. Export a backup before you clear browser data or change phones.'),
          h('div', { class: 'row-wrap' },
            h('button', { class: 'btn', type: 'button', on: { click: () => {
              const blob = new Blob([JSON.stringify(exportData(), null, 2)], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = h('a', { href: url, download: `tallyday-backup-${today()}.json` });
              document.body.append(a); a.click(); a.remove();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
              toast('Backup downloaded');
            } } }, icon('download', 18), 'Export backup'),
            h('label', { class: 'btn', for: 'import-file', tabindex: 0, role: 'button', on: { keydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); importInput.click(); } } } }, icon('upload', 18), 'Import backup'), importInput),
          importMsg && h('p', { class: importMsg.ok ? 'form-ok' : 'form-error', role: 'status' }, importMsg.text),
          h('div', { class: 'row-wrap' },
            h('button', { class: 'btn btn-quiet', type: 'button', on: { click: async () => { if (await confirmBox({ title: 'Load sample data?', message: 'This replaces your habits, tasks and notes with a fictional set so you can look around.', ok: 'Load sample' })) { await loadSample(); toast('Sample data loaded'); } } } }, 'Load sample data'),
            h('button', { class: 'btn btn-danger-quiet', type: 'button', on: { click: async () => { if (await confirmBox({ title: 'Erase all data?', message: 'This deletes every habit, task, note and setting on this device. Export a backup first if you might want it back.', ok: 'Erase everything', danger: true })) { await eraseAll(); toast('All data erased'); navigate('today'); } } } }, icon('trash', 18), 'Erase all data')))),

      h('section', { class: 'card', 'aria-labelledby': 's-store' },
        h('div', { class: 'card-head' }, h('h2', { id: 's-store' }, 'Storage')),
        h('div', { class: 'pad-x pad-b stack-s' },
          !caps.estimate ? h('p', { class: 'muted' }, 'This browser does not report storage use.') : storage ? [
            h('div', { class: 'meter', role: 'img', 'aria-label': `${fmtBytes(storage.usage)} used of ${fmtBytes(storage.quota)}` }, h('i', { vars: { '--w': `${Math.min(100, usedPct)}%` } })),
            h('p', { class: 'muted' }, `${fmtBytes(storage.usage)} used of ${fmtBytes(storage.quota)} available (includes the app files kept for offline use).`),
          ] : h('p', { class: 'muted' }, 'Checking...'),
          caps.persist && (storage && storage.persisted
            ? h('p', {}, h('b', {}, 'Protected.'), ' The browser will not clear this data when space runs low.')
            : h('div', { class: 'stack-s' }, h('p', { class: 'muted' }, 'Browsers may clear site data when the device is short on space. Ask for protection so your history stays.'),
              h('button', { class: 'btn', type: 'button', on: { click: async () => { const ok = await requestPersistent(); storage = await storageInfo(); toast(ok ? 'Storage is protected' : 'The browser declined. Installing the app often helps.'); rerender(); } } }, 'Protect my data'))))),

      h('section', { class: 'card', 'aria-labelledby': 's-sync' },
        h('div', { class: 'card-head' }, h('h2', { id: 's-sync' }, 'Sync')),
        h('div', { class: 'pad-x pad-b stack-s' },
          h('p', { class: 'muted' }, 'There is no server. Each change is queued in an outbox and "sent" to a placeholder in sync.js, so you can see how offline-first sync behaves. Replace the placeholder with your own endpoint.'),
          h('p', {}, h('b', {}, state.pending), ` change${state.pending === 1 ? '' : 's'} waiting to sync`),
          h('div', { class: 'row-wrap' },
            h('button', { class: 'btn', type: 'button', on: { click: async () => { const r = await flushOutbox(); toast(r.sent ? `Synced ${r.sent} change${r.sent === 1 ? '' : 's'}` : navigator.onLine ? 'Nothing to sync' : 'Offline. Will sync when you are back.'); rerender(); } } }, icon('refresh', 18), 'Sync now'),
            h('button', { class: 'btn btn-quiet', type: 'button', on: { click: () => navigate('sync') } }, 'Open sync log')))),

      h('section', { class: 'card', 'aria-labelledby': 's-about' },
        h('div', { class: 'card-head' }, h('h2', { id: 's-about' }, 'About')),
        h('div', { class: 'pad-x pad-b stack-s' },
          h('p', { class: 'muted' }, `Tallyday is a LogicPacks starter template. App files: ${version || 'checking'}. Open source, MIT.`)))));
}

export async function renderSyncLog({ navigate }) {
  const rows = await getSyncLog();
  const statusLabel = { sent: 'Sent', retry: 'Retrying', dropped: 'Dropped' };
  return h('div', { class: 'view' },
    h('header', { class: 'view-head' },
      h('div', {}, h('h1', { tabindex: -1, 'data-title': '' }, 'Sync log'), h('p', { class: 'date-line' }, `${state.pending} waiting, ${rows.length} logged. Delivery is a local stub, see sync.js.`)),
      h('div', { class: 'row-wrap' },
        h('button', { class: 'btn', type: 'button', on: { click: () => navigate('settings') } }, 'Back to settings'),
        h('button', { class: 'btn', type: 'button', on: { click: async () => { await flushOutbox(); rerender(); } } }, icon('refresh', 18), 'Sync now'),
        rows.length > 0 && h('button', { class: 'btn btn-quiet', type: 'button', on: { click: async () => { await clearSyncLog(); rerender(); } } }, 'Clear log'))),
    rows.length ? h('ul', { class: 'card list log' }, rows.map((r) => h('li', {},
      h('span', { class: `badge st-${r.status}` }, statusLabel[r.status] || r.status),
      h('span', { class: 'log-msg' }, r.message),
      h('time', { class: 'log-time', datetime: new Date(r.at).toISOString() }, new Date(r.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }))))) :
      h('section', { class: 'empty card' }, h('h2', {}, 'Nothing synced yet'), h('p', { class: 'muted' }, 'Tick a habit or add a task and the delivery shows up here.')));
}
