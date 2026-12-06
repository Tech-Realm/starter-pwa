// SYNC TARGET (stub). This is the only place that would talk to a server.
//
// Every change in the app is queued in the IndexedDB outbox (see store.js, lib/outbox.js). A flush calls
// deliver() once per queued event, oldest first. Today deliver() resolves locally, so the "Sync log"
// screen shows what a real backend would have received. There is no server and no running cost.
//
// To use a real endpoint, replace the body of deliver():
//
//   const res = await fetch('https://api.example.com/tallyday/events', {
//     method: 'POST',
//     headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
//     body: JSON.stringify(evt),            // evt.uid is stable: let the server ignore duplicates
//   });
//   if (!res.ok) throw new Error(`Server said ${res.status}`);   // throwing keeps the event queued
//
// Then add the origin to connect-src in index.html, offline.html and _headers, and mirror the same call in sw.js
// (the service worker has its own copy of this function for the Background Sync path).
// Keep secrets on the server; anything in this file is public.

export async function deliver(evt) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('offline');
  await Promise.resolve(); // pretend the server accepted it
  return { ok: true, uid: evt.uid };
}
