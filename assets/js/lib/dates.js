// Pure date helpers. Dates are local calendar days as "YYYY-MM-DD" strings, never timestamps,
// so streaks and "today" do not drift with time zones or daylight saving.

const pad = (n) => String(n).padStart(2, '0');

export function toISO(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function isISO(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = parseISO(s);
  return toISO(d) === s;
}

export function parseISO(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0); // noon: safe across DST shifts
}

export function today(now = new Date()) {
  return toISO(now);
}

export function addDays(iso, n) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

export function addMonths(iso, n) {
  const d = parseISO(iso);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last)); // Jan 31 + 1 month = Feb 28/29
  return toISO(d);
}

export function weekday(iso) {
  return parseISO(iso).getDay(); // 0 = Sunday
}

export function diffDays(a, b) {
  return Math.round((parseISO(a) - parseISO(b)) / 86400000);
}

/** First day of the week containing iso. weekStart: 0 Sunday, 1 Monday, 6 Saturday. */
export function startOfWeek(iso, weekStart = 1) {
  const back = (weekday(iso) - weekStart + 7) % 7;
  return addDays(iso, -back);
}

export function range(fromISO, toISOstr) {
  const out = [];
  for (let d = fromISO; d <= toISOstr; d = addDays(d, 1)) out.push(d);
  return out;
}

/** The 7 days of the week containing iso, in display order. */
export function weekDays(iso, weekStart = 1) {
  const s = startOfWeek(iso, weekStart);
  return range(s, addDays(s, 6));
}

/** Weekday indexes in display order, e.g. weekStart 1 -> [1,2,3,4,5,6,0]. */
export function weekOrder(weekStart = 1) {
  return Array.from({ length: 7 }, (_, i) => (weekStart + i) % 7);
}

export const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DAY_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatShort(iso) {
  const d = parseISO(iso);
  return `${DAY_SHORT[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** "Today", "Tomorrow", "Yesterday", "Overdue 3d", "Fri 11 Dec" relative to todayISO. */
export function relativeLabel(iso, todayISO) {
  const n = diffDays(iso, todayISO);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  if (n < 0) return `${-n} days overdue`;
  if (n < 7) return DAY_LONG[weekday(iso)];
  return formatShort(iso);
}
