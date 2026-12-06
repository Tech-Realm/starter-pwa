// IndexedDB wrapper (about 60 lines, no library) with versioned migrations.
//
// Stores (schema 3):
//   habits   { id, name, target, unit, days[], createdAt, archived, order }
//   logs     { key: "habitId|YYYY-MM-DD", habitId, date, count }     index: byDate
//   tasks    { id, title, note, due, repeat, done, doneAt, order, createdAt }   index: byDue
//   notes    { date, text }                    the one-line journal, keyed by day
//   meta     { key, value }                    settings and small flags
//   outbox   { id (auto), uid, type, payload, at, tries, nextTry }
//   synclog  { id (auto), at, status, type, message }
//
// To change the shape: bump VERSION, add STEPS[newVersion], and add a matching step in lib/backup.js.
// Steps run in order, so a phone still on schema 1 upgrades through 2 to 3 without losing data.

export const DB_NAME = 'tallyday';
export const VERSION = 3;

export const STEPS = {
  1(db) {
    db.createObjectStore('habits', { keyPath: 'id' });
    db.createObjectStore('logs', { keyPath: 'key' }).createIndex('byDate', 'date');
    db.createObjectStore('tasks', { keyPath: 'id' });
    db.createObjectStore('notes', { keyPath: 'date' });
    db.createObjectStore('meta', { keyPath: 'key' });
  },
  2(db) {
    db.createObjectStore('outbox', { keyPath: 'id', autoIncrement: true });
    db.createObjectStore('synclog', { keyPath: 'id', autoIncrement: true });
  },
  3(db, tx) {
    tx.objectStore('tasks').createIndex('byDue', 'due');
  },
};

let dbPromise;

export function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, VERSION);
      req.onupgradeneeded = (e) => {
        for (let v = e.oldVersion + 1; v <= e.newVersion; v++) STEPS[v](req.result, req.transaction);
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => db.close(); // let a newer tab upgrade
        resolve(db);
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('Close other Tallyday tabs to finish updating'));
    });
  }
  return dbPromise;
}

export const wrap = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });

/**
 * Run fn(...stores) inside one transaction; resolves with fn's result once the transaction committed.
 * Only await IndexedDB requests inside fn (a non-IDB await would let the transaction close).
 */
export async function run(names, mode, fn) {
  const db = await open();
  const list = Array.isArray(names) ? names : [names];
  return new Promise((resolve, reject) => {
    const tx = db.transaction(list, mode);
    let out;
    tx.oncomplete = () => resolve(out);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
    Promise.resolve(fn(...list.map((n) => tx.objectStore(n)))).then((v) => { out = v; }, (e) => { try { tx.abort(); } catch {} reject(e); });
  });
}

export const getAll = (name) => run(name, 'readonly', (s) => wrap(s.getAll()));
export const put = (name, value) => run(name, 'readwrite', (s) => wrap(s.put(value)));
export const del = (name, key) => run(name, 'readwrite', (s) => wrap(s.delete(key)));
export const clearStore = (name) => run(name, 'readwrite', (s) => wrap(s.clear()));
export const getOne = (name, key) => run(name, 'readonly', (s) => wrap(s.get(key)));
export async function count(name) { return run(name, 'readonly', (s) => wrap(s.count())); }
