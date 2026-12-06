import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../assets/js/lib/dates.js';
import { nextDue, normalizeRule, describeRule, isScheduled, describeSchedule } from '../assets/js/lib/repeat.js';
import { currentStreak, bestStreak, cellLevel, dayRate, weeklyRates } from '../assets/js/lib/streaks.js';
import { enqueue, flush, backoffMs, MAX_TRIES } from '../assets/js/lib/outbox.js';
import { buildBackup, validateBackup, SCHEMA, APP_ID } from '../assets/js/lib/backup.js';

// ---- dates
test('dates: add, diff, week start', () => {
  assert.equal(D.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(D.addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(D.diffDays('2026-12-06', '2026-11-29'), 7);
  assert.equal(D.startOfWeek('2026-12-06', 1), '2026-11-30'); // Sunday 6 Dec, Monday start
  assert.equal(D.startOfWeek('2026-12-06', 0), '2026-12-06');
  assert.equal(D.startOfWeek('2026-12-05', 6), '2026-12-05');
  assert.deepEqual(D.weekOrder(1), [1, 2, 3, 4, 5, 6, 0]);
});
test('dates: month end clamping and validation', () => {
  assert.equal(D.addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(D.addMonths('2028-01-31', 1), '2028-02-29');
  assert.equal(D.addMonths('2026-11-30', 3), '2027-02-28');
  assert.ok(D.isISO('2028-02-29'));
  assert.ok(!D.isISO('2026-02-29'));
  assert.ok(!D.isISO('2026-2-1'));
  assert.ok(!D.isISO(20260101));
});
test('dates: DST weeks stay 7 days apart', () => {
  assert.equal(D.diffDays('2026-03-30', '2026-03-23'), 7);
  assert.equal(D.range('2026-10-24', '2026-11-02').length, 10);
});
test('dates: relative labels', () => {
  assert.equal(D.relativeLabel('2026-12-06', '2026-12-06'), 'Today');
  assert.equal(D.relativeLabel('2026-12-07', '2026-12-06'), 'Tomorrow');
  assert.equal(D.relativeLabel('2026-12-03', '2026-12-06'), '3 days overdue');
});

// ---- repeat rules
test('repeat: daily, weekdays, monthly', () => {
  assert.equal(nextDue('2026-12-06', { type: 'daily', every: 3 }), '2026-12-09');
  assert.equal(nextDue('2026-12-04', { type: 'weekdays' }), '2026-12-07'); // Friday -> Monday
  assert.equal(nextDue('2026-12-06', { type: 'weekdays' }), '2026-12-07'); // Sunday -> Monday
  assert.equal(nextDue('2026-01-31', { type: 'monthly', every: 1 }), '2026-02-28');
  assert.equal(nextDue('2026-12-06', null), null);
});
test('repeat: weekly picks the next chosen weekday', () => {
  const r = { type: 'weekly', every: 1, days: [1, 3] };
  assert.equal(nextDue('2026-12-07', r), '2026-12-09'); // Mon -> Wed
  assert.equal(nextDue('2026-12-09', r), '2026-12-14'); // Wed -> next Mon
});
test('repeat: every 2 weeks skips a week', () => {
  const r = { type: 'weekly', every: 2, days: [1] };
  assert.equal(nextDue('2026-12-07', r), '2026-12-21');
});
test('repeat: normalising bad rules', () => {
  assert.equal(normalizeRule({ type: 'nope' }), null);
  assert.deepEqual(normalizeRule({ type: 'daily', every: -4 }), { type: 'daily', every: 1 });
  assert.deepEqual(normalizeRule({ type: 'weekly', days: [] }), { type: 'weekly', every: 1, days: [1] });
  assert.equal(describeRule({ type: 'weekly', every: 2, days: [1, 4] }), 'Every 2 weeks on Mon, Thu');
});
test('repeat: habit schedules', () => {
  assert.ok(isScheduled({ days: [] }, '2026-12-06'));
  assert.ok(isScheduled({ days: [0] }, '2026-12-06'));
  assert.ok(!isScheduled({ days: [1, 2] }, '2026-12-06'));
  assert.equal(describeSchedule([1, 2, 3, 4, 5]), 'Weekdays');
  assert.equal(describeSchedule([6, 0]), 'Weekends');
  assert.equal(describeSchedule([1, 3]), 'Mon, Wed');
});

// ---- streaks
const T = '2026-12-06'; // Sunday
const mk = (over = {}) => ({ id: 'h', target: 1, days: [], createdAt: '2026-11-01', ...over });
const logsFor = (...days) => Object.fromEntries(days.map((d) => [d, 1]));

test('streak: consecutive days, today still open does not break it', () => {
  const logs = logsFor('2026-12-03', '2026-12-04', '2026-12-05');
  assert.equal(currentStreak(mk(), logs, T), 3);
  assert.equal(currentStreak(mk(), { ...logs, [T]: 1 }, T), 4);
});
test('streak: a missed day resets it', () => {
  assert.equal(currentStreak(mk(), logsFor('2026-12-03', '2026-12-05'), T), 1);
  assert.equal(currentStreak(mk(), {}, T), 0);
});
test('streak: unscheduled days are skipped', () => {
  const h = mk({ days: [1, 3, 5] }); // Mon Wed Fri
  const logs = logsFor('2026-12-02', '2026-12-04'); // Wed, Fri done; weekend gap ignored
  assert.equal(currentStreak(h, logs, T), 2);
  assert.equal(currentStreak(h, logsFor('2026-11-30', '2026-12-04'), T), 1); // Fri done, missed Wed 2 Dec
});
test('streak: numeric targets need the full count', () => {
  const h = mk({ target: 8, unit: 'glasses' });
  assert.equal(currentStreak(h, { '2026-12-05': 7 }, T), 0);
  assert.equal(currentStreak(h, { '2026-12-05': 8, '2026-12-04': 9 }, T), 2);
});
test('streak: does not look before the habit existed', () => {
  assert.equal(currentStreak(mk({ createdAt: '2026-12-05' }), logsFor('2026-12-05', '2026-12-04'), T), 1);
});
test('streak: best streak finds the longest run', () => {
  const logs = logsFor('2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-10', '2026-11-11');
  assert.equal(bestStreak(mk(), logs, T), 4);
  assert.equal(bestStreak(mk(), {}, T), 0);
});
test('heat cell levels', () => {
  const h = mk({ target: 2, days: [1, 2, 3, 4, 5] });
  assert.equal(cellLevel(h, { '2026-12-04': 2 }, '2026-12-04', T), 2);
  assert.equal(cellLevel(h, { '2026-12-04': 1 }, '2026-12-04', T), 1);
  assert.equal(cellLevel(h, {}, '2026-12-03', T), 0);
  assert.equal(cellLevel(h, {}, '2026-12-05', T), 'off'); // Saturday is not scheduled
});
test('rates: day and weekly', () => {
  const a = mk({ id: 'a' });
  const b = mk({ id: 'b' });
  const logs = { a: logsFor('2026-12-05'), b: {} };
  assert.equal(dayRate([a, b], logs, '2026-12-05', T), 0.5);
  assert.equal(dayRate([a, b], logs, '2026-12-07', T), null); // future
  const weeks = weeklyRates([a, b], logs, T, 1, 3);
  assert.equal(weeks.length, 3);
  assert.equal(weeks[2].start, '2026-11-30');
  assert.equal(weeks[2].sched, 14); // Mon 30 Nov to Sun 6 Dec, 2 habits
  assert.equal(weeks[2].done, 1);
});

// ---- outbox
function memAdapter() {
  let id = 0;
  const events = [];
  const logs = [];
  return {
    events, logs,
    add: async (e) => { const row = { id: ++id, ...e }; events.push(row); return row.id; },
    all: async () => events.map((e) => ({ ...e })),
    remove: async (i) => { events.splice(events.findIndex((e) => e.id === i), 1); },
    update: async (i, p) => Object.assign(events.find((e) => e.id === i), p),
    log: async (e) => { logs.push(e); },
  };
}
test('outbox: flush delivers in order and empties the queue', async () => {
  const a = memAdapter();
  await enqueue(a, 'habit.check', { n: 1 });
  await enqueue(a, 'task.add', { n: 2 });
  const seen = [];
  const r = await flush(a, async (e) => { seen.push(e.type); });
  assert.deepEqual(seen, ['habit.check', 'task.add']);
  assert.deepEqual(r, { sent: 2, failed: 0, dropped: 0, pending: 0 });
  assert.equal(a.logs.length, 2);
});
test('outbox: a failure keeps the event, backs off and keeps order', async () => {
  const a = memAdapter();
  await enqueue(a, 'one', {}, 1000);
  await enqueue(a, 'two', {}, 1000);
  const r = await flush(a, async () => { throw new Error('offline'); }, 5000);
  assert.equal(r.failed, 1);
  assert.equal(r.pending, 2);
  assert.equal(a.events[0].tries, 1);
  assert.equal(a.events[0].nextTry, 5000 + backoffMs(1));
  // still backing off: nothing is attempted
  let calls = 0;
  await flush(a, async () => { calls++; }, 5001);
  assert.equal(calls, 0);
  // force ignores the backoff (connection came back)
  const forced = await flush(a, async () => {}, 5002, { force: true });
  assert.equal(forced.sent, 2);
});
test('outbox: after the delay it goes through', async () => {
  const a = memAdapter();
  await enqueue(a, 'one', {}, 1000);
  await flush(a, async () => { throw new Error('offline'); }, 5000);
  // after the delay it goes through
  const r2 = await flush(a, async () => {}, 5000 + backoffMs(1) + 1);
  assert.equal(r2.sent, 1);
});
test('outbox: gives up after MAX_TRIES', async () => {
  const a = memAdapter();
  await enqueue(a, 'bad', {});
  let r;
  for (let i = 0; i < MAX_TRIES; i++) r = await flush(a, async () => { throw new Error('x'); }, 1e12 + i * 1e9);
  assert.equal(r.dropped, 1);
  assert.equal(r.pending, 0);
  assert.ok(a.logs.some((l) => l.status === 'dropped'));
});
test('outbox: backoff is capped', () => {
  assert.equal(backoffMs(1), 2000);
  assert.equal(backoffMs(30), 15 * 60_000);
});

// ---- backup
const sample = () => ({
  habits: [{ id: 'h1', name: 'Water', target: 8, unit: 'glasses', days: [], createdAt: '2026-11-01', archived: false, order: 0 }],
  tasks: [{ id: 't1', title: 'Call the plumber', note: '', due: '2026-12-07', repeat: { type: 'daily', every: 2 }, done: false, doneAt: null, order: 0, createdAt: '2026-12-01' }],
  logs: [{ habitId: 'h1', date: '2026-12-05', count: 8 }],
  notes: [{ date: '2026-12-05', text: 'Slow morning, good walk.' }],
  settings: { theme: 'dark', weekStart: 0, reminderOn: true, reminderTime: '07:30' },
});
test('backup: round trip', () => {
  const b = JSON.parse(JSON.stringify(buildBackup(sample(), new Date('2026-12-06T10:00:00Z'))));
  assert.equal(b.schema, SCHEMA);
  const r = validateBackup(b);
  assert.ok(r.ok, JSON.stringify(r.errors));
  assert.equal(r.data.habits[0].name, 'Water');
  assert.equal(r.data.logs[0].key, 'h1|2026-12-05');
  assert.equal(r.data.settings.weekStart, 0);
  assert.deepEqual(r.data.tasks[0].repeat, { type: 'daily', every: 2 });
});
test('backup: rejects junk without throwing', () => {
  for (const bad of ['{nope', '[]', 'null', '{"app":"other","schema":3}', { app: APP_ID }, { app: APP_ID, schema: 99 }, 42]) {
    const r = validateBackup(bad);
    assert.equal(r.ok, false, String(bad));
    assert.ok(r.errors.length > 0);
  }
});
test('backup: rejects bad rows with clear errors', () => {
  const b = buildBackup(sample());
  b.habits[0].target = 0;
  b.tasks[0].due = '2026-02-30';
  b.logs[0].habitId = 'missing';
  const r = validateBackup(b);
  assert.equal(r.ok, false);
  assert.ok(r.errors.some((e) => e.startsWith('habits[0]')));
  assert.ok(r.errors.some((e) => e.startsWith('tasks[0]')));
  assert.ok(r.errors.some((e) => e.startsWith('logs[0]')));
});
test('backup: migrates a v1 file', () => {
  const v1 = { app: APP_ID, schema: 1, habits: [{ id: 'h1', name: 'Walk', days: [1], createdAt: '2026-11-01' }], tasks: [{ id: 't', title: 'x', createdAt: '2026-12-01' }], checks: [{ habitId: 'h1', date: '2026-12-01' }], notes: [] };
  const r = validateBackup(v1);
  assert.ok(r.ok, JSON.stringify(r.errors));
  assert.equal(r.data.habits[0].target, 1);
  assert.equal(r.data.logs[0].count, 1);
  assert.equal(r.data.tasks[0].order, 0);
});
test('backup: strips unknown fields and clamps settings', () => {
  const b = buildBackup(sample());
  b.habits[0].evil = '<script>';
  b.settings = { theme: 'neon', weekStart: 3, reminderTime: '99:99' };
  const r = validateBackup(b);
  assert.ok(r.ok);
  assert.equal(r.data.habits[0].evil, undefined);
  assert.deepEqual(r.data.settings, { theme: 'auto', weekStart: 1, reminderOn: false, reminderTime: '20:00' });
});
