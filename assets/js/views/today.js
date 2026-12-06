import { h, icon } from '../lib/dom.js';
import { state, activeHabits, addTask, setNote, countFor, loadSample, today } from '../store.js';
import { isScheduled } from '../lib/repeat.js';
import { isDone } from '../lib/streaks.js';
import { DAY_LONG, parseISO, relativeLabel } from '../lib/dates.js';
import { summaryText } from '../lib/backup.js';
import { habitRow, taskRow } from '../components.js';
import { habitSheet, taskSheet } from '../sheets.js';
import { toast, weekStrip } from '../ui.js';
import { thisWeekRates } from '../lib/streaks.js';
import { installState, promptInstall, isIOSSafari } from '../install.js';
import { shareText } from '../notify.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
let installDismissed = false;

export function todayData() {
  const iso = today();
  const habits = activeHabits().filter((h2) => h2.createdAt <= iso && isScheduled(h2, iso));
  const habitsDone = habits.filter((x) => isDone(x, state.logs[x.id], iso)).length;
  const tasks = state.tasks.filter((t) => !t.done && t.due && t.due <= iso).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.order - b.order));
  const doneToday = state.tasks.filter((t) => t.done && t.doneAt === iso);
  return { iso, habits, habitsDone, tasks, doneToday };
}

export function renderToday({ navigate }) {
  const { iso, habits, habitsDone, tasks, doneToday } = todayData();
  const d = parseISO(iso);
  const total = habits.length + tasks.length + doneToday.length;
  const done = habitsDone + doneToday.length;
  const empty = state.habits.length === 0 && state.tasks.length === 0;

  const pips = h('div', { class: 'pips', role: 'img', 'aria-label': `${done} of ${total} done today` },
    Array.from({ length: Math.min(total, 24) }, (_, i) => h('span', { class: `pip${i < Math.round((done / Math.max(total, 1)) * Math.min(total, 24)) ? ' on' : ''}` })));

  const share = h('button', { class: 'btn', type: 'button', on: { click: async () => {
    const text = summaryText({ habitsDone, habitsTotal: habits.length, tasksDone: doneToday.length, note: state.notes[iso] }, iso);
    const r = await shareText(`Tallyday ${iso}`, text);
    if (r === 'copied') toast('Day summary copied');
    else if (r === 'failed') toast('Could not share from this browser');
  } } }, icon('share', 18), 'navigator' in window && 'share' in navigator ? 'Share day' : 'Copy day');

  const quickInput = h('input', { type: 'text', 'data-keep': 'quick-today', 'aria-label': 'Add a task for today', placeholder: 'Add a task for today', maxlength: 200, autocomplete: 'off', enterkeyhint: 'done' });
  const quick = h('form', { class: 'quick', on: { submit: async (e) => {
    e.preventDefault();
    const v = quickInput.value.trim();
    if (!v) return;
    quickInput.value = '';
    await addTask({ title: v, due: iso });
  } } }, quickInput, h('button', { class: 'btn btn-primary', type: 'submit' }, icon('plus', 18), 'Add'));

  let saveTimer;
  const note = h('input', { type: 'text', class: 'journal', 'data-keep': 'journal', 'aria-label': 'One line about today', placeholder: 'One line about today', maxlength: 140, value: state.notes[iso] || '', autocomplete: 'off',
    on: { input: () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => setNote(iso, note.value), 500); }, blur: () => { clearTimeout(saveTimer); if ((state.notes[iso] || '') !== note.value.trim() && note.value !== (state.notes[iso] || '')) setNote(iso, note.value); } } });

  return h('div', { class: 'view today' },
    h('header', { class: 'view-head today-head' },
      h('div', {},
        h('h1', { tabindex: -1, 'data-title': '' }, DAY_LONG[d.getDay()]),
        h('p', { class: 'date-line' }, `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`)),
      h('div', { class: 'head-meta' },
        total > 0 ? h('p', { class: 'count-line' }, h('b', {}, done), ` of ${total} done`) : null,
        total > 0 ? pips : null)),

    installCard(),

    empty && h('section', { class: 'empty card' },
      h('h2', {}, 'Start with one small thing'),
      h('p', { class: 'muted' }, 'Add a habit you want to repeat, or a task for today. Everything stays on this device.'),
      h('div', { class: 'row-wrap' },
        h('button', { class: 'btn btn-primary', type: 'button', on: { click: () => habitSheet() } }, icon('plus', 18), 'Add a habit'),
        h('button', { class: 'btn', type: 'button', on: { click: () => taskSheet() } }, 'Add a task'),
        h('button', { class: 'btn btn-quiet', type: 'button', on: { click: async () => { await loadSample(); toast('Sample data loaded. Erase it in Settings.'); } } }, 'Try with sample data'))),

    h('div', { class: 'today-grid' },
      !empty && h('section', { class: 'card', 'aria-labelledby': 'h-habits' },
        h('div', { class: 'card-head' }, h('h2', { id: 'h-habits' }, 'Habits'), h('button', { class: 'btn btn-quiet', type: 'button', on: { click: () => habitSheet() } }, icon('plus', 16), 'New')),
        habits.length
          ? h('ul', { class: 'list' }, habits.map((x) => habitRow(x, iso, { onEdit: habitSheet })))
          : h('p', { class: 'muted pad' }, state.habits.length ? 'Nothing scheduled today. Enjoy the day off.' : 'No habits yet. Add one to start a streak.'),
        state.habits.length > 0 && h('div', { class: 'pad-x pad-b week-wrap' }, h('p', { class: 'field-label' }, 'This week'), weekStrip(thisWeekRates(state.habits, state.logs, iso, state.settings.weekStart)))),
      !empty && h('div', { class: 'stack' },
        h('section', { class: 'card', 'aria-labelledby': 'h-tasks' },
          h('div', { class: 'card-head' }, h('h2', { id: 'h-tasks' }, 'Tasks'), h('button', { class: 'btn btn-quiet', type: 'button', on: { click: () => navigate('tasks') } }, 'All tasks')),
          tasks.length || doneToday.length
            ? h('ul', { class: 'list' }, tasks.map((t) => taskRow(t, { onEdit: taskSheet })), doneToday.map((t) => taskRow(t, { onEdit: taskSheet })))
            : h('p', { class: 'muted pad' }, 'Nothing due today. Add a task below or pull one from your inbox.'),
          h('div', { class: 'pad-x' }, quick),
          tasks.length > 0 && h('p', { class: 'hint pad-x' }, 'Swipe a task right to finish it, or press Space on its box.')),
        h('section', { class: 'card', 'aria-labelledby': 'h-note' },
          h('div', { class: 'card-head' }, h('h2', { id: 'h-note' }, 'Today in one line')),
          h('div', { class: 'pad-x pad-b' }, note, h('div', { class: 'row-end top' }, share))))));
}

function installCard() {
  const s = installState();
  if (installDismissed || state.flags.installDismissed || (s !== 'prompt' && s !== 'ios')) return null;
  const dismiss = () => { installDismissed = true; import('../store.js').then((m) => m.setFlag('installDismissed', true)); document.dispatchEvent(new CustomEvent('tally:rerender')); };
  return h('section', { class: 'card install-card', 'aria-label': 'Install the app' },
    h('div', {}, h('h2', {}, 'Keep it on your home screen'),
      s === 'prompt'
        ? h('p', { class: 'muted' }, 'Opens in its own window, works offline and is one tap away.')
        : h('p', { class: 'muted' }, 'On iPhone or iPad: tap the Share button in Safari, then choose Add to Home Screen.')),
    h('div', { class: 'row-wrap' },
      s === 'prompt' && h('button', { class: 'btn btn-primary', type: 'button', on: { click: promptInstall } }, icon('install', 18), 'Install app'),
      h('button', { class: 'btn btn-quiet', type: 'button', on: { click: dismiss } }, 'Not now')));
}
