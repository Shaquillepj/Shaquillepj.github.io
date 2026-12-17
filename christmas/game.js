// Pure game logic for the gift picker. No DOM access here.

export const STORAGE_KEY = 'natnat-xmas-2026';
export const BOX_COUNT = 4;
export const MAX_PICKS = 2;

// Small deterministic PRNG (mulberry32), so every replay maps boxes to the same gifts.
export function seededRandom(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function newGame(rng = Math.random) {
  const order = [0, 1, 2, 3];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { order, picks: [] };
}

export function isDone(state) {
  return state.picks.length >= MAX_PICKS;
}

export function pick(state, boxIndex) {
  const valid = Number.isInteger(boxIndex) && boxIndex >= 0 && boxIndex < BOX_COUNT;
  if (!valid || isDone(state) || state.picks.includes(boxIndex)) return state;
  return { order: state.order, picks: [...state.picks, boxIndex] };
}

export function encodeHint(str) {
  let bin = '';
  for (const byte of new TextEncoder().encode(str)) bin += String.fromCharCode(byte);
  return btoa(bin);
}

export function decodeHint(b64) {
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function save(storage, state) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or blocked: keep playing without persistence.
  }
}

function isValidState(s) {
  if (!s || !Array.isArray(s.order) || !Array.isArray(s.picks)) return false;
  const sorted = [...s.order].sort();
  if (s.order.length !== BOX_COUNT || sorted.some((v, i) => v !== i)) return false;
  if (s.picks.length > MAX_PICKS || new Set(s.picks).size !== s.picks.length) return false;
  return s.picks.every((p) => Number.isInteger(p) && p >= 0 && p < BOX_COUNT);
}

export function load(storage) {
  try {
    const s = JSON.parse(storage.getItem(STORAGE_KEY));
    return isValidState(s) ? { order: s.order, picks: s.picks } : null;
  } catch {
    return null;
  }
}
