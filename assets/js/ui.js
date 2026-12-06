// Shared UI pieces: toasts, sheets (native <dialog>), confirm, tally glyph, heat map and bar chart (hand-drawn SVG).

import { h, icon, $ } from './lib/dom.js';
import { addDays, startOfWeek, weekOrder, DAY_SHORT, parseISO } from './lib/dates.js';
import { cellLevel, dayRate } from './lib/streaks.js';

// ---- toast ----------------------------------------------------------------
let toastTimer;
export function toast(message, action) {
  const box = $('#toasts');
  box.replaceChildren();
  const el = h('div', { class: 'toast' }, h('span', {}, message),
    action && h('button', { class: 'btn btn-quiet', type: 'button', on: { click: () => { box.replaceChildren(); action.run(); } } }, action.label));
  box.append(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.replaceChildren(), action ? 7000 : 3200);
}

// ---- sheets -----------------------------------------------------------------
/** A modal sheet: bottom sheet on phones, centred card on desktop. The native <dialog> traps focus and handles Esc. */
export function openSheet(title, body, { onClose } = {}) {
  const dlg = h('dialog', { class: 'sheet', 'aria-labelledby': 'sheet-title' },
    h('div', { class: 'sheet-head' },
      h('h2', { id: 'sheet-title' }, title),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close', on: { click: () => dlg.close() } }, icon('x'))),
    body);
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); // backdrop tap
  dlg.addEventListener('close', () => { dlg.remove(); onClose && onClose(); });
  document.body.append(dlg);
  dlg.showModal();
  return dlg;
}

export function confirmBox({ title, message, ok = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    let answer = false;
    const body = h('div', { class: 'sheet-body' },
      h('p', { class: 'muted' }, message),
      h('div', { class: 'row-end' },
        h('button', { class: 'btn', type: 'button', on: { click: () => dlg.close() } }, 'Cancel'),
        h('button', { class: `btn ${danger ? 'btn-danger' : 'btn-primary'}`, type: 'button', on: { click: () => { answer = true; dlg.close(); } } }, ok)));
    const dlg = openSheet(title, body, { onClose: () => resolve(answer) });
    dlg.querySelector('.btn').focus();
  });
}

// ---- tally glyph: the app's mark. One stroke per day of streak, the fifth crosses the four. -------
export function tally(n) {
  const k = Math.min(Math.max(n, 0), 5);
  const kids = [];
  for (let i = 0; i < Math.min(k, 4); i++) kids.push(h('line', { x1: 4 + i * 5, y1: 3, x2: 4 + i * 5, y2: 17 }));
  if (k === 5) kids.push(h('line', { x1: 1, y1: 15, x2: 22, y2: 5 }));
  return h('svg', { viewBox: '0 0 24 20', width: 24, height: 20, class: 'tally', 'aria-hidden': 'true' }, kids);
}

// ---- heat map ----------------------------------------------------------------
const WEEKS = 12;

/**
 * levelFor(iso) -> 'off' | 0 | 1 | 2 | 3. Columns are weeks (oldest left), rows are weekdays in week-start order.
 */
export function heatmap({ todayISO, weekStart, levelFor, size = 13, gap = 3, label }) {
  const first = addDays(startOfWeek(todayISO, weekStart), -7 * (WEEKS - 1));
  const w = WEEKS * (size + gap) - gap;
  const hgt = 7 * (size + gap) - gap;
  const rects = [];
  for (let c = 0; c < WEEKS; c++) {
    for (let r = 0; r < 7; r++) {
      const iso = addDays(first, c * 7 + r);
      if (iso > todayISO) continue;
      const lv = levelFor(iso);
      rects.push(h('rect', { x: c * (size + gap), y: r * (size + gap), width: size, height: size, rx: Math.max(2, size / 5), class: `hm hm-${lv}${iso === todayISO ? ' hm-today' : ''}` },
        h('title', {}, `${iso}`)));
    }
  }
  return h('svg', { viewBox: `0 0 ${w} ${hgt}`, class: 'heatmap', role: 'img', 'aria-label': label || 'Last 12 weeks' }, rects);
}

export function habitLevel(habit, logs, todayISO) {
  return (iso) => {
    const lv = cellLevel(habit, logs, iso, todayISO);
    return lv === 'off' ? 'off' : lv === 2 ? 3 : lv === 1 ? 2 : 0;
  };
}

export function overallLevel(habits, logsByHabit, todayISO) {
  return (iso) => {
    const r = dayRate(habits, logsByHabit, iso, todayISO);
    if (r == null) return 'off';
    return r >= 1 ? 3 : r >= 0.5 ? 2 : r > 0 ? 1 : 0;
  };
}

// ---- weekly bar chart -----------------------------------------------------------
/** weeks: [{ start, rate|null }]; the last bar is the current week. */
export function weeklyChart(weeks) {
  const W = 360, H = 170, padL = 30, padB = 24, padT = 12;
  const plotH = H - padB - padT;
  const slot = (W - padL) / weeks.length;
  const bw = Math.min(20, slot - 6);
  const y = (pct) => padT + plotH * (1 - pct);
  const kids = [];
  for (const g of [0, 0.5, 1]) {
    kids.push(h('line', { x1: padL, x2: W, y1: y(g), y2: y(g), class: 'grid' }));
    kids.push(h('text', { x: padL - 6, y: y(g) + 4, class: 'axis', 'text-anchor': 'end' }, `${g * 100}%`));
  }
  weeks.forEach((wk, i) => {
    const x = padL + i * slot + (slot - bw) / 2;
    const last = i === weeks.length - 1;
    if (wk.rate == null) {
      kids.push(h('line', { x1: x, x2: x + bw, y1: y(0) - 1, y2: y(0) - 1, class: 'bar-empty' }));
    } else {
      const bh = Math.max(3, plotH * wk.rate);
      kids.push(h('rect', { x, y: y(0) - bh, width: bw, height: bh, rx: 4, class: last ? 'bar bar-now' : 'bar' },
        h('title', {}, `Week of ${wk.start}: ${Math.round(wk.rate * 100)}%`)));
    }
    if ((weeks.length - 1 - i) % 3 === 0) kids.push(h('text', { x: x + bw / 2, y: H - 6, class: 'axis', 'text-anchor': 'middle' }, String(parseISO(wk.start).getDate())));
  });
  const latest = weeks[weeks.length - 1];
  return h('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': `Habit completion for the last ${weeks.length} weeks. This week ${latest.rate == null ? 'has no data' : Math.round(latest.rate * 100) + '%'}.` }, kids);
}

/** Seven small day bars for the current week. */
export function weekStrip(days) {
  return h('div', { class: 'week-strip', role: 'img', 'aria-label': 'This week day by day' },
    days.map((d) => h('div', { class: `ws${d.future ? ' ws-future' : ''}` },
      h('div', { class: 'ws-bar' }, h('div', { class: 'ws-fill', vars: { '--v': d.rate == null ? 0 : d.rate } })),
      h('span', {}, DAY_SHORT[parseISO(d.iso).getDay()].slice(0, 1)))));
}

export { weekOrder };
