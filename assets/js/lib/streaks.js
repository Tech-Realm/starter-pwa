// Habit maths. Pure functions over plain data, so they run in Node tests and in the browser.
//
// habit: { id, days?: number[], target: number, createdAt: 'YYYY-MM-DD' }
// logs:  Map-like object { 'YYYY-MM-DD': count } for ONE habit
//
// A day counts toward a streak only if the habit is scheduled that day. Unscheduled days are
// skipped (they neither extend nor break a streak). Today does not break a streak until it ends.

import { addDays, diffDays, range, weekDays, startOfWeek } from './dates.js';
import { isScheduled } from './repeat.js';

export const countOn = (logs, iso) => (logs && logs[iso]) || 0;
export const isDone = (habit, logs, iso) => countOn(logs, iso) >= Math.max(1, habit.target || 1);

export function currentStreak(habit, logs, todayISO) {
  const start = habit.createdAt || todayISO;
  let streak = 0;
  for (let d = todayISO; d >= start; d = addDays(d, -1)) {
    if (!isScheduled(habit, d)) continue;
    if (isDone(habit, logs, d)) streak++;
    else if (d === todayISO) continue; // today is still open
    else break;
  }
  return streak;
}

export function bestStreak(habit, logs, todayISO) {
  const start = earliest(habit, logs, todayISO);
  let best = 0;
  let run = 0;
  for (let d = start; d <= todayISO; d = addDays(d, 1)) {
    if (!isScheduled(habit, d)) continue;
    if (isDone(habit, logs, d)) {
      run++;
      if (run > best) best = run;
    } else if (d !== todayISO) run = 0;
  }
  return best;
}

function earliest(habit, logs, todayISO) {
  let s = habit.createdAt || todayISO;
  for (const k of Object.keys(logs || {})) if (k < s) s = k; // backfilled or imported logs
  return s;
}

/** Level for one heat-map cell: 'off' (not scheduled / before creation / future), 0 (missed or open), 1 (partial), 2 (done). */
export function cellLevel(habit, logs, iso, todayISO) {
  if (iso > todayISO) return 'off';
  if (!isScheduled(habit, iso)) return 'off';
  if (iso < (habit.createdAt || todayISO) && !countOn(logs, iso)) return 'off';
  if (isDone(habit, logs, iso)) return 2;
  return countOn(logs, iso) > 0 ? 1 : 0;
}

/** Fraction (0..1) of scheduled habits finished on a day; null when nothing was scheduled. */
export function dayRate(habits, logsByHabit, iso, todayISO) {
  let sched = 0;
  let done = 0;
  for (const h of habits) {
    if (iso > todayISO || iso < h.createdAt || !isScheduled(h, iso)) continue;
    sched++;
    if (isDone(h, logsByHabit[h.id], iso)) done++;
  }
  return sched ? done / sched : null;
}

/** Completion per week for the last `weeks` weeks (oldest first). */
export function weeklyRates(habits, logsByHabit, todayISO, weekStart = 1, weeks = 12) {
  const thisWeek = startOfWeek(todayISO, weekStart);
  const out = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const first = addDays(thisWeek, -7 * w);
    let sched = 0;
    let done = 0;
    for (const d of range(first, addDays(first, 6))) {
      for (const h of habits) {
        if (d > todayISO || d < h.createdAt || !isScheduled(h, d)) continue;
        sched++;
        if (isDone(h, logsByHabit[h.id], d)) done++;
      }
    }
    out.push({ start: first, sched, done, rate: sched ? done / sched : null });
  }
  return out;
}

/** Seven day bars for the week containing todayISO. */
export function thisWeekRates(habits, logsByHabit, todayISO, weekStart = 1) {
  return weekDays(todayISO, weekStart).map((iso) => ({ iso, rate: dayRate(habits, logsByHabit, iso, todayISO), future: iso > todayISO }));
}

export const daysSince = (iso, todayISO) => diffDays(todayISO, iso);
