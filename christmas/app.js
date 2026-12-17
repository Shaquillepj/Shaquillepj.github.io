import { newGame, pick, isDone, decodeHint, save, load, seededRandom, STORAGE_KEY, MAX_PICKS } from './game.js';

const HINTS_B64 = [
  'U29tZXRoaW5nIHRoYXQgd2F2ZXMgYXQgeW91IGV2ZXJ5IHRpbWUgaXQgcmFpbnMg8J+Ri/CfjKfvuI8=',
  'U29tZXRoaW5nIHlvdSdsbCB3ZWFyIHRoYXQgbm8gb25lIGNhbiBzZWUsIGJ1dCBldmVyeW9uZSB3aWxsIG5vdGljZSDwn5Kr',
  'U29tZW9uZSBuZXcgdG8gc2F5IGdvb2QgbW9ybmluZyB3aGVuIEkgY2FuJ3QsIGJ1dCBzaGUnbGwgbmV2ZXIgdGFrZSBteSBzcG90IOKYgO+4j/CfmIw=',
  'SXQnbGwgaG9sZCBhbGwgeW91ciBsaXR0bGUgc2VjcmV0cyAoYW5kIHlvdXIgbGlwIGdsb3NzKSB3aGVuIHlvdSB3ZWFyIHlvdXIgcHJldHR5IGRyZXNzIPCfkos=',
];

const SHUFFLE_SEED = 2026;  // fixed, so a replay in another browser maps boxes to the same gifts
const OPEN_TO_NOTE_MS = 480; // let the lid and sparkles land before the note appears
const BIRTHDAY_HOLD_MS = 1100; // time to see the birthday tags before the summary
const LEAVE_MS = 180;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

const page = document.querySelector('.page');
const boxes = [...document.querySelectorAll('.box')];
const dots = [...document.querySelectorAll('.dot')];
const picksStatus = document.getElementById('picks-status');
const gameEls = [...document.querySelectorAll('[data-game]')];
const summary = document.querySelector('.summary');
const summaryList = summary.querySelector('.summary-list');
const summaryTitle = document.getElementById('summary-title');
const note = document.querySelector('.note');
const noteEyebrow = note.querySelector('.note-eyebrow');
const noteHint = note.querySelector('.note-hint');
const noteButton = note.querySelector('.note-button');

function storage() {
  try {
    const s = window.localStorage;
    s.setItem(`${STORAGE_KEY}-probe`, '1');
    s.removeItem(`${STORAGE_KEY}-probe`);
    return s;
  } catch {
    // Private mode / storage blocked: play without persistence.
    const m = new Map();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  }
}

const store = storage();

if (new URLSearchParams(location.search).has('reset')) {
  store.removeItem(STORAGE_KEY);
  history.replaceState(null, '', location.pathname);
}

let state = load(store) ?? newGame(seededRandom(SHUFFLE_SEED));
save(store, state);
let busy = false;

const hintFor = (boxIndex) => decodeHint(HINTS_B64[state.order[boxIndex]]);

function buildGifts() {
  for (const box of boxes) {
    box.querySelector('.gift').innerHTML =
      '<span class="body"></span><span class="lid"><span class="bow"></span></span>';
  }
}

function renderPicksLeft() {
  const left = MAX_PICKS - state.picks.length;
  dots.forEach((dot, i) => dot.classList.toggle('is-used', i >= left));
  picksStatus.textContent = `${left} ${left === 1 ? 'pick' : 'picks'} left`;
}

function markOpen(boxIndex) {
  const box = boxes[boxIndex];
  const n = state.picks.indexOf(boxIndex) + 1;
  box.classList.add('is-open');
  box.disabled = true;
  box.setAttribute('aria-label', `Gift box ${boxIndex + 1}, opened: Christmas gift ${n}`);
  if (!box.querySelector('.pick-badge')) {
    const badge = document.createElement('span');
    badge.className = 'pick-badge';
    badge.setAttribute('aria-hidden', 'true');
    badge.textContent = `#${n}`;
    box.append(badge);
  }
}

function markBirthdays() {
  let k = 0;
  boxes.forEach((box, i) => {
    if (state.picks.includes(i)) return;
    box.style.setProperty('--tag-delay', `${k++ * 60}ms`);
    box.classList.add('is-birthday');
    box.disabled = true;
    box.setAttribute('aria-label', `Gift box ${i + 1}: saved for your birthday`);
  });
}

function burstSparkles(box) {
  if (reduceMotion.matches) return;
  const glyphs = ['✨', '💖', '❄️', '✨', '💕', '⭐', '✨', '💗'];
  glyphs.forEach((g, i) => {
    const s = document.createElement('span');
    s.className = 'sparkle';
    s.textContent = g;
    const angle = (-160 + (i / (glyphs.length - 1)) * 140 + (Math.random() * 16 - 8)) * (Math.PI / 180);
    const dist = 48 + Math.random() * 30;
    s.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    s.style.setProperty('--dy', `${Math.sin(angle) * dist}px`);
    s.style.animationDelay = `${Math.random() * 40}ms`;
    s.addEventListener('animationend', () => s.remove(), { once: true });
    box.append(s);
  });
}

function showNote(boxIndex) {
  const n = state.picks.indexOf(boxIndex) + 1;
  noteEyebrow.textContent = `Gift ${n} of ${MAX_PICKS}`;
  noteHint.textContent = hintFor(boxIndex);
  noteButton.textContent = isDone(state) ? 'See my Christmas gifts 🎄' : 'Pick another 💕';
  note.showModal();
}

function showSummary({ animate }) {
  summaryList.replaceChildren(
    ...state.picks.map((i) => {
      const li = document.createElement('li');
      li.textContent = hintFor(i);
      return li;
    }),
  );
  gameEls.forEach((el) => { el.hidden = true; });
  summary.hidden = false;
  page.classList.remove('is-leaving');
  if (animate) page.classList.add('is-entering');
  summaryTitle.focus({ preventScroll: true });
}

function onBoxClick(event) {
  const box = event.currentTarget;
  if (busy) return;
  const i = Number(box.dataset.i);
  const next = pick(state, i);
  if (next === state) return;

  busy = true;
  state = next;
  save(store, state);

  markOpen(i);
  burstSparkles(box);
  renderPicksLeft();

  setTimeout(() => showNote(i), reduceMotion.matches ? 150 : OPEN_TO_NOTE_MS);
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Animate the note out (faster than it came in), then close it.
let closing = false;
function closeNote(event) {
  event.preventDefault();
  if (closing) return;
  closing = true;
  note.classList.add('is-closing');
  const done = () => {
    note.classList.remove('is-closing');
    note.close();
    closing = false;
  };
  note.addEventListener('animationend', done, { once: true });
  setTimeout(() => { if (closing) done(); }, 400); // safety net if animationend never fires
}

note.querySelector('form').addEventListener('submit', closeNote);
note.addEventListener('cancel', closeNote);

async function finale() {
  markBirthdays(); // its own beat, now that nothing covers the boxes
  await wait(reduceMotion.matches ? 600 : BIRTHDAY_HOLD_MS);
  page.classList.add('is-leaving');
  await wait(LEAVE_MS);
  showSummary({ animate: true });
}

note.addEventListener('close', () => {
  if (isDone(state)) {
    finale(); // stays busy: the round is over
  } else {
    busy = false;
  }
});

function makeSnow() {
  if (reduceMotion.matches) return;
  const snow = document.querySelector('.snow');
  const count = window.innerWidth < 600 ? 16 : 26;
  for (let k = 0; k < count; k++) {
    const f = document.createElement('span');
    f.className = 'flake';
    const size = 3 + Math.random() * 5;
    f.style.width = f.style.height = `${size}px`;
    f.style.left = `${Math.random() * 100}%`;
    f.style.opacity = (0.5 + Math.random() * 0.5).toFixed(2);
    f.style.setProperty('--drift', `${Math.random() * 60 - 30}px`);
    f.style.animationDuration = `${9 + Math.random() * 9}s`;
    f.style.animationDelay = `${-Math.random() * 18}s`;
    snow.append(f);
  }
}

function init() {
  buildGifts();

  // Restore without entrance motion.
  document.body.classList.add('no-motion');
  state.picks.forEach(markOpen);
  renderPicksLeft();
  if (isDone(state)) {
    markBirthdays();
    showSummary({ animate: false });
  }
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.remove('no-motion')));

  boxes.forEach((box) => box.addEventListener('click', onBoxClick));
  makeSnow();
}

init();
