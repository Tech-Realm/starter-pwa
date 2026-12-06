// Editor sheets for habits and tasks.

import { h, icon } from './lib/dom.js';
import { openSheet, confirmBox, toast } from './ui.js';
import { addHabit, updateHabit, deleteHabit, addTask, updateTask, deleteTask, restoreTask, state } from './store.js';
import { weekOrder, DAY_SHORT, today, addDays } from './lib/dates.js';
import { describeRule } from './lib/repeat.js';

const field = (label, control, hint) => h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), control, hint && h('span', { class: 'hint' }, hint));

export function habitSheet(habit) {
  const isNew = !habit;
  const days = new Set(habit ? habit.days : []);
  const name = h('input', { type: 'text', value: habit?.name || '', maxlength: 80, required: true, autocomplete: 'off', placeholder: 'Drink water' });
  const target = h('input', { type: 'number', inputmode: 'numeric', min: 1, max: 1000, value: String(habit?.target || 1) });
  const unit = h('input', { type: 'text', value: habit?.unit || '', maxlength: 30, placeholder: 'glasses', autocomplete: 'off' });
  if (days.size === 0) [0, 1, 2, 3, 4, 5, 6].forEach((d) => days.add(d)); // no list = every day
  const chips = weekOrder(state.settings.weekStart).map((d) => {
    const input = h('input', { type: 'checkbox', checked: days.has(d), on: { change: (e) => (e.target.checked ? days.add(d) : days.delete(d)) } });
    return h('label', { class: 'day-chip' }, input, h('span', {}, DAY_SHORT[d]));
  });
  const error = h('p', { class: 'form-error', role: 'alert' });

  const form = h('form', { class: 'sheet-body', on: { submit: async (e) => {
    e.preventDefault();
    if (!name.value.trim()) { error.textContent = 'Give the habit a name.'; name.focus(); return; }
    if (days.size === 0) { error.textContent = 'Pick at least one day.'; return; }
    const data = { name: name.value, target: Number(target.value) || 1, unit: unit.value, days: days.size === 7 ? [] : [...days] };
    if (isNew) await addHabit(data); else await updateHabit(habit.id, data);
    dlg.close();
    toast(isNew ? 'Habit added' : 'Habit saved');
  } } },
    field('Name', name),
    h('div', { class: 'two' }, field('Daily target', target, 'How many to count it done'), field('Unit', unit, 'Optional')),
    h('fieldset', { class: 'field' }, h('legend', { class: 'field-label' }, 'Repeat on'), h('div', { class: 'day-chips' }, chips)),
    error,
    h('div', { class: 'row-end' },
      !isNew && h('button', { class: 'btn btn-quiet', type: 'button', on: { click: async () => { await updateHabit(habit.id, { archived: !habit.archived }); dlg.close(); toast(habit.archived ? 'Habit restored' : 'Habit archived'); } } }, icon('archive', 18), habit.archived ? 'Restore' : 'Archive'),
      !isNew && h('button', { class: 'btn btn-danger-quiet', type: 'button', on: { click: async () => {
        if (await confirmBox({ title: 'Delete habit?', message: `"${habit.name}" and its whole history will be removed. Archive it instead to keep the history.`, ok: 'Delete', danger: true })) { await deleteHabit(habit.id); dlg.close(); toast('Habit deleted'); }
      } } }, icon('trash', 18), 'Delete'),
      h('span', { class: 'grow' }),
      h('button', { class: 'btn btn-primary', type: 'submit' }, isNew ? 'Add habit' : 'Save')));
  const dlg = openSheet(isNew ? 'New habit' : 'Edit habit', form);
  name.focus();
}

const REPEAT_OPTIONS = [
  ['none', 'Does not repeat'], ['daily', 'Every day'], ['weekdays', 'Every weekday'], ['weekly', 'Every week'], ['biweekly', 'Every 2 weeks'], ['monthly', 'Every month'],
];

function ruleFromChoice(choice, due) {
  const wd = new Date(`${due || today()}T12:00:00`).getDay();
  switch (choice) {
    case 'daily': return { type: 'daily', every: 1 };
    case 'weekdays': return { type: 'weekdays' };
    case 'weekly': return { type: 'weekly', every: 1, days: [wd] };
    case 'biweekly': return { type: 'weekly', every: 2, days: [wd] };
    case 'monthly': return { type: 'monthly', every: 1 };
    default: return null;
  }
}
function choiceFromRule(r) {
  if (!r) return 'none';
  if (r.type === 'weekly') return r.every === 2 ? 'biweekly' : 'weekly';
  return r.type;
}

export function taskSheet(task, defaults = {}) {
  const isNew = !task;
  const title = h('input', { type: 'text', value: task?.title ?? defaults.title ?? '', maxlength: 200, required: true, autocomplete: 'off', placeholder: 'Call the bank' });
  const due = h('input', { type: 'date', value: task?.due ?? defaults.due ?? '' });
  const repeat = h('select', {}, REPEAT_OPTIONS.map(([v, l]) => h('option', { value: v, selected: v === choiceFromRule(task?.repeat) }, l)));
  const note = h('textarea', { rows: 3, maxlength: 1000, placeholder: 'Optional details' }, task?.note || '');
  const quick = h('div', { class: 'quick-dates' },
    [['Today', 0], ['Tomorrow', 1], ['Next week', 7]].map(([l, n]) => h('button', { class: 'btn btn-chip', type: 'button', on: { click: () => { due.value = addDays(today(), n); } } }, l)),
    h('button', { class: 'btn btn-chip', type: 'button', on: { click: () => { due.value = ''; } } }, 'No date'));
  const error = h('p', { class: 'form-error', role: 'alert' });
  const hint = h('p', { class: 'hint' }, task?.repeat ? describeRule(task.repeat) : 'A repeating task schedules the next one when you finish it.');

  const form = h('form', { class: 'sheet-body', on: { submit: async (e) => {
    e.preventDefault();
    if (!title.value.trim()) { error.textContent = 'Write what needs doing.'; title.focus(); return; }
    const rule = task && repeat.value === choiceFromRule(task.repeat) ? task.repeat : ruleFromChoice(repeat.value, due.value); // untouched rules stay exactly as they were
    if (rule && !due.value) { error.textContent = 'A repeating task needs a due date.'; due.focus(); return; }
    const data = { title: title.value, due: due.value || null, repeat: rule, note: note.value };
    if (isNew) await addTask(data); else await updateTask(task.id, data);
    dlg.close();
    toast(isNew ? 'Task added' : 'Task saved');
  } } },
    field('Task', title),
    field('Due date', due), quick,
    field('Repeat', repeat), hint,
    field('Note', note),
    error,
    h('div', { class: 'row-end' },
      !isNew && h('button', { class: 'btn btn-danger-quiet', type: 'button', on: { click: async () => {
        const gone = await deleteTask(task.id);
        dlg.close();
        toast('Task deleted', { label: 'Undo', run: () => restoreTask(gone) });
      } } }, icon('trash', 18), 'Delete'),
      h('span', { class: 'grow' }),
      h('button', { class: 'btn btn-primary', type: 'submit' }, isNew ? 'Add task' : 'Save')));
  const dlg = openSheet(isNew ? 'New task' : 'Edit task', form);
  title.focus();
}
