import { h } from '../lib/dom.js';
import { state, today, activeHabits } from '../store.js';
import { weeklyRates, thisWeekRates, currentStreak, bestStreak } from '../lib/streaks.js';
import { startOfWeek, formatShort } from '../lib/dates.js';
import { heatmap, overallLevel, weeklyChart, weekStrip, tally } from '../ui.js';

export function renderInsights() {
  const iso = today();
  const ws = state.settings.weekStart;
  const habits = state.habits; // archived habits keep counting for past weeks
  const weeks = weeklyRates(habits, state.logs, iso, ws, 12);
  const now = weeks[weeks.length - 1];
  const prev = weeks[weeks.length - 2];
  const weekStart = startOfWeek(iso, ws);
  const tasksDone = state.tasks.filter((t) => t.done && t.doneAt >= weekStart && t.doneAt <= iso).length;
  const pct = (r) => (r == null ? '–' : `${Math.round(r * 100)}%`);
  const delta = now.rate != null && prev && prev.rate != null ? Math.round((now.rate - prev.rate) * 100) : null;

  const streaks = habits.filter((x) => !x.archived).map((x) => ({ x, best: bestStreak(x, state.logs[x.id] || {}, iso), cur: currentStreak(x, state.logs[x.id] || {}, iso) })).sort((a, b) => b.best - a.best || b.cur - a.cur);
  const notes = Object.entries(state.notes).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 10);
  const hasData = habits.length > 0 || state.tasks.length > 0;

  return h('div', { class: 'view' },
    h('header', { class: 'view-head' }, h('div', {}, h('h1', { tabindex: -1, 'data-title': '' }, 'Insights'), h('p', { class: 'date-line' }, 'How the last few weeks went.'))),
    !hasData && h('section', { class: 'empty card' }, h('h2', {}, 'Nothing to chart yet'), h('p', { class: 'muted' }, 'Tick a few habits over the next days and this page fills in. Want a preview? Load sample data in Settings.')),
    hasData && h('div', { class: 'insight-grid' },
      h('section', { class: 'card stat-cards', 'aria-label': 'This week' },
        h('div', { class: 'stat' }, h('span', { class: 'stat-big' }, pct(now.rate)), h('span', { class: 'stat-l' }, 'habits done this week'), delta != null && h('span', { class: `delta ${delta >= 0 ? 'up' : 'down'}` }, `${delta >= 0 ? '+' : ''}${delta} pts vs last week`)),
        h('div', { class: 'stat' }, h('span', { class: 'stat-big' }, tasksDone), h('span', { class: 'stat-l' }, 'tasks finished this week')),
        weekStrip(thisWeekRates(habits, state.logs, iso, ws))),
      h('section', { class: 'card', 'aria-labelledby': 'i-weeks' },
        h('div', { class: 'card-head' }, h('h2', { id: 'i-weeks' }, 'Weekly completion')),
        h('div', { class: 'pad-x pad-b' }, weeklyChart(weeks), h('p', { class: 'hint' }, 'Share of scheduled habits finished each week. The bar for this week is still filling.'))),
      h('section', { class: 'card', 'aria-labelledby': 'i-heat' },
        h('div', { class: 'card-head' }, h('h2', { id: 'i-heat' }, 'Every habit, 12 weeks')),
        h('div', { class: 'pad-x pad-b' }, heatmap({ todayISO: iso, weekStart: ws, levelFor: overallLevel(habits, state.logs, iso), size: 15, label: 'All habits, last 12 weeks' }),
          h('div', { class: 'legend' }, h('span', {}, 'Less'), [0, 1, 2, 3].map((n) => h('i', { class: `lg hm-${n}` })), h('span', {}, 'More')))),
      h('section', { class: 'card', 'aria-labelledby': 'i-best' },
        h('div', { class: 'card-head' }, h('h2', { id: 'i-best' }, 'Best streaks')),
        streaks.length ? h('ol', { class: 'list best' }, streaks.slice(0, 6).map(({ x, best, cur }) => h('li', {},
          h('div', { class: 'row-main' }, h('span', { class: 'row-title static' }, x.name), h('span', { class: 'row-sub' }, cur > 0 ? `${cur} now` : 'Not running')),
          h('div', { class: 'streak' }, tally(best), h('b', {}, best), h('span', { class: 'sr' }, ' days best'))))) : h('p', { class: 'muted pad' }, 'Add a habit to track streaks.')),
      h('section', { class: 'card', 'aria-labelledby': 'i-notes' },
        h('div', { class: 'card-head' }, h('h2', { id: 'i-notes' }, 'Journal lines')),
        notes.length ? h('ul', { class: 'list notes' }, notes.map(([d, text]) => h('li', {}, h('span', { class: 'note-date' }, formatShort(d)), h('p', {}, text)))) : h('p', { class: 'muted pad' }, 'Your one-line notes from Today collect here.'))));
}
