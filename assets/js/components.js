// Rows used on more than one screen: habit check-in rows and task rows (swipe, keyboard, reorder).

import { h, icon } from './lib/dom.js';
import { state, countFor, setCount, toggleTask, today } from './store.js';
import { currentStreak } from './lib/streaks.js';
import { describeSchedule, describeRule } from './lib/repeat.js';
import { relativeLabel } from './lib/dates.js';
import { tally } from './ui.js';

export function habitRow(habit, iso, { onEdit }) {
  const count = countFor(habit.id, iso);
  const multi = habit.target > 1;
  const done = count >= habit.target;
  const streak = currentStreak(habit, state.logs[habit.id], today());
  const unit = habit.unit || 'times';
  const label = multi ? `Add one. ${count} of ${habit.target} ${unit} for ${habit.name}` : `${habit.name}, ${done ? 'done' : 'not done'}`;

  const tile = h('button', {
    class: `tick${done ? ' is-done' : ''}${multi ? ' is-multi' : ''}`, type: 'button', 'data-fk': `habit-${habit.id}`,
    'aria-label': label, 'aria-pressed': multi ? null : String(done),
    vars: { '--p': Math.min(1, count / habit.target) },
    on: { click: () => setCount(habit.id, iso, multi ? (done ? 0 : count + 1) : (done ? 0 : 1)) },
  }, multi && !done ? h('span', { class: 'tick-n' }, count) : icon('check', 22));

  return h('li', { class: `habit-row${done ? ' is-done' : ''}` },
    tile,
    h('div', { class: 'row-main' },
      h('button', { class: 'row-title', type: 'button', on: { click: () => onEdit(habit) }, 'aria-label': `Edit ${habit.name}` }, habit.name),
      h('span', { class: 'row-sub' }, multi ? `${count} of ${habit.target} ${habit.unit || ''}`.trim() : describeSchedule(habit.days))),
    multi && count > 0 && h('button', { class: 'icon-btn', type: 'button', 'aria-label': `Remove one from ${habit.name}`, on: { click: () => setCount(habit.id, iso, count - 1) } }, icon('minus', 18)),
    streak > 0 && h('div', { class: 'streak', title: `${streak}-day streak` }, tally(streak), h('b', {}, streak), h('span', { class: 'sr' }, ' day streak')));
}

const SWIPE_AT = 88;

/**
 * opts: { reorder, canReorder, onEdit, onMove(dir), onDragEnd(list) }
 * Complete: tap the box (Space/Enter when focused), or swipe right on touch. Edit: tap the title.
 */
export function taskRow(t, opts = {}) {
  const todayISO = today();
  const overdue = t.due && t.due < todayISO && !t.done;
  const check = h('button', {
    class: `tick tick-sq${t.done ? ' is-done' : ''}`, type: 'button', 'data-fk': `task-${t.id}`, 'aria-pressed': String(t.done),
    'aria-label': `${t.title}, ${t.done ? 'done' : 'not done'}`, on: { click: () => toggleTask(t.id) },
  }, icon('check', 22));

  const inner = h('div', { class: 'task-in' },
    check,
    h('div', { class: 'row-main' },
      h('button', { class: 'row-title', type: 'button', on: { click: () => opts.onEdit && opts.onEdit(t) }, 'aria-label': `Edit ${t.title}` }, t.title),
      (t.due || t.repeat) && h('span', { class: `row-sub${overdue ? ' is-late' : ''}` },
        t.due && h('span', { class: 'chip' }, icon('calendar', 14), relativeLabel(t.due, todayISO)),
        t.repeat && h('span', { class: 'chip', title: describeRule(t.repeat) }, icon('repeat', 14), describeRule(t.repeat)))),
    opts.reorder && opts.canReorder && h('div', { class: 'reorder' },
      h('button', { class: 'icon-btn', type: 'button', 'data-fk': `up-${t.id}`, 'aria-label': `Move ${t.title} up`, on: { click: () => opts.onMove(-1) } }, icon('up', 18)),
      h('button', { class: 'icon-btn', type: 'button', 'data-fk': `down-${t.id}`, 'aria-label': `Move ${t.title} down`, on: { click: () => opts.onMove(1) } }, icon('down', 18)),
      h('button', { class: 'icon-btn grip', type: 'button', 'aria-label': `Drag ${t.title} to reorder`, 'data-grip': '' }, icon('grip', 18))));

  const row = h('li', { class: `task${t.done ? ' is-done' : ''}`, 'data-id': t.id },
    h('div', { class: 'swipe-bg', 'aria-hidden': 'true' }, icon('check', 20), 'Done'), inner);

  if (!t.done && !opts.reorder) attachSwipe(row, inner, () => toggleTask(t.id));
  if (opts.reorder && opts.canReorder) attachDrag(row, opts.onDragEnd);
  return row;
}

function attachSwipe(row, inner, onDone) {
  let sx = 0, sy = 0, dx = 0, active = false, locked = false;
  const reset = () => { row.classList.remove('swiping', 'armed'); row.style.removeProperty('--dx'); active = locked = false; dx = 0; };
  inner.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || e.target.closest('.tick, .reorder')) return; // swipe is a touch gesture; mouse and keyboard use the box
    sx = e.clientX; sy = e.clientY; active = true; locked = false; dx = 0;
  });
  inner.addEventListener('pointermove', (e) => {
    if (!active) return;
    const mx = e.clientX - sx, my = e.clientY - sy;
    if (!locked) {
      if (Math.abs(my) > 10 && Math.abs(my) > Math.abs(mx)) { active = false; return; } // it is a scroll
      if (Math.abs(mx) < 10) return;
      locked = true;
      inner.setPointerCapture(e.pointerId);
      row.classList.add('swiping');
    }
    dx = Math.max(0, mx);
    row.style.setProperty('--dx', `${dx}px`);
    row.classList.toggle('armed', dx >= SWIPE_AT);
  });
  const end = () => {
    if (!active) return;
    if (locked && dx >= SWIPE_AT) { row.classList.add('swiped-out'); setTimeout(onDone, 180); } else reset();
  };
  inner.addEventListener('pointerup', end);
  inner.addEventListener('pointercancel', reset);
}

function attachDrag(row, onDragEnd) {
  const grip = row.querySelector('[data-grip]');
  if (!grip) return;
  grip.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    grip.setPointerCapture(e.pointerId);
    row.classList.add('dragging');
    const list = row.parentElement;
    const move = (ev) => {
      for (const sib of [...list.children]) {
        if (sib === row) continue;
        const r = sib.getBoundingClientRect();
        if (ev.clientY > r.top && ev.clientY < r.bottom) {
          const after = ev.clientY > r.top + r.height / 2;
          list.insertBefore(row, after ? sib.nextSibling : sib);
          break;
        }
      }
    };
    const up = () => {
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', up);
      grip.removeEventListener('pointercancel', up);
      row.classList.remove('dragging');
      onDragEnd([...list.children].map((li) => li.dataset.id));
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up);
    grip.addEventListener('pointercancel', up);
  });
}
