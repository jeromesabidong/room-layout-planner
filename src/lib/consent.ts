export interface Consent { v: 1; storage: boolean; analytics: boolean }

const KEY = 'room-layout-planner:consent';

export function readConsent(): Consent | null {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (r && r.v === 1) return { v: 1, storage: !!r.storage, analytics: !!r.analytics };
  } catch { /* ignore */ }
  return null;
}

export function writeConsent(c: Consent) {
  try { localStorage.setItem(KEY, JSON.stringify(c)); } catch { /* ignore */ }
}
