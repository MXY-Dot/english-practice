// Spaced repetition for the Vocabulary Bank flashcards (Leitner boxes).
// Progress is per user and per device, stored in localStorage: { [cardId]: { box, due } }.
// "Помню" moves a card up one box and shows it again after INTERVALS[box] days.
// "Не помню" puts it back in box 0: it comes back in the same session and again tomorrow.

export const INTERVALS = [0, 1, 3, 7, 14, 30]; // days, by box
export const LEARNED_BOX = 2; // a card in box 2+ counts as "learned"

const key = (userId) => 'efp_srs_' + (userId || 'guest');

export function todayStr(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function addDays(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return todayStr(d);
}

export function loadSrs(userId) {
  try { return JSON.parse(localStorage.getItem(key(userId))) || {}; } catch { return {}; }
}

function saveSrs(userId, data) {
  try { localStorage.setItem(key(userId), JSON.stringify(data)); } catch {}
}

// Records an answer and returns the card's new state.
export function grade(userId, id, remembered) {
  const data = loadSrs(userId);
  const prev = data[id] || { box: 0 };
  const box = remembered ? Math.min(prev.box + 1, INTERVALS.length - 1) : 0;
  // A forgotten card is due tomorrow (it is also repeated in the current session).
  const due = addDays(remembered ? INTERVALS[box] : 1);
  data[id] = { box, due };
  saveSrs(userId, data);
  return data[id];
}

export const isDue = (state, today = todayStr()) => !!state && state.due <= today;
export const isLearned = (state) => !!state && state.box >= LEARNED_BOX;

// Cards of a list grouped by state.
export function stats(srs, ids, today = todayStr()) {
  let seen = 0, due = 0, learned = 0;
  for (const id of ids) {
    const s = srs[id];
    if (!s) continue;
    seen++;
    if (isDue(s, today)) due++;
    if (isLearned(s)) learned++;
  }
  return { total: ids.length, seen, due, learned, fresh: ids.length - seen };
}
