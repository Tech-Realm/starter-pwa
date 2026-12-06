// App state: loaded once from IndexedDB, kept in memory, written through on every change.
// Views read `state` synchronously and re-render when subscribe() fires.

import * as db from './db.js';
import { today, addDays } from './lib/dates.js';
import { nextDue, normalizeRule } from './lib/repeat.js';
import { buildBackup, validateBackup } from './lib/backup.js';
import { enqueue, flush } from './lib/outbox.js';
import { deliver } from './sync.js';

export const DEFAULT_SETTINGS = { theme: 'auto', weekStart: 1, reminderOn: false, reminderTime: '20:00' };

export const state = {
  habits: [],
  logs: {}, // { habitId: { 'YYYY-MM-DD': count } }
  tasks: [],
  notes: {}, // { 'YYYY-MM-DD': text }
  settings: { ...DEFAULT_SETTINGS },
  pending: 0, // outbox size
  flags: {}, // small meta flags, e.g. dismissed install card
};

const listeners = new Set();
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit(what = 'data') { listeners.forEach((fn) => fn(what)); }

const uid = () => (crypto.randomUUID ? crypto.randomUUID().slice(0, 18) : String(Date.now()) + Math.random().toString(36).slice(2, 8));

export async function init() {
  const [habits, logs, tasks, notes, meta] = await Promise.all(['habits', 'logs', 'tasks', 'notes', 'meta'].map(db.getAll));
  state.habits = habits.sort((a, b) => a.order - b.order);
  state.logs = {};
  for (const l of logs) (state.logs[l.habitId] ||= {})[l.date] = l.count;
  state.tasks = tasks;
  state.notes = Object.fromEntries(notes.map((n) => [n.date, n.text]));
  const m = Object.fromEntries(meta.map((r) => [r.key, r.value]));
  state.settings = { ...DEFAULT_SETTINGS, ...(m.settings || {}) };
  state.flags = m.flags || {};
  state.pending = await db.count('outbox');
  return state;
}

// ---- outbox -------------------------------------------------------------

export const outboxAdapter = {
  add: (e) => db.put('outbox', e),
  all: () => db.getAll('outbox'),
  remove: (id) => db.del('outbox', id),
  update: (id, patch) => db.run('outbox', 'readwrite', async (s) => { const row = await db.wrap(s.get(id)); if (row) await db.wrap(s.put({ ...row, ...patch })); }),
  log: (entry) => db.put('synclog', entry).then(trimLog),
};
async function trimLog() {
  const n = await db.count('synclog');
  if (n > 200) await db.run('synclog', 'readwrite', async (s) => { const keys = await db.wrap(s.getAllKeys()); for (const k of keys.slice(0, n - 200)) await db.wrap(s.delete(k)); });
}

export async function record(type, payload) {
  await enqueue(outboxAdapter, type, payload);
  state.pending = await db.count('outbox');
  emit('sync'); // refresh the "waiting" pill
  flushOutbox(); // try now; if offline it stays queued and is retried on `online`
  requestBackgroundSync();
}

let flushing = null;
export function flushOutbox({ force = false } = {}) {
  // Offline: leave the queue alone. Trying anyway would burn retries and could drop real changes.
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return Promise.resolve({ sent: 0, failed: 0, dropped: 0, pending: state.pending });
  flushing ||= flush(outboxAdapter, deliver, Date.now(), { force }).catch(() => ({ sent: 0, failed: 1, dropped: 0, pending: state.pending })).then(async (r) => {
    flushing = null;
    state.pending = r.pending ?? (await db.count('outbox'));
    emit('sync');
    return r;
  });
  return flushing;
}

export async function requestBackgroundSync() {
  try {
    const reg = await navigator.serviceWorker?.ready;
    if (reg && 'sync' in reg) await reg.sync.register('tallyday-outbox'); // Chromium: the SW flushes even if the tab is closed
  } catch { /* not supported or denied: the online/visibility fallback in app.js covers it */ }
}

export const getSyncLog = async () => (await db.getAll('synclog')).sort((a, b) => b.id - a.id);
export async function clearSyncLog() { await db.clearStore('synclog'); emit('sync'); }

// ---- settings and flags ---------------------------------------------------

export async function setSettings(patch) {
  state.settings = { ...state.settings, ...patch };
  await db.put('meta', { key: 'settings', value: state.settings });
  emit('settings');
}
export async function setFlag(name, value) {
  state.flags = { ...state.flags, [name]: value };
  await db.put('meta', { key: 'flags', value: state.flags });
}
export const getMeta = async (key) => (await db.getOne('meta', key))?.value;
export const setMeta = (key, value) => db.put('meta', { key, value });

// ---- habits ---------------------------------------------------------------

export async function addHabit({ name, target = 1, unit = '', days = [] }) {
  const habit = { id: uid(), name: name.trim(), target: clampInt(target, 1, 1000), unit: unit.trim(), days: cleanDays(days), createdAt: today(), archived: false, order: nextOrder(state.habits) };
  state.habits.push(habit);
  await db.put('habits', habit);
  emit();
  await record('habit.add', habit);
  return habit;
}

export async function updateHabit(id, patch) {
  const h = state.habits.find((x) => x.id === id);
  if (!h) return;
  if (patch.name != null) patch.name = patch.name.trim();
  if (patch.target != null) patch.target = clampInt(patch.target, 1, 1000);
  if (patch.days != null) patch.days = cleanDays(patch.days);
  Object.assign(h, patch);
  await db.put('habits', h);
  emit();
  await record('habit.update', h);
}

export async function deleteHabit(id) {
  state.habits = state.habits.filter((h) => h.id !== id);
  delete state.logs[id];
  await db.run(['habits', 'logs'], 'readwrite', async (hs, ls) => {
    hs.delete(id);
    const keys = await db.wrap(ls.getAllKeys());
    for (const k of keys) if (String(k).startsWith(`${id}|`)) ls.delete(k);
  });
  emit();
  await record('habit.delete', { id });
}

export async function setCount(habitId, date, count) {
  const h = state.habits.find((x) => x.id === habitId);
  if (!h) return;
  const n = clampInt(count, 0, 100000);
  const logs = (state.logs[habitId] ||= {});
  if (n === 0) delete logs[date]; else logs[date] = n;
  emit();
  const key = `${habitId}|${date}`;
  if (n === 0) await db.del('logs', key); else await db.put('logs', { key, habitId, date, count: n });
  await record('habit.check', { habitId, date, count: n });
}

export const countFor = (habitId, date) => state.logs[habitId]?.[date] || 0;

// ---- tasks ----------------------------------------------------------------

export async function addTask({ title, due = null, repeat = null, note = '' }) {
  const t = { id: uid(), title: title.trim(), note, due: due || null, repeat: normalizeRule(repeat), done: false, doneAt: null, order: nextOrder(state.tasks), createdAt: today() };
  state.tasks.push(t);
  await db.put('tasks', t);
  emit();
  await record('task.add', t);
  return t;
}

export async function updateTask(id, patch) {
  const t = state.tasks.find((x) => x.id === id);
  if (!t) return;
  if ('repeat' in patch) patch.repeat = normalizeRule(patch.repeat);
  if (patch.title != null) patch.title = patch.title.trim();
  Object.assign(t, patch);
  await db.put('tasks', t);
  emit();
  await record('task.update', t);
}

/** Tick or untick. Finishing a repeating task schedules its next occurrence. */
export async function toggleTask(id) {
  const t = state.tasks.find((x) => x.id === id);
  if (!t) return;
  if (!t.done) {
    t.done = true;
    t.doneAt = today();
    await db.put('tasks', t);
    let next = null;
    if (t.repeat) {
      const from = t.due && t.due > t.doneAt ? t.due : t.due || t.doneAt;
      let due = nextDue(from, t.repeat);
      while (due && due < t.doneAt) due = nextDue(due, t.repeat); // never schedule in the past
      next = { ...t, id: uid(), done: false, doneAt: null, due, createdAt: today(), order: nextOrder(state.tasks) };
      state.tasks.push(next);
      await db.put('tasks', next);
    }
    emit();
    await record('task.done', { id, next: next && next.id });
  } else {
    t.done = false;
    t.doneAt = null;
    await db.put('tasks', t);
    emit();
    await record('task.undo', { id });
  }
}

export async function deleteTask(id) {
  const t = state.tasks.find((x) => x.id === id);
  state.tasks = state.tasks.filter((x) => x.id !== id);
  await db.del('tasks', id);
  emit();
  await record('task.delete', { id });
  return t;
}

export async function restoreTask(t) {
  state.tasks.push(t);
  await db.put('tasks', t);
  emit();
  await record('task.add', t);
}

/** Give the listed tasks (already in their new visual order) the same set of order slots, rearranged. */
export async function reorderTasks(idsInNewOrder) {
  const rows = idsInNewOrder.map((id) => state.tasks.find((t) => t.id === id)).filter(Boolean);
  const slots = rows.map((t) => t.order).sort((a, b) => a - b);
  rows.forEach((t, i) => { t.order = slots[i]; });
  emit();
  await db.run('tasks', 'readwrite', (s) => Promise.all(rows.map((t) => db.wrap(s.put(t)))));
  await record('task.reorder', { ids: idsInNewOrder });
}

// ---- journal line -----------------------------------------------------------

export async function setNote(date, text) {
  const clean = text.slice(0, 140);
  if (clean.trim()) state.notes[date] = clean; else delete state.notes[date];
  if (clean.trim()) await db.put('notes', { date, text: clean }); else await db.del('notes', date);
  emit('note');
  await record('note.set', { date, text: clean });
}

// ---- whole-database operations -------------------------------------------------

export function exportData() {
  const logs = Object.entries(state.logs).flatMap(([habitId, byDate]) => Object.entries(byDate).map(([date, count]) => ({ habitId, date, count })));
  const notes = Object.entries(state.notes).map(([date, text]) => ({ date, text }));
  return buildBackup({ habits: state.habits, tasks: state.tasks, logs, notes, settings: state.settings });
}

export async function importData(parsed) {
  const r = validateBackup(parsed);
  if (!r.ok) return r;
  await replaceAll(r.data);
  return r;
}

async function replaceAll(d) {
  await db.run(['habits', 'logs', 'tasks', 'notes'], 'readwrite', async (hs, ls, ts, ns) => {
    hs.clear(); ls.clear(); ts.clear(); ns.clear();
    d.habits.forEach((x) => hs.put(x));
    d.logs.forEach((x) => ls.put(x));
    d.tasks.forEach((x) => ts.put(x));
    d.notes.forEach((x) => ns.put(x));
  });
  await db.put('meta', { key: 'settings', value: { ...DEFAULT_SETTINGS, ...d.settings } });
  await init();
  emit('settings');
  emit();
}

export async function eraseAll() {
  await db.run(['habits', 'logs', 'tasks', 'notes', 'meta', 'outbox', 'synclog'], 'readwrite', (...stores) => { stores.forEach((s) => s.clear()); });
  await init();
  emit('settings');
  emit();
}

export async function loadSample() {
  const { sampleData } = await import('./sample.js');
  await replaceAll({ ...sampleData(today()), settings: state.settings });
}

// ---- helpers ---------------------------------------------------------------

function nextOrder(list) { return list.reduce((m, x) => Math.max(m, x.order ?? 0), -1) + 1; }
function clampInt(v, lo, hi) { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo; }
function cleanDays(days) { return [...new Set((days || []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort(); }

// Derived views of the data used by several screens.
export const activeHabits = () => state.habits.filter((h) => !h.archived);
export const openTasks = () => state.tasks.filter((t) => !t.done).sort((a, b) => a.order - b.order);
export function dueTodayCount(todayISO = today()) { return state.tasks.filter((t) => !t.done && t.due && t.due <= todayISO).length; }
export { today, addDays };
