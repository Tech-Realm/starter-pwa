import { h, icon } from '../lib/dom.js';
import { state, today, loadSample } from '../store.js';
import { currentStreak, bestStreak } from '../lib/streaks.js';
import { describeSchedule } from '../lib/repeat.js';
import { heatmap, habitLevel, tally, toast } from '../ui.js';
import { habitSheet } from '../sheets.js';

let showArchived = false;

export function renderHabits() {
  const iso = today();
  const active = state.habits.filter((x) => !x.archived);
  const archived = state.habits.filter((x) => x.archived);

  const card = (hb) => {
    const logs = state.logs[hb.id] || {};
    const cur = currentStreak(hb, logs, iso);
    const best = bestStreak(hb, logs, iso);
    return h('li', { class: 'card habit-card' },
      h('div', { class: 'habit-card-top' },
        h('div', {},
          h('h3', {}, hb.name),
          h('p', { class: 'row-sub' }, `${describeSchedule(hb.days)}${hb.target > 1 ? ` · ${hb.target} ${hb.unit || 'times'} a day` : ''}`.replace(' · ', ', '))),
        h('button', { class: 'btn', type: 'button', 'aria-label': `Edit ${hb.name}`, on: { click: () => habitSheet(hb) } }, icon('edit', 18), 'Edit')),
      h('div', { class: 'stats-inline' },
        h('div', {}, h('span', { class: 'stat-n' }, tally(cur), cur), h('span', { class: 'stat-l' }, 'current streak')),
        h('div', {}, h('span', { class: 'stat-n' }, best), h('span', { class: 'stat-l' }, 'best streak'))),
      heatmap({ todayISO: iso, weekStart: state.settings.weekStart, levelFor: habitLevel(hb, logs, iso), label: `${hb.name}, last 12 weeks` }));
  };

  return h('div', { class: 'view' },
    h('header', { class: 'view-head' },
      h('div', {}, h('h1', { tabindex: -1, 'data-title': '' }, 'Habits'), h('p', { class: 'date-line' }, 'Repeat what matters. Twelve weeks at a glance.')),
      h('button', { class: 'btn btn-primary', type: 'button', on: { click: () => habitSheet() } }, icon('plus', 18), 'New habit')),
    active.length
      ? h('ul', { class: 'cards' }, active.map(card))
      : h('section', { class: 'empty card' },
        h('h2', {}, 'No habits yet'),
        h('p', { class: 'muted' }, 'A habit is something you want to do on a schedule: drink 8 glasses of water, walk, read. Each day you tick it, the streak grows.'),
        h('div', { class: 'row-wrap' },
          h('button', { class: 'btn btn-primary', type: 'button', on: { click: () => habitSheet() } }, icon('plus', 18), 'Add your first habit'),
          h('button', { class: 'btn btn-quiet', type: 'button', on: { click: async () => { await loadSample(); toast('Sample data loaded'); } } }, 'Try with sample data'))),
    archived.length > 0 && h('section', { class: 'archived' },
      h('button', { class: 'btn btn-quiet', type: 'button', 'aria-expanded': String(showArchived), on: { click: () => { showArchived = !showArchived; document.dispatchEvent(new CustomEvent('tally:rerender')); } } }, icon('archive', 18), `Archived (${archived.length})`),
      showArchived && h('ul', { class: 'list card' }, archived.map((x) => h('li', { class: 'habit-row' },
        h('div', { class: 'row-main' }, h('span', { class: 'row-title static' }, x.name), h('span', { class: 'row-sub' }, `Best streak ${bestStreak(x, state.logs[x.id] || {}, iso)}`)),
        h('button', { class: 'btn', type: 'button', on: { click: () => habitSheet(x) } }, 'Open'))))));
}
