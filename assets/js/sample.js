// "Load sample data" fills the app with clearly fictional habits and tasks so you can see every screen.
// Loaded lazily, only when someone asks for it.

import { addDays, weekday } from './lib/dates.js';

export function sampleData(todayISO) {
  const created = addDays(todayISO, -90);
  const habits = [
    { id: 's-water', name: 'Drink water', target: 8, unit: 'glasses', days: [], order: 0 },
    { id: 's-walk', name: 'Walk outside', target: 1, unit: '', days: [], order: 1 },
    { id: 's-read', name: 'Read 20 pages', target: 1, unit: '', days: [], order: 2 },
    { id: 's-stretch', name: 'Stretch', target: 1, unit: '', days: [1, 3, 5], order: 3 },
    { id: 's-plan', name: 'Plan tomorrow', target: 1, unit: '', days: [0, 1, 2, 3, 4], order: 4 },
  ].map((h) => ({ ...h, createdAt: created, archived: false }));

  // Deterministic pseudo-history so the heat map has a pattern (no randomness: same every time).
  const odds = { 's-water': 0.8, 's-walk': 0.7, 's-read': 0.55, 's-stretch': 0.75, 's-plan': 0.65 };
  const logs = [];
  for (const h of habits) {
    for (let back = 1; back <= 84; back++) {
      const date = addDays(todayISO, -back);
      if (h.days.length && !h.days.includes(weekday(date))) continue;
      const roll = ((back * 37 + h.order * 53 + back * back * 7) % 100) / 100;
      const recent = back < 6 ? 0.25 : 0; // a live streak on the first habits
      if (roll < odds[h.id] + recent) logs.push({ habitId: h.id, date, count: h.target });
      else if (roll < odds[h.id] + 0.1 && h.target > 1) logs.push({ habitId: h.id, date, count: Math.ceil(h.target / 2) });
    }
  }
  const tasks = [
    { title: 'Renew library card', due: addDays(todayISO, -1), repeat: null },
    { title: 'Water the plants', due: todayISO, repeat: { type: 'weekly', every: 1, days: [0, 3] } },
    { title: 'Reply to the landlord', due: todayISO, repeat: null },
    { title: 'Book a dentist visit', due: addDays(todayISO, 2), repeat: null },
    { title: 'Take out recycling', due: addDays(todayISO, 3), repeat: { type: 'weekly', every: 1, days: [4] } },
    { title: 'Pay rent', due: addDays(todayISO, 9), repeat: { type: 'monthly', every: 1 } },
    { title: 'Ideas for the weekend trip', due: null, repeat: null },
    { title: 'Sort the photo folder', due: null, repeat: null },
  ].map((t, i) => ({ id: `s-t${i}`, note: '', done: false, doneAt: null, order: i, createdAt: addDays(todayISO, -3), ...t }));
  tasks.push({ id: 's-t-done1', title: 'Order printer paper', note: '', due: null, repeat: null, done: true, doneAt: addDays(todayISO, -1), order: 20, createdAt: addDays(todayISO, -4) });
  tasks.push({ id: 's-t-done2', title: 'Back up the laptop', note: '', due: null, repeat: null, done: true, doneAt: addDays(todayISO, -2), order: 21, createdAt: addDays(todayISO, -5) });

  const notes = [
    { date: addDays(todayISO, -1), text: 'Long walk after lunch, head felt clear.' },
    { date: addDays(todayISO, -2), text: 'Slow day. Finished the chapter anyway.' },
    { date: addDays(todayISO, -4), text: 'Rain all day, stretched twice.' },
  ];
  return { habits, tasks, logs: logs.map((l) => ({ ...l, key: `${l.habitId}|${l.date}` })), notes, settings: {} };
}
