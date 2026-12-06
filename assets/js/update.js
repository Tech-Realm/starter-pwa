// Service worker registration and the "Update available" flow. No silent reloads:
//   1. a new sw.js installs in the background and waits (it does not call skipWaiting by itself);
//   2. we show a banner; the person presses Reload;
//   3. we tell the waiting worker SKIP_WAITING, it takes over, `controllerchange` fires, and we reload once.

let reloadRequested = false;
let registrationRef = null;
const subs = new Set();
export const onUpdateReady = (fn) => { subs.add(fn); if (registrationRef?.waiting && navigator.serviceWorker.controller) fn(); };

export async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
    registrationRef = reg;
    const announce = () => { if (reg.waiting && navigator.serviceWorker.controller) subs.forEach((fn) => fn()); };
    announce();
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w && w.addEventListener('statechange', () => { if (w.state === 'installed') announce(); });
    });
    // Look for a new version when the person comes back to the app, and once an hour while it stays open.
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    setInterval(() => reg.update().catch(() => {}), 3600_000);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloadRequested) location.reload();
    });
    return reg;
  } catch (e) {
    console.warn('Service worker registration failed', e);
    return null;
  }
}

export function applyUpdate() {
  const w = registrationRef && registrationRef.waiting;
  if (!w) return;
  reloadRequested = true;
  w.postMessage({ type: 'SKIP_WAITING' });
}

export async function swVersion() {
  try {
    const reg = await navigator.serviceWorker.ready;
    return await new Promise((resolve) => {
      const ch = new MessageChannel();
      ch.port1.onmessage = (e) => resolve(e.data && e.data.version);
      (reg.active || navigator.serviceWorker.controller)?.postMessage({ type: 'GET_VERSION' }, [ch.port2]);
      setTimeout(() => resolve(null), 800);
    });
  } catch { return null; }
}
