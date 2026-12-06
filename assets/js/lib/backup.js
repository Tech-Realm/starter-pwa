// Backup file format: build, validate and migrate. Pure functions; no file or DOM access.
// Bump SCHEMA with db.js whenever the stored shape changes, and add a step to MIGRATIONS.

import { isISO } from './dates.js';
import { normalizeRule } from './repeat.js';

export const SCHEMA = 3;
export const APP_ID = 'tallyday';
const MAX = { habits: 200, tasks: 5000, logs: 100000, notes: 5000, text: 500 };

export function buildBackup({ habits, tasks, logs, notes, settings }, now = new Date()) {
  return { app: APP_ID, schema: SCHEMA, exportedAt: now.toISOString(), habits, tasks, logs, notes, settings: settings || {} };
}

/** Older files are upgraded step by step so one importer reads every version. */
export const MIGRATIONS = {
  // v1 had no habit targets and kept log counts under `checks`.
  1: (b) => ({
    ...b,
    schema: 2,
    habits: (b.habits || []).map((h) => ({ target: 1, unit: '', ...h })),
    logs: b.logs || (b.checks || []).map((c) => ({ habitId: c.habitId, date: c.date, count: c.count ?? 1 })),
  }),
  // v2 had no task order or notes on tasks.
  2: (b) => ({ ...b, schema: 3, tasks: (b.tasks || []).map((t, i) => ({ order: i, note: '', ...t })) }),
};

export function migrateBackup(b) {
  let cur = b;
  while (cur.schema < SCHEMA) {
    const step = MIGRATIONS[cur.schema];
    if (!step) throw new Error(`No migration from schema ${cur.schema}`);
    cur = step(cur);
  }
  return cur;
}

const isStr = (v, max = MAX.text) => typeof v === 'string' && v.length <= max;
const isId = (v) => typeof v === 'string' && v.length > 0 && v.length <= 64;

/** Returns { ok: true, data } or { ok: false, errors: [...] }. Never throws on bad input. */
export function validateBackup(input) {
  const errors = [];
  let raw = input;
  if (typeof raw === 'string') {
    if (raw.length > 20_000_000) return { ok: false, errors: ['File is too large'] };
    try { raw = JSON.parse(raw); } catch { return { ok: false, errors: ['Not valid JSON'] }; }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, errors: ['Not a Tallyday backup'] };
  if (raw.app !== APP_ID) return { ok: false, errors: ['This file is not a Tallyday backup'] };
  if (!Number.isInteger(raw.schema) || raw.schema < 1) return { ok: false, errors: ['Missing schema version'] };
  if (raw.schema > SCHEMA) return { ok: false, errors: [`Backup is from a newer version (schema ${raw.schema}). Update the app first.`] };

  let b;
  try { b = migrateBackup(raw); } catch (e) { return { ok: false, errors: [e.message] }; }

  const habits = arr(b.habits, 'habits', MAX.habits, errors);
  const tasks = arr(b.tasks, 'tasks', MAX.tasks, errors);
  const logs = arr(b.logs, 'logs', MAX.logs, errors);
  const notes = arr(b.notes, 'notes', MAX.notes, errors);

  const cleanHabits = [];
  habits.forEach((h, i) => {
    if (!h || !isId(h.id) || !isStr(h.name, 80) || !h.name.trim()) return errors.push(`habits[${i}]: needs id and name`);
    if (!Number.isInteger(h.target) || h.target < 1 || h.target > 1000) return errors.push(`habits[${i}]: target must be 1 to 1000`);
    if (!isISO(h.createdAt)) return errors.push(`habits[${i}]: bad createdAt`);
    const days = Array.isArray(h.days) ? h.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) : [];
    cleanHabits.push({ id: h.id, name: h.name.trim(), target: h.target, unit: isStr(h.unit, 30) ? h.unit : '', days, createdAt: h.createdAt, archived: !!h.archived, order: Number.isFinite(h.order) ? h.order : i });
  });
  const habitIds = new Set(cleanHabits.map((h) => h.id));

  const cleanTasks = [];
  tasks.forEach((t, i) => {
    if (!t || !isId(t.id) || !isStr(t.title, 200) || !t.title.trim()) return errors.push(`tasks[${i}]: needs id and title`);
    if (t.due != null && !isISO(t.due)) return errors.push(`tasks[${i}]: bad due date`);
    if (t.doneAt != null && !isISO(t.doneAt)) return errors.push(`tasks[${i}]: bad doneAt`);
    cleanTasks.push({ id: t.id, title: t.title.trim(), note: isStr(t.note, 1000) ? t.note : '', due: t.due || null, repeat: normalizeRule(t.repeat), done: !!t.done, doneAt: t.done ? t.doneAt || null : null, order: Number.isFinite(t.order) ? t.order : i, createdAt: isISO(t.createdAt) ? t.createdAt : (t.due || '2000-01-01') });
  });

  const cleanLogs = [];
  logs.forEach((l, i) => {
    if (!l || !habitIds.has(l.habitId) || !isISO(l.date) || !Number.isInteger(l.count) || l.count < 0 || l.count > 100000) return errors.push(`logs[${i}]: invalid entry`);
    if (l.count > 0) cleanLogs.push({ key: `${l.habitId}|${l.date}`, habitId: l.habitId, date: l.date, count: l.count });
  });

  const cleanNotes = [];
  notes.forEach((n, i) => {
    if (!n || !isISO(n.date) || !isStr(n.text, 2000)) return errors.push(`notes[${i}]: invalid entry`);
    if (n.text.trim()) cleanNotes.push({ date: n.date, text: n.text });
  });

  const s = b.settings && typeof b.settings === 'object' ? b.settings : {};
  const settings = {
    theme: ['auto', 'light', 'dark'].includes(s.theme) ? s.theme : 'auto',
    weekStart: [0, 1, 6].includes(s.weekStart) ? s.weekStart : 1,
    reminderOn: !!s.reminderOn,
    reminderTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(s.reminderTime || '') ? s.reminderTime : '20:00',
  };

  if (errors.length) return { ok: false, errors };
  return { ok: true, data: { habits: cleanHabits, tasks: cleanTasks, logs: cleanLogs, notes: cleanNotes, settings } };
}

function arr(v, name, max, errors) {
  if (v === undefined) return [];
  if (!Array.isArray(v)) { errors.push(`${name} must be a list`); return []; }
  if (v.length > max) { errors.push(`${name} has too many entries (max ${max})`); return []; }
  return v;
}

export function summaryText({ habitsDone, habitsTotal, tasksDone, note }, iso) {
  const lines = [`Tallyday ${iso}`, `Habits: ${habitsDone}/${habitsTotal}`, `Tasks done: ${tasksDone}`];
  if (note) lines.push(`Note: ${note}`);
  return lines.join('\n');
}
