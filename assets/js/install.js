// Install prompt. Chromium fires `beforeinstallprompt`; we keep the event and show our own button.
// iOS Safari never fires it, so we detect iOS and show the Share > Add to Home Screen steps instead.
// When the app already runs standalone (installed), nothing is offered.

let deferred = null;
const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn(installState()));

export const onInstallChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };

export function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches
    || window.matchMedia('(display-mode: window-controls-overlay)').matches
    || window.navigator.standalone === true; // iOS home-screen apps
}

export function isIOSSafari() {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1); // iPadOS reports as a Mac
  const safari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/.test(ua);
  return ios && safari;
}

/** 'installed' | 'prompt' (native prompt ready) | 'ios' (show manual steps) | 'none' */
export function installState() {
  if (isStandalone()) return 'installed';
  if (deferred) return 'prompt';
  if (isIOSSafari()) return 'ios';
  return 'none';
}

export function initInstall() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // stop the browser's own mini-infobar; we show a button instead
    deferred = e;
    notify();
  });
  window.addEventListener('appinstalled', () => { deferred = null; notify(); });
  window.matchMedia('(display-mode: standalone)').addEventListener('change', notify);
}

export async function promptInstall() {
  if (!deferred) return 'unavailable';
  deferred.prompt();
  const { outcome } = await deferred.userChoice;
  deferred = null; // a prompt can only be used once
  notify();
  return outcome;
}
