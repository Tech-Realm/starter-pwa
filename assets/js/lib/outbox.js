// Outbox queue logic, independent of where events are stored.
// `adapter` = { add(evt) -> id, all() -> evts, remove(id), update(id, patch), log(entry) }.
// The browser adapter (store.js) is IndexedDB; the tests use an array.
// An event is { id, type, payload, at, tries, nextTry }.

export const MAX_TRIES = 6;

export function backoffMs(tries) {
  return Math.min(15 * 60_000, 2000 * 2 ** Math.max(0, tries - 1)); // 2s, 4s, 8s ... capped at 15 min
}

export async function enqueue(adapter, type, payload, now = Date.now()) {
  const uid = globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : `${now}-${Math.random().toString(36).slice(2)}`;
  return adapter.add({ uid, type, payload, at: now, tries: 0, nextTry: 0 }); // uid lets a real server ignore duplicates
}

/**
 * Try to deliver every due event, oldest first. Stops at the first failure so order is kept.
 * deliver(evt) must resolve on success and throw/reject on failure.
 * force: ignore the backoff delay (used when the connection comes back).
 * Returns { sent, failed, dropped, pending }.
 */
export async function flush(adapter, deliver, now = Date.now(), { force = false } = {}) {
  const events = (await adapter.all()).sort((a, b) => a.id - b.id);
  let sent = 0;
  let failed = 0;
  let dropped = 0;
  for (const evt of events) {
    if (!force && evt.nextTry && evt.nextTry > now) break; // still backing off
    try {
      await deliver(evt);
      await adapter.remove(evt.id);
      await adapter.log({ at: now, status: 'sent', type: evt.type, message: `Delivered ${evt.type}` });
      sent++;
    } catch (err) {
      const tries = (evt.tries || 0) + 1;
      failed++;
      if (tries >= MAX_TRIES) {
        await adapter.remove(evt.id);
        await adapter.log({ at: now, status: 'dropped', type: evt.type, message: `Dropped ${evt.type} after ${tries} tries` });
        dropped++;
        continue;
      }
      await adapter.update(evt.id, { tries, nextTry: now + backoffMs(tries) });
      await adapter.log({ at: now, status: 'retry', type: evt.type, message: `Retry ${tries} for ${evt.type}: ${err && err.message ? err.message : err}` });
      break;
    }
  }
  const pending = (await adapter.all()).length;
  return { sent, failed, dropped, pending };
}
