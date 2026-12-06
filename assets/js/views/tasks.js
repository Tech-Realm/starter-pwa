import { h, icon } from '../lib/dom.js';
import { state, today, addTask, reorderTasks, loadSample } from '../store.js';
import { taskRow } from '../components.js';
import { taskSheet } from '../sheets.js';
import { toast } from '../ui.js';

let reorder = false;
let prefill = '';
export const setPrefill = (t) => { prefill = t || ''; };

const rerender = () => document.dispatchEvent(new CustomEvent('tally:rerender'));

export function renderTasks() {
  const iso = today();
  const open = state.tasks.filter((t) => !t.done).sort((a, b) => a.order - b.order);
  const groups = [
    { id: 'overdue', title: 'Overdue', items: open.filter((t) => t.due && t.due < iso), reorder: true },
    { id: 'today', title: 'Today', items: open.filter((t) => t.due === iso), reorder: true },
    { id: 'upcoming', title: 'Upcoming', items: open.filter((t) => t.due && t.due > iso).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.order - b.order)), reorder: false },
    { id: 'inbox', title: 'Inbox', items: open.filter((t) => !t.due), reorder: true },
  ];
  const done = state.tasks.filter((t) => t.done).sort((a, b) => (b.doneAt || '').localeCompare(a.doneAt || '')).slice(0, 20);

  const input = h('input', { type: 'text', 'data-keep': 'quick-tasks', 'data-fk': 'quick-tasks', 'aria-label': 'New task', placeholder: 'Add to inbox', maxlength: 200, autocomplete: 'off', value: prefill, enterkeyhint: 'done' });
  prefill = '';
  const dueInput = h('input', { type: 'date', 'data-keep': 'quick-due', 'aria-label': 'Due date (optional)', class: 'date-input' });
  const quick = h('form', { class: 'quick card', on: { submit: async (e) => {
    e.preventDefault();
    const v = input.value.trim();
    if (!v) return;
    input.value = '';
    await addTask({ title: v, due: dueInput.value || null });
    dueInput.value = '';
    input.focus();
  } } }, input, dueInput, h('button', { class: 'btn btn-primary', type: 'submit' }, icon('plus', 18), 'Add'));

  const section = (g) => {
    if (!g.items.length) return null;
    const canReorder = reorder && g.reorder;
    const ul = h('ul', { class: 'list' }, g.items.map((t, i) => taskRow(t, {
      reorder, canReorder, onEdit: taskSheet,
      onMove: (dir) => {
        const ids = g.items.map((x) => x.id);
        const j = i + dir;
        if (j < 0 || j >= ids.length) return;
        [ids[i], ids[j]] = [ids[j], ids[i]];
        reorderTasks(ids); // the re-render restores focus to the same arrow button
      },
      onDragEnd: (ids) => reorderTasks(ids),
    })));
    return h('section', { class: `card task-group g-${g.id}`, 'aria-labelledby': `g-${g.id}` },
      h('div', { class: 'card-head' }, h('h2', { id: `g-${g.id}` }, g.title), h('span', { class: 'badge' }, g.items.length)), ul);
  };

  const any = open.length > 0;
  return h('div', { class: 'view' },
    h('header', { class: 'view-head' },
      h('div', {}, h('h1', { tabindex: -1, 'data-title': '' }, 'Tasks'), h('p', { class: 'date-line' }, 'Inbox, due dates and repeats.')),
      h('div', { class: 'row-wrap' },
        any && h('button', { class: `btn${reorder ? ' btn-on' : ''}`, type: 'button', 'aria-pressed': String(reorder), on: { click: () => { reorder = !reorder; rerender(); } } }, icon('grip', 18), reorder ? 'Done reordering' : 'Reorder'),
        h('button', { class: 'btn btn-primary', type: 'button', on: { click: () => taskSheet() } }, icon('plus', 18), 'New task'))),
    quick,
    reorder && h('p', { class: 'hint' }, 'Use the arrows, or drag the handle. Upcoming tasks stay sorted by date.'),
    any ? h('div', { class: 'cards' }, groups.map(section)) : h('section', { class: 'empty card' },
      h('h2', {}, state.tasks.length ? 'All clear' : 'Your inbox is empty'),
      h('p', { class: 'muted' }, state.tasks.length ? 'Every task is done. New ones land here.' : 'Type above to capture a task. Add a date later, or make it repeat.'),
      !state.tasks.length && h('button', { class: 'btn btn-quiet', type: 'button', on: { click: async () => { await loadSample(); toast('Sample data loaded'); } } }, 'Try with sample data')),
    done.length > 0 && h('details', { class: 'card done-box', 'data-keep': 'done-box' },
      h('summary', {}, 'Done recently ', h('span', { class: 'badge' }, done.length)),
      h('ul', { class: 'list' }, done.map((t) => taskRow(t, { onEdit: taskSheet })))));
}
