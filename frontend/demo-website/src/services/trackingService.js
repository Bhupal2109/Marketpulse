const API_BASE_URL = (import.meta.env?.VITE_TRACKING_API_URL || 'http://localhost:3000').replace(/\/+$/, '');
const VISITOR_STORAGE_KEY = 'marketpulse.visitorId';
const SESSION_STORAGE_KEY = 'marketpulse.sessionId';

const PAGE_EVENTS = Object.freeze({
  '/': 'homepage_visit',
});

let initializationPromise;
let memoryVisitorId;
let memorySessionId;

function createIdentifier() {
  const browserCrypto = globalThis.crypto;
  if (typeof browserCrypto?.randomUUID === 'function') {
    return browserCrypto.randomUUID();
  }

  if (typeof browserCrypto?.getRandomValues === 'function') {
    const bytes = browserCrypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  }

  return `mp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function readStorage(storageName, key) {
  try {
    return window[storageName].getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(storageName, key, value) {
  try {
    window[storageName].setItem(key, value);
  } catch {
    // Keep the ID in memory for this page if browser storage is unavailable.
  }
}

export function getOrCreateTrackingIdentity() {
  const storedVisitorId = readStorage('localStorage', VISITOR_STORAGE_KEY);
  const visitorId = storedVisitorId || memoryVisitorId || createIdentifier();
  if (!storedVisitorId) {
    memoryVisitorId = visitorId;
    writeStorage('localStorage', VISITOR_STORAGE_KEY, visitorId);
  }

  const storedSessionId = readStorage('sessionStorage', SESSION_STORAGE_KEY);
  const sessionId = storedSessionId || memorySessionId || createIdentifier();
  if (!storedSessionId) {
    memorySessionId = sessionId;
    writeStorage('sessionStorage', SESSION_STORAGE_KEY, sessionId);
  }

  return {
    visitorId,
    sessionId,
    isReturningVisitor: Boolean(storedVisitorId),
  };
}

async function sendTrackingEvent(eventType, visitedPage, identity) {
  try {
    await fetch(`${API_BASE_URL}/api/tracking`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      body: JSON.stringify({
        visitorId: identity.visitorId,
        eventType,
        visitedPage,
        sessionId: identity.sessionId,
        metadata: { source: 'demo-website' },
      }),
    });
  } catch {
    // Tracking is best-effort and must not interrupt normal website use.
  }
}

export function initializeWebsiteTracking(pathname = window.location.pathname) {
  if (initializationPromise) return initializationPromise;

  initializationPromise = Promise.resolve().then(() => {
    const identity = getOrCreateTrackingIdentity();
    const pageEvent = PAGE_EVENTS[pathname];
    if (!pageEvent) return;

    void sendTrackingEvent(pageEvent, pathname, identity);
    if (identity.isReturningVisitor) {
      void sendTrackingEvent('repeat_visit', pathname, identity);
    }
  });

  return initializationPromise;
}
