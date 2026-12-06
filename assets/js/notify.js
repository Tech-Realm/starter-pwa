// Reminders, app badge and sharing: every feature is detected, none is assumed.
//
// What works where (also shown in Settings):
//  - Notifications while the app is open or backgrounded: Chrome, Edge, Firefox, Safari 16.4+ (installed web app on iOS).
//    A timer in the page checks the clock and calls registration.showNotification().
//  - Scheduled notifications that fire with the app closed (Notification Triggers / TimestampTrigger):
//    only behind a Chrome flag today. Used when present, otherwise skipped.
//  - Periodic Background Sync (the service worker wakes up now and then): Chromium, installed app only.
//  - There is no push server here. A commented Web Push seam sits in sw.js (VAPID public key + PushManager.subscribe).

import { state, getMeta, setMeta, dueTodayCount, today } from './store.js';

const hasSW = 'serviceWorker' in navigator;

export function capabilities() {
  const reg = hasSW;
  return {
    notifications: 'Notification' in window && reg,
    triggers: 'Notification' in window && 'showTrigger' in Notification.prototype && typeof TimestampTrigger !== 'undefined',
    periodicSync: reg && 'PeriodicSyncManager' in window,
    backgroundSync: reg && 'SyncManager' in window,
    badge: 'setAppBadge' in navigator,
    share: 'share' in navigator,
    persist: !!(navigator.storage && navigator.storage.persist),
    estimate: !!(navigator.storage && navigator.storage.estimate),
  };
}

export const permission = () => ('Notification' in window ? Notification.permission : 'unsupported');

export async function askPermission() {
  if (!('Notification' in window)) return 'unsupported';
  return Notification.requestPermission();
}

async function registration() {
  return hasSW ? navigator.serviceWorker.ready : null;
}

export function reminderBody() {
  const due = dueTodayCount();
  return due ? `You have ${due} task${due === 1 ? '' : 's'} due and habits waiting. Take a minute to check in.` : 'Take a minute to tick off your habits and add a line about today.';
}

export async function showReminder(body = reminderBody()) {
  const reg = await registration();
  if (!reg || permission() !== 'granted') return false;
  await reg.showNotification('Tallyday', { body, tag: 'tallyday-reminder', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: './#/today' } });
  return true;
}

/** Called every 30 s while the app is open: fires once per day after the chosen time. */
export async function tickReminder(now = new Date()) {
  const s = state.settings;
  if (!s.reminderOn || permission() !== 'granted') return;
  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const day = today(now);
  if (hhmm < s.reminderTime) return;
  if ((await getMeta('reminderLast')) === day) return;
  await setMeta('reminderLast', day);
  await showReminder();
}

/** Register the optional background paths. Safe to call repeatedly. */
export async function syncReminderSchedule() {
  const reg = await registration();
  if (!reg) return;
  const on = state.settings.reminderOn && permission() === 'granted';

  // 1. Periodic Background Sync (Chromium, installed). The SW reads the reminder time from IndexedDB.
  try {
    if ('periodicSync' in reg) {
      if (on) {
        const status = await navigator.permissions.query({ name: 'periodic-background-sync' });
        if (status.state === 'granted') await reg.periodicSync.register('tallyday-reminder', { minInterval: 6 * 3600 * 1000 });
      } else {
        await reg.periodicSync.unregister('tallyday-reminder');
      }
    }
  } catch { /* unsupported or not allowed: fine */ }

  // 2. Notification Triggers: schedule the next reminder at the exact time, if the browser can.
  try {
    if (capabilities().triggers) {
      for (const n of await reg.getNotifications({ tag: 'tallyday-scheduled', includeTriggered: true })) n.close();
      if (on) {
        const [hh, mm] = state.settings.reminderTime.split(':').map(Number);
        const at = new Date();
        at.setHours(hh, mm, 0, 0);
        if (at <= new Date()) at.setDate(at.getDate() + 1);
        await reg.showNotification('Tallyday', { body: reminderBody(), tag: 'tallyday-scheduled', showTrigger: new TimestampTrigger(at.getTime()), data: { url: './#/today' } });
      }
    }
  } catch { /* ignore */ }
}

export async function setBadge(count) {
  try {
    if (!('setAppBadge' in navigator)) return;
    if (count > 0) await navigator.setAppBadge(count); else await navigator.clearAppBadge();
  } catch { /* badge needs an installed app on some platforms */ }
}

export async function shareText(title, text) {
  if (navigator.share) {
    try { await navigator.share({ title, text }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
  }
  try { await navigator.clipboard.writeText(text); return 'copied'; } catch { return 'failed'; }
}

export async function storageInfo() {
  const out = { usage: null, quota: null, persisted: null };
  try {
    if (navigator.storage?.estimate) Object.assign(out, await navigator.storage.estimate());
    if (navigator.storage?.persisted) out.persisted = await navigator.storage.persisted();
  } catch { /* ignore */ }
  return out;
}

export async function requestPersistent() {
  try { return navigator.storage?.persist ? await navigator.storage.persist() : false; } catch { return false; }
}
