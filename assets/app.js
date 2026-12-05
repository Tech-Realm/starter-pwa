// Streak: habits live in localStorage, the service worker makes it work offline.
const KEY = 'streak:v1';
const DAY = 86400000;

export const dayKey = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
const today = () => dayKey(Date.now());

// First run: three example habits with a few past days done, so the screen is never empty.
function seed() {
  const now = Date.now();
  const mk = (id, name, pattern) => {
    const done = {};
    pattern.forEach((on, i) => { if (on) done[dayKey(now - (pattern.length - i) * DAY)] = true; });
    return { id, name, created: dayKey(now - 30 * DAY), done };
  };
  return [
    mk('h1', 'Walk 20 minutes', [1, 1, 0, 1, 1, 1, 1, 1, 1]),
    mk('h2', 'Read 10 pages', [0, 1, 1, 1, 0, 1, 1, 1, 1]),
    mk('h3', 'No phone after 10 pm', [1, 0, 1, 0, 1, 1, 0, 1, 1]),
  ];
}

export function load() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY));
    if (Array.isArray(v)) return v;
  } catch { /* fall through to seed */ }
  const s = seed();
  save(s);
  return s;
}
function save(h) { localStorage.setItem(KEY, JSON.stringify(h)); }

// Consecutive days done, counting back from today (or from yesterday if today is not done yet).
export function streak(h, from = Date.now()) {
  let n = 0;
  let t = h.done[dayKey(from)] ? from : from - DAY;
  while (h.done[dayKey(t)]) { n += 1; t -= DAY; }
  return n;
}

let habits = load();
const $ = (id) => document.getElementById(id);
const list = $('habits');
const tpl = $('habit-tpl');

function render() {
  const t = today();
  const now = Date.now();
  const days = Array.from({ length: 7 }, (_, i) => now - (6 - i) * DAY);
  $('today-label').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  $('week-head').innerHTML = '<span></span>' + days.map((d, i) =>
    `<span class="${i === 6 ? 'today' : ''}">${new Date(d).toLocaleDateString(undefined, { weekday: 'narrow' })}</span>`).join('') + '<span></span>';

  list.replaceChildren();
  for (const h of habits) {
    const li = tpl.content.firstElementChild.cloneNode(true);
    const done = !!h.done[t];
    const s = streak(h);
    li.classList.toggle('done', done);
    li.querySelector('.habit-name').textContent = h.name;
    li.querySelector('.streak').textContent = s ? `${s} day${s === 1 ? '' : 's'}` : 'start today';
    const main = li.querySelector('.habit-main');
    main.setAttribute('aria-pressed', String(done));
    main.setAttribute('aria-label', `${h.name}, ${done ? 'done today' : 'not done today'}, streak ${s}`);
    main.addEventListener('click', () => toggle(h.id));
    li.querySelector('.dots').innerHTML = days.map((d, i) =>
      `<i class="${h.done[dayKey(d)] ? 'on' : ''} ${i === 6 ? 'today' : ''}"></i>`).join('');
    li.querySelector('.del').addEventListener('click', () => remove(h.id));
    list.append(li);
  }
  const doneCount = habits.filter((h) => h.done[t]).length;
  const total = habits.length;
  $('done-count').textContent = doneCount;
  $('total-count').textContent = total;
  $('ring').setAttribute('aria-label', `${doneCount} of ${total} done today`);
  $('ring-fill').style.strokeDashoffset = String(326.7 * (1 - (total ? doneCount / total : 0)));
  const best = habits.reduce((m, h) => Math.max(m, streak(h)), 0);
  $('best-line').textContent = `Best streak ${best} day${best === 1 ? '' : 's'}`;
  $('hint').textContent = total && doneCount === total ? 'All done today. See you tomorrow.' : 'Tap a habit to mark today done.';
  $('empty').hidden = total > 0;
  $('week-head').hidden = total === 0;
}

function toggle(id) {
  const t = today();
  habits = habits.map((h) => {
    if (h.id !== id) return h;
    const done = { ...h.done };
    if (done[t]) delete done[t]; else done[t] = true;
    return { ...h, done };
  });
  save(habits);
  render();
}
function remove(id) {
  habits = habits.filter((h) => h.id !== id);
  save(habits);
  render();
}

$('add-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = e.target.name.value.trim();
  if (!name) return;
  habits = [...habits, { id: 'h' + Date.now().toString(36), name, created: today(), done: {} }];
  save(habits);
  e.target.reset();
  render();
});
$('reset').addEventListener('click', () => {
  localStorage.removeItem(KEY);
  habits = load();
  render();
});

// Online / offline badge.
const net = $('net');
const setNet = () => {
  const on = navigator.onLine;
  net.textContent = on ? 'online' : 'offline';
  net.classList.toggle('offline', !on);
};
addEventListener('online', setNet);
addEventListener('offline', setNet);
setNet();

// Install button: shown only when the browser offers installation.
let deferred = null;
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferred = e;
  $('install').hidden = false;
});
$('install').addEventListener('click', async () => {
  if (!deferred) return;
  deferred.prompt();
  await deferred.userChoice;
  deferred = null;
  $('install').hidden = true;
});

// Re-render at midnight-ish when the tab comes back.
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

if ('serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

render();
