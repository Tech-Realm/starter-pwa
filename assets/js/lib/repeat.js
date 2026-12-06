// Repeat rules for tasks and weekday schedules for habits. Pure functions.
//
// rule = null                                  no repeat
//      | { type: 'daily',    every: n }        every n days
//      | { type: 'weekdays' }                  Monday to Friday
//      | { type: 'weekly',   every: n, days: [0..6] }   on these weekdays, every n weeks
//      | { type: 'monthly',  every: n }        same day of month, every n months

import { addDays, addMonths, weekday, startOfWeek, diffDays } from './dates.js';

export const REPEAT_TYPES = ['daily', 'weekdays', 'weekly', 'monthly'];

export function normalizeRule(rule) {
  if (!rule || typeof rule !== 'object' || !REPEAT_TYPES.includes(rule.type)) return null;
  const every = Number.isInteger(rule.every) && rule.every > 0 && rule.every <= 365 ? rule.every : 1;
  if (rule.type === 'weekdays') return { type: 'weekdays' };
  if (rule.type === 'weekly') {
    const days = [...new Set((rule.days || []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
    return { type: 'weekly', every, days: days.length ? days : [1] };
  }
  return { type: rule.type, every };
}

/** The next due date strictly after `from` (a due date or the completion day). */
export function nextDue(from, rule) {
  const r = normalizeRule(rule);
  if (!r) return null;
  switch (r.type) {
    case 'daily':
      return addDays(from, r.every);
    case 'weekdays': {
      let d = addDays(from, 1);
      while ([0, 6].includes(weekday(d))) d = addDays(d, 1);
      return d;
    }
    case 'monthly':
      return addMonths(from, r.every);
    case 'weekly': {
      // Walk forward day by day; a day matches when its weekday is picked and its week
      // is a multiple of `every` weeks away from the week of `from`.
      const base = startOfWeek(from, 1);
      for (let i = 1; i <= 7 * r.every + 7; i++) {
        const d = addDays(from, i);
        const weeks = Math.floor(diffDays(startOfWeek(d, 1), base) / 7);
        if (r.days.includes(weekday(d)) && weeks % r.every === 0) return d;
      }
      return addDays(from, 7 * r.every);
    }
  }
  return null;
}

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function describeRule(rule) {
  const r = normalizeRule(rule);
  if (!r) return 'Does not repeat';
  if (r.type === 'weekdays') return 'Every weekday';
  if (r.type === 'daily') return r.every === 1 ? 'Every day' : `Every ${r.every} days`;
  if (r.type === 'monthly') return r.every === 1 ? 'Every month' : `Every ${r.every} months`;
  const days = r.days.map((d) => DAY[d]).join(', ');
  return r.every === 1 ? `Every week on ${days}` : `Every ${r.every} weeks on ${days}`;
}

/** Habit schedule: days is an array of weekday numbers; empty or missing means every day. */
export function isScheduled(habit, iso) {
  const days = habit.days;
  if (!Array.isArray(days) || days.length === 0 || days.length === 7) return true;
  return days.includes(weekday(iso));
}

export function describeSchedule(days) {
  if (!Array.isArray(days) || days.length === 0 || days.length === 7) return 'Every day';
  const set = new Set(days);
  if (set.size === 5 && [1, 2, 3, 4, 5].every((d) => set.has(d))) return 'Weekdays';
  if (set.size === 2 && set.has(0) && set.has(6)) return 'Weekends';
  return [1, 2, 3, 4, 5, 6, 0].filter((d) => set.has(d)).map((d) => DAY[d]).join(', ');
}
