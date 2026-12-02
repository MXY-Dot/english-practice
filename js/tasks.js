// Renders one exercise item in three modes:
//  'do'     – student answers (editable)
//  'review' – teacher checks: sees answer, key, can override points and comment
//  'result' – student sees the checked work (read-only)
import { h, rich, seededShuffle } from './ui.js';
import { icon } from './icons.js';
import { speak, stopSpeaking, waveformPeaks, clipFor, pauseSpeaking, resumeSpeaking, seekSpeaking, ttsSupported, startRecording, recordingSupported, playWord, isSingleWord, lookupWord } from './audio.js';
import { gradeItem, keyText, MANUAL_TYPES, gapCount } from './grading.js';
import { SECTIONS } from './content.js';
import { SOUNDS, SOUND_RE } from './sounds.js';
import { teacherWord, roleWord } from './words.js';

const LETTERS = 'abcdefghij';

// Types whose controls are buttons: re-render the card on change so the
// selection shows at once. Text inputs are not re-rendered (they would lose focus).
const CLICK_TYPES = new Set(['choice', 'stress', 'tf', 'reading', 'order']);

export function renderItem(entry, ctx) {
  const { id, num, item, kind } = entry;
  const editable = ctx.mode === 'do';
  const ans = ctx.answers[id];
  const rev = ctx.review?.[id];
  let card;
  const set = (v) => {
    ctx.onAnswer(id, v);
    if (CLICK_TYPES.has(item.type)) {
      try { navigator.vibrate?.(8); } catch {} // tiny haptic tick on phones
      const fresh = renderItem(entry, ctx);
      card.replaceWith(fresh);
      card = fresh;
    }
  };

  const meta = SECTIONS[kind] || SECTIONS.grammar;
  card = h('article', { class: 'item', id: 'item-' + id, 'data-type': item.type, style: { '--sc': meta.color } });
  card.append(
    h('div', { class: 'item-head' },
      h('span', { class: 'num' }, num),
      h('div', { class: 'item-main' },
        h('span', { class: 'tag' }, meta.label),
        h('div', { class: 'q' }, questionText(item, ans)))),
  );
  // Right/wrong marks, the audio transcript and the IPA give the answers away, so the
  // student sees them only after the teacher has graded the work (not while it waits).
  const reveal = ctx.mode === 'review' || (ctx.mode === 'result' && ctx.status === 'graded');
  if (item.say) card.append(audioBar(item.say, reveal));

  const body = RENDER[item.type]?.(item, ans, set, editable, id, reveal);
  card.append(h('div', { class: 'item-body' }, body ?? h('p', { class: 'muted' }, 'Неизвестный тип задания: ' + item.type)));

  // The student sees results only after the teacher has graded the work;
  // while it waits for checking, nothing is marked (no auto "wrong").
  if (reveal) card.append(feedback(entry, ans, rev, ctx));
  else if (hasNote(rev)) card.append(teacherNote(rev));
  return card;
}

// "Next" / Enter on the keyboard moves to the next typing field on the page.
const TEXT_FIELDS = '.lesson-body .gap-inp:not([disabled]), .lesson-body .fix .inp:not([disabled])';
function nextOnEnter(e) {
  if (e.key !== 'Enter' || e.isComposing) return;
  e.preventDefault();
  const all = [...document.querySelectorAll(TEXT_FIELDS)];
  const next = all[all.indexOf(e.target) + 1];
  if (next) { next.focus(); next.scrollIntoView({ block: 'center', behavior: 'smooth' }); } else e.target.blur();
}

// ---------- text helpers ----------

// Question text; for a choice item the chosen option is written into its ___ gap.
function questionText(item, ans) {
  if (item.type !== 'choice' || !String(item.q).includes('___')) return richSounds(item.q);
  const frag = document.createDocumentFragment();
  String(item.q).split('___').forEach((part, i, arr) => {
    frag.append(richSounds(part));
    if (i < arr.length - 1) {
      frag.append(ans != null
        ? h('span', { class: 'filled' }, item.options[ans])
        : h('span', { class: 'blank' }, '      '));
    }
  });
  return frag;
}

// rich() plus clickable phonetic symbols: "/ʌ/" becomes a 🔊 chip with example words.
export function richSounds(text) {
  const frag = document.createDocumentFragment();
  let last = 0;
  const s = String(text ?? '');
  for (const m of s.matchAll(SOUND_RE)) {
    const examples = SOUNDS[m[1]];
    if (!examples) continue;
    frag.append(rich(s.slice(last, m.index)));
    frag.append(soundChip(m[1], examples));
    last = m.index + m[0].length;
  }
  frag.append(rich(s.slice(last)));
  return frag;
}

function soundChip(sym, examples) {
  let n = 0;
  return h('button', {
    type: 'button', class: 'sound-chip', title: 'Послушать звук: ' + examples.join(', '),
    onclick: (e) => { e.stopPropagation(); playWord(examples[n++ % examples.length]); },
  }, h('span', { class: 'ico' }, icon('volume-2')), `/${sym}/`, h('small', null, 'as in ', examples[0]));
}

// ---------- shared pieces ----------

// Player for listening tasks and model sentences: Listen ↔ Pause / Continue, Slowly,
// Start again and a progress bar (tap to jump). A student can pause a long sentence,
// think about what to say, and go on from the same place.
function audioBar(say, showTranscript, { compact = false } = {}) {
  const bar = h('div', { class: 'audio-bar' + (compact ? ' compact' : '') });
  if (!ttsSupported) {
    bar.append(h('span', { class: 'muted' }, 'Браузер не поддерживает озвучку. Откройте сайт в Chrome или Edge.'));
    return bar;
  }
  let state = 'idle';
  let slowNow = false;
  // Waveform like a voice message: bars of the clip's loudness (text-based bars when
  // speech synthesis speaks it), the played part coloured; bars jump while playing.
  const base = h('div', { class: 'ap-wave' });
  const done = h('div', { class: 'ap-wave ap-wave-done' });
  const track = h('div', { class: 'ab-track', title: 'Перейти к месту', onclick: (e) => {
    if (state === 'idle') return;
    const r = track.getBoundingClientRect();
    seekSpeaking((e.clientX - r.left) / r.width);
  } }, base, done);
  const barsOf = (peaks) => peaks.map((v, i) => h('i', { style: { height: Math.max(14, Math.round(v * 100)) + '%', '--d': (i % 7) * 0.09 + 's' } }));
  const drawWave = (peaks) => { base.replaceChildren(...barsOf(peaks)); done.replaceChildren(...barsOf(peaks)); };
  drawWave(placeholderPeaks(typeof say === 'string' ? say : JSON.stringify(say), AB_BARS));
  track.loadWave = () => clipFor(say).then((url) => url && waveformPeaks(url, AB_BARS))
    .then((p) => p && drawWave(p.map((v) => 0.16 + Math.sqrt(v) * 0.84))).catch(() => {});
  if (waveObserver) waveObserver.observe(track); else track.loadWave();
  const mainIco = h('span', { class: 'ab-ico' });
  const mainTxt = h('span');
  const main = h('button', { type: 'button', class: 'btn-audio main', onclick: () => {
    if (state === 'playing' || state === 'loading') pauseSpeaking();
    else if (state === 'paused') resumeSpeaking();
    else start(false);
  } }, mainIco, mainTxt);
  const slow = h('button', { type: 'button', class: 'btn-audio slow', title: 'Медленно', onclick: () => start(true) }, icon('snail'), h('span', { class: 'ab-lbl' }, 'Медленно'));
  const again = h('button', { type: 'button', class: 'btn-audio again', title: 'Сначала', 'aria-label': 'Сначала', onclick: () => start(slowNow) }, icon('rotate-ccw'));

  function draw(p = 0) {
    bar.dataset.state = state;
    const labels = { idle: ['play', 'Слушать'], loading: ['pause', 'Пауза'], playing: ['pause', 'Пауза'], paused: ['play', 'Дальше'] };
    const [ico, txt] = labels[state];
    mainIco.replaceChildren(icon(ico));
    mainTxt.textContent = txt;
    main.classList.toggle('playing', state === 'playing' || state === 'loading');
    main.classList.toggle('paused', state === 'paused');
    slow.classList.toggle('active', state !== 'idle' && slowNow);
    again.disabled = state === 'idle';
    done.style.clipPath = `inset(0 ${state === 'idle' ? 100 : 100 - Math.round(p * 1000) / 10}% 0 0)`;
  }
  function start(isSlow) {
    slowNow = isSlow;
    const opts = { slow: isSlow, onState: (st, p) => { state = st; draw(p); } };
    if (typeof say === 'string' && isSingleWord(say)) playWord(say, opts);
    else speak(say, opts);
  }
  draw();
  bar.append(main, slow, again, track);
  if (showTranscript) {
    const lines = typeof say === 'string' ? [[null, say]] : say;
    bar.append(h('details', { class: 'transcript' }, h('summary', null, 'Текст аудио'),
      lines.map(([s, t]) => h('p', null, s ? h('b', null, s + ': ') : null, t))));
  }
  return bar;
}

// Single words use real recordings (dictionary API); phrases use TTS.
function sayBtn(text) {
  if (!ttsSupported && !isSingleWord(text)) return null;
  return h('button', { type: 'button', class: 'say', title: 'Послушать', 'aria-label': 'Послушать', onclick: (e) => {
    e.stopPropagation();
    isSingleWord(text) ? playWord(text) : speak(text);
  } }, icon('volume-2'));
}

const hasNote = (rev) => !!(rev && (rev.comment || rev.correction || rev.voice));

export function teacherNote(rev, title = 'Комментарий ' + teacherWord('gen')) {
  return h('div', { class: 'teacher-note' },
    h('div', { class: 'tn-title' }, title),
    rev.correction ? h('div', null, h('b', null, 'Исправление: '), rev.correction) : null,
    rev.comment ? h('div', null, rev.comment) : null,
    rev.voice ? h('div', { class: 'tn-voice' }, audioPill(rev.voice)) : null,
  );
}

// Record / re-record / delete a short voice note. `value` is a data URL or empty.
const fmtTime = (s) => {
  if (!isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
};

// Voice-message player like in Telegram: ▶/❚❚, a waveform of the recording
// (played part coloured, tap to jump), time. The waveform is decoded only when the
// player scrolls into view (lazy), and cached.
const WAVE_BARS = 40;
const AB_BARS = 56; // bars in the listening player
let playingPill = null;
const waveObserver = typeof IntersectionObserver !== 'undefined'
  ? new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { waveObserver.unobserve(e.target); e.target.loadWave?.(); }
  }), { rootMargin: '200px' })
  : null;

// Bars from the source text, shown until the real waveform is ready (and for
// speech synthesis, which has no audio to measure): same text → same bars.
function placeholderPeaks(src, count = WAVE_BARS) {
  let x = 2166136261;
  for (let i = 0; i < src.length; i += Math.max(1, src.length >> 9)) x = Math.imul(x ^ src.charCodeAt(i), 16777619) >>> 0;
  const out = [];
  for (let i = 0; i < count; i++) {
    x = Math.imul(x ^ (x >>> 15), 2246822507) >>> 0;
    // A soft "speech" envelope: louder in the middle of words, quieter between them.
    const wave = 0.55 + 0.45 * Math.sin(i * 0.9 + (x & 7));
    out.push(0.2 + ((x >>> 8) % 100) / 100 * 0.55 * wave);
  }
  return out;
}

export function audioPill(src) {
  const audio = new Audio();
  audio.preload = 'metadata';
  audio.src = src;
  const ico = h('span', { class: 'ap-icon' }, icon('play'));
  const play = h('button', { type: 'button', class: 'ap-play', title: 'Слушать', 'aria-label': 'Слушать' }, ico);
  const bars = (cls) => h('div', { class: cls });
  const base = bars('ap-wave');
  const done = bars('ap-wave ap-wave-done');
  const track = h('div', { class: 'ap-track', role: 'slider', 'aria-label': 'Позиция' }, base, done);
  const time = h('span', { class: 'ap-time' }, '0:00');
  const pill = h('div', { class: 'apill' }, play, track, time);

  function drawPeaks(peaks) {
    const make = () => peaks.map((p) => h('i', { style: { height: Math.max(12, Math.round(p * 100)) + '%' } }));
    base.replaceChildren(...make());
    done.replaceChildren(...make());
  }
  drawPeaks(placeholderPeaks(src));
  track.loadWave = () => waveformPeaks(src, WAVE_BARS).then((p) => p && drawPeaks(p.map((v) => 0.18 + Math.sqrt(v) * 0.82)));
  if (waveObserver) waveObserver.observe(track); else track.loadWave();

  let dur = 0;
  const update = () => {
    const d = dur || audio.duration;
    const p = d && isFinite(d) ? Math.min(100, (audio.currentTime / d) * 100) : 0;
    done.style.clipPath = `inset(0 ${100 - p}% 0 0)`;
    time.textContent = audio.paused && !audio.currentTime ? fmtTime(d) : fmtTime(audio.currentTime);
  };
  update();
  // Recordings from MediaRecorder often report duration = Infinity until scanned; force a scan.
  audio.addEventListener('loadedmetadata', () => {
    if (audio.duration === Infinity) {
      audio.currentTime = 1e7;
      audio.addEventListener('timeupdate', function fix() {
        audio.removeEventListener('timeupdate', fix);
        dur = audio.duration;
        audio.currentTime = 0;
        update();
      });
    } else { dur = audio.duration; update(); }
  });
  // Smooth progress while playing (timeupdate fires only ~4 times a second).
  let raf = 0;
  const tick = () => { update(); raf = requestAnimationFrame(tick); };
  audio.addEventListener('timeupdate', update);
  audio.addEventListener('play', () => { ico.replaceChildren(icon('pause')); pill.classList.add('playing'); cancelAnimationFrame(raf); tick(); });
  audio.addEventListener('pause', () => { ico.replaceChildren(icon('play')); pill.classList.remove('playing'); cancelAnimationFrame(raf); update(); });
  audio.addEventListener('ended', () => { audio.currentTime = 0; update(); });
  play.onclick = () => {
    if (audio.paused) {
      if (playingPill && playingPill !== audio) playingPill.pause();
      playingPill = audio;
      audio.play().catch(() => {});
    } else audio.pause();
  };
  track.onclick = (e) => {
    const d = dur || audio.duration;
    if (!d || !isFinite(d)) return;
    const r = track.getBoundingClientRect();
    audio.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * d;
    update();
  };
  return pill;
}

// Live equalizer while recording: bars move in from the right, height = loudness.
function liveWave(rec) {
  const n = 36;
  const levels = new Array(n).fill(0);
  const bars = Array.from({ length: n }, () => h('i'));
  const el = h('div', { class: 'vn-live', 'aria-hidden': 'true' }, bars);
  let last = 0;
  let raf = 0;
  let peak = 0;
  const frame = (t) => {
    if (!el.isConnected && last) return;
    // Measure every frame and keep the loudest moment for the next bar, so short sounds show too.
    peak = Math.max(peak, rec.level());
    if (t - last > 70) {
      last = t;
      if (!rec.paused) {
        levels.shift();
        levels.push(peak);
      }
      peak = 0;
      bars.forEach((b, i) => { b.style.height = Math.max(10, Math.round(levels[i] * 100)) + '%'; });
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  el.stop = () => cancelAnimationFrame(raf);
  return el;
}

// Voice recorder: record (red dot, timer, live equalizer; Pause / Continue, Done, Cancel)
// → player + Re-record / Delete. onChange receives { audio, transcript } or null when deleted.
export function voiceNote(value, onChange, { label = 'Записать голосовое', maxSeconds = 60, big = false } = {}) {
  const wrap = h('div', { class: 'voice-note' + (big ? ' big' : '') });
  let current = value || null; // data URL
  const error = (msg) => h('span', { class: 'vn-error small' }, msg);

  function idle(msg) {
    wrap.replaceChildren();
    if (current) {
      wrap.append(audioPill(current));
      if (recordingSupported) {
        wrap.append(
          h('button', { type: 'button', class: 'vn-btn', title: 'Перезаписать', onclick: start }, icon('rotate-ccw'), h('span', null, 'Перезаписать')),
          h('button', { type: 'button', class: 'vn-btn icon danger', title: 'Удалить запись', 'aria-label': 'Удалить запись',
            onclick: () => { current = null; onChange(null); idle(); } }, '🗑'));
      }
    } else if (recordingSupported) {
      wrap.append(h('button', { type: 'button', class: 'vn-rec', onclick: start }, h('span', { class: 'vn-mic' }, icon('mic')), label));
    } else {
      wrap.append(h('span', { class: 'muted small' }, 'Запись голоса недоступна в этом браузере. Откройте сайт в Chrome.'));
    }
    if (msg) wrap.append(error(msg));
  }

  async function start() {
    let rec;
    try { rec = await startRecording(maxSeconds * 1000); } catch {
      idle('Нет доступа к микрофону. Разрешите его в настройках браузера.');
      return;
    }
    // Do not record the site's own audio over the answer.
    stopSpeaking();
    let cancelled = false;
    const clock = h('span', { class: 'vn-clock' }, '0:00');
    const status = h('span', { class: 'vn-status' }, 'Запись');
    const wave = liveWave(rec);
    const box = h('div', { class: 'vn-recording' }, h('span', { class: 'vn-dot' }), status, wave, clock, h('small', null, ' / ' + fmtTime(maxSeconds)));
    const timer = setInterval(() => { clock.textContent = fmtTime(rec.elapsed() / 1000); }, 200);
    const pauseIco = h('span', { class: 'vn-pico' }, icon('pause'));
    const pauseTxt = h('span', null, 'Пауза');
    const pauseBtn = h('button', { type: 'button', class: 'vn-btn vn-pause', onclick: () => {
      if (rec.paused) rec.resume(); else rec.pause();
      const p = rec.paused;
      box.classList.toggle('paused', p);
      status.textContent = p ? 'Пауза' : 'Запись';
      pauseIco.replaceChildren(icon(p ? 'mic' : 'pause'));
      pauseTxt.textContent = p ? 'Продолжить' : 'Пауза';
    } }, pauseIco, pauseTxt);
    const canPause = typeof MediaRecorder !== 'undefined' && 'pause' in MediaRecorder.prototype;
    wrap.replaceChildren(box,
      canPause ? pauseBtn : null,
      h('button', { type: 'button', class: 'vn-btn primary', onclick: () => rec.stop() }, icon('square'), h('span', null, 'Готово')),
      h('button', { type: 'button', class: 'vn-btn', onclick: () => { cancelled = true; rec.stop(); } }, icon('x'), h('span', null, 'Отмена')));
    const res = await rec.done;
    clearInterval(timer);
    wave.stop();
    if (cancelled) { idle(); return; }
    current = res.audio;
    onChange(res);
    idle();
  }

  idle();
  return wrap;
}

function feedback(entry, ans, rev, ctx) {
  const { id, item } = entry;
  const auto = gradeItem(item, ans).points;
  const manual = MANUAL_TYPES.has(item.type);
  const final = rev && typeof rev.points === 'number' ? rev.points : auto;
  const box = h('div', { class: 'feedback' });

  const status = final == null ? 'pending' : final >= 1 ? 'ok' : final <= 0 ? 'bad' : 'part';
  const label = { pending: 'Ждёт проверки ' + teacherWord('gen'), ok: 'Верно', bad: 'Неверно', part: 'Частично верно' }[status];
  box.classList.add(status);
  box.append(h('div', { class: 'fb-row' },
    h('span', { class: 'badge ' + status }, label),
    final != null ? h('span', { class: 'pts' }, `${fmtPts(final)} / 1`) : null,
    !manual && rev && typeof rev.points === 'number' && rev.points !== auto
      ? h('span', { class: 'muted small' }, `(авто: ${fmtPts(auto)})`) : null,
  ));

  const key = keyText(item);
  // The teacher grades without the key (they know the answers); the student sees it once graded;
  // the "all tasks with answers" preview passes showKey.
  const showKey = ctx.showKey || (ctx.mode === 'result' && ctx.status === 'graded');
  if (key && showKey && item.type !== 'write') {
    box.append(h('div', { class: 'key' }, h('b', null, item.type === 'speak' ? 'Образец: ' : 'Правильный ответ: '), key));
  }

  if (ctx.mode === 'review') box.append(reviewControls(id, rev, auto, ctx));
  else if (hasNote(rev)) box.append(teacherNote(rev));
  return box;
}

function reviewControls(id, rev = {}, auto, ctx) {
  const wrap = h('div', { class: 'review-ctl' });
  const current = typeof rev.points === 'number' ? rev.points : null;
  const choices = [[1, '✓ Верно'], [0.5, '½ Частично'], [0, '✗ Неверно']];
  const btns = h('div', { class: 'seg' });
  choices.forEach(([p, t]) => {
    btns.append(h('button', {
      type: 'button', class: 'seg-btn' + (current === p ? ' active' : ''),
      onclick: () => ctx.onReview(id, { points: current === p ? undefined : p }),
    }, t));
  });
  if (current != null && auto != null) {
    btns.append(h('button', { type: 'button', class: 'link', onclick: () => ctx.onReview(id, { points: undefined }) }, 'вернуть авто-оценку'));
  }
  wrap.append(btns);

  // Notes are optional: closed by default, opened by a tap (or open when they already have content).
  const correction = h('input', {
    class: 'inp', placeholder: 'Исправление (правильный вариант)…', value: rev.correction || '',
    oninput: (e) => ctx.onReview(id, { correction: e.target.value }, true),
  });
  const comment = h('textarea', {
    class: 'inp', rows: 2, placeholder: `Комментарий для ${roleWord('student', ctx.studentGender, 'gen')}…`, value: rev.comment || '',
    oninput: (e) => ctx.onReview(id, { comment: e.target.value }, true),
  });
  const voice = voiceNote(rev.voice, (res) => ctx.onReview(id, { voice: res?.audio || undefined }, true));
  const slots = [
    ['correction', '✏️ Исправление', correction],
    ['comment', '💬 Комментарий', comment],
    ['voice', '🎙 Голосовое', voice],
  ];
  const toggles = h('div', { class: 'note-toggles' });
  const panels = h('div', { class: 'note-panels' });
  for (const [key, label, el] of slots) {
    const open = !!rev[key];
    el.hidden = !open;
    toggles.append(h('button', {
      type: 'button', class: 'note-toggle' + (open ? ' on' : ''),
      onclick: (e) => {
        el.hidden = !el.hidden;
        e.currentTarget.classList.toggle('on', !el.hidden);
        if (!el.hidden && el.focus && key !== 'voice') el.focus();
      },
    }, label));
    panels.append(el);
  }
  wrap.append(toggles, panels);
  return wrap;
}

// A gap keeps its normal width and grows when the typed text does not fit (CSS max-width: 100%).
function fitGap(el, baseCh) {
  el.style.width = baseCh + 'ch';
  // scrollWidth leaves out the right padding in some browsers, so check again after growing.
  for (let i = 0; i < 3 && el.scrollWidth > el.clientWidth; i++) {
    el.style.width = el.offsetWidth + (el.scrollWidth - el.clientWidth) + 12 + 'px';
  }
}

const fmtPts = (p) => (Math.round(p * 100) / 100).toString().replace('.', ',');

function passage(title, text, extra) {
  return h('div', { class: 'passage' },
    title ? h('h4', null, title) : null,
    String(text).split('\n').map((p) => h('p', null, rich(p))),
    extra);
}

// ---------- renderers per type ----------

// Click-based cards re-render on every change. "justPicked" marks the one control
// the user has just chosen, so only it plays the pick animation (css: .just, .tick.draw).
let justPicked = '';
const pick = (key, fn) => () => {
  justPicked = key;
  fn();
  setTimeout(() => { if (justPicked === key) justPicked = ''; }, 800);
};
const isJust = (key) => justPicked === key;
const SVG = 'http://www.w3.org/2000/svg';
// A check mark that draws itself when `draw` is true.
function tick(draw) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'tick' + (draw ? ' draw' : ''));
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('d', 'M5 12.5l4.5 4.5L19 7.5');
  svg.append(p);
  return svg;
}

const RENDER = {
  choice(item, ans, set, editable, id, reveal) {
    const correct = reveal ? item.answer : null;
    return h('div', { class: 'options' + (item.options.some((o) => o.length > 28) ? ' stacked' : '') },
      item.options.map((opt, i) => {
        const cls = ['opt'];
        const key = id + ':' + i;
        if (ans === i) cls.push('selected');
        if (ans === i && isJust(key)) cls.push('just');
        if (correct != null && ans === i) cls.push(i === correct ? 'right' : 'wrong');
        return h('div', { class: 'opt-wrap' },
          h('button', { type: 'button', class: cls.join(' '), disabled: !editable, onclick: pick(key, () => set(i)) },
            h('span', { class: 'letter' }, ans === i ? tick(isJust(key)) : LETTERS[i]), opt),
          item.sayOptions ? sayBtn(opt) : null);
      }));
  },

  gap(item, ans = [], set, editable, id) {
    const vals = Array.from({ length: gapCount(item.text) }, (_, i) => ans[i] ?? '');
    const box = h('div', { class: 'gap-wrap' });
    if (item.bank) box.append(h('div', { class: 'bank' }, seededShuffle(item.bank, id).map((w) => h('span', { class: 'chip' }, w))));
    let gi = 0;
    const lines = String(item.text).split('\n').map((line) => {
      const p = h('p', { class: 'gap-text' });
      line.split('___').forEach((part, i, arr) => {
        p.append(rich(part));
        if (i < arr.length - 1) {
          const k = gi++;
          const width = Math.max(5, ...[].concat(item.answer[k]).map((a) => String(a).length)) + 2;
          const inp = h('input', {
            class: 'gap-inp', value: vals[k], disabled: !editable, autocomplete: 'off', spellcheck: false,
            autocapitalize: 'off', placeholder: '…', style: { width: width + 'ch' }, enterKeyHint: 'next', onkeydown: nextOnEnter,
            oninput: (e) => { vals[k] = e.target.value; fitGap(e.target, width); set(vals.slice()); },
          });
          // Fit after the card is on the page (scrollWidth is 0 before that).
          if (vals[k]) requestAnimationFrame(() => fitGap(inp, width));
          p.append(inp);
        }
      });
      return p;
    });
    if (item.title || lines.length > 1) box.append(h('div', { class: 'passage' }, item.title ? h('h4', null, item.title) : null, lines));
    else box.append(...lines);
    return box;
  },

  fix(item, ans, set, editable) {
    return h('div', { class: 'fix' },
      h('p', { class: 'given-sentence' }, item.text),
      h('input', { class: 'inp', value: ans ?? '', disabled: !editable, placeholder: 'Напишите ответ здесь…', spellcheck: false, autocapitalize: 'off', enterKeyHint: 'next', onkeydown: nextOnEnter,
        oninput: (e) => set(e.target.value) }));
  },

  order(item, ans = [], set, editable, id) {
    const chosen = ans.slice();
    const pool = seededShuffle(item.words.map((w, i) => i), id);
    return h('div', { class: 'order' },
      h('div', { class: 'order-line' }, chosen.length
        ? chosen.map((wi, pos) => h('button', {
          type: 'button', class: 'chip on' + (isJust(id + ':w' + wi) ? ' just' : ''), disabled: !editable,
          onclick: () => { chosen.splice(pos, 1); set(chosen.slice()); },
        }, item.words[wi]))
        : h('span', { class: 'muted small' }, editable ? 'Нажимайте на слова по порядку' : '—')),
      h('div', { class: 'order-bank' }, pool.filter((wi) => !chosen.includes(wi)).map((wi) => h('button', {
        type: 'button', class: 'chip', disabled: !editable,
        onclick: pick(id + ':w' + wi, () => { chosen.push(wi); set(chosen.slice()); }),
      }, item.words[wi]))));
  },

  match(item, ans = [], set, editable, id, reveal) {
    const vals = item.pairs.map((_, i) => ans[i] ?? null);
    const rights = seededShuffle(item.pairs.map((_, i) => i), id);
    return h('div', { class: 'match' }, item.pairs.map(([left], i) => {
      const sel = h('select', {
        class: 'inp' + (vals[i] != null ? ' chosen' : ''), disabled: !editable,
        onchange: (e) => {
          vals[i] = e.target.value === '' ? null : Number(e.target.value);
          e.target.classList.toggle('chosen', vals[i] != null);
          e.target.classList.remove('just');
          void e.target.offsetWidth; // restart the animation
          e.target.classList.add('just');
          set(vals.slice());
        },
      },
      h('option', { value: '' }, '— choose —'),
      rights.map((ri) => h('option', { value: String(ri), selected: vals[i] === ri }, item.pairs[ri][1])));
      const mark = reveal && vals[i] != null ? (vals[i] === i ? 'right' : 'wrong') : '';
      return h('div', { class: 'match-row ' + mark },
        h('span', { class: 'letter' }, i + 1), h('span', { class: 'match-left' }, left), sel);
    }));
  },

  tf(item, ans = [], set, editable, id, reveal) {
    const vals = item.statements.map((_, i) => ans[i] ?? null);
    const box = h('div', { class: 'tf' });
    if (item.text) box.append(passage(item.title, item.text));
    item.statements.forEach(([s, truth], i) => {
      const mk = (v, t) => {
        const cls = ['seg-btn'];
        const key = id + ':' + i + ':' + v;
        if (vals[i] === v) cls.push('active');
        if (vals[i] === v && isJust(key)) cls.push('just');
        if (reveal && vals[i] === v) cls.push(v === truth ? 'right' : 'wrong');
        return h('button', { type: 'button', class: cls.join(' '), disabled: !editable,
          onclick: pick(key, () => { vals[i] = v; set(vals.slice()); }) }, t);
      };
      box.append(h('div', { class: 'tf-row' }, h('span', { class: 'letter' }, i + 1), h('span', { class: 'tf-s' }, s),
        h('div', { class: 'seg' }, mk(true, 'True'), mk(false, 'False'))));
    });
    return box;
  },

  stress(item, ans, set, editable, id, reveal) {
    const word = item.word.join('');
    const ipa = h('span', { class: 'ipa' });
    // The IPA shows the stress mark, so only reveal it once the work is graded.
    if (reveal) lookupWord(word).then((info) => info?.ipa && (ipa.textContent = info.ipa));
    return h('div', { class: 'stress' },
      h('div', { class: 'syllables' }, item.word.map((syl, i) => {
        const cls = ['syl'];
        const key = id + ':' + i;
        if (ans === i) cls.push('selected');
        if (ans === i && isJust(key)) cls.push('just');
        if (reveal && ans === i) cls.push(i === item.answer ? 'right' : 'wrong');
        return h('button', { type: 'button', class: cls.join(' '), disabled: !editable, onclick: pick(key, () => set(i)) },
          ans === i ? h('span', { class: 'dot' }, '●') : null, syl);
      })),
      sayBtn(word), ipa);
  },

  reading(item, ans = [], set, editable, id, reveal) {
    const vals = item.questions.map((_, i) => ans[i] ?? null);
    return h('div', { class: 'reading' },
      passage(item.title, item.text),
      item.questions.map((q, qi) => h('div', { class: 'rq' },
        h('div', { class: 'rq-q' }, h('span', { class: 'letter' }, qi + 1), rich(q.q)),
        h('div', { class: 'options' }, q.options.map((o, oi) => {
          const cls = ['opt'];
          const key = id + ':' + qi + ':' + oi;
          if (vals[qi] === oi) cls.push('selected');
          if (vals[qi] === oi && isJust(key)) cls.push('just');
          if (reveal && vals[qi] === oi) cls.push(oi === q.answer ? 'right' : 'wrong');
          return h('button', { type: 'button', class: cls.join(' '), disabled: !editable,
            onclick: pick(key, () => { vals[qi] = oi; set(vals.slice()); }) }, h('span', { class: 'letter' }, vals[qi] === oi ? tick(isJust(key)) : LETTERS[oi]), o);
        })))));
  },

  write(item, ans, set, editable) {
    const count = h('span', { class: 'muted small' });
    const upd = (v) => {
      const n = String(v || '').trim().split(/\s+/).filter(Boolean).length;
      count.textContent = `Слов: ${n}` + (item.minWords ? ` (нужно минимум ${item.minWords})` : '');
    };
    upd(ans);
    return h('div', { class: 'write' },
      item.hint ? h('p', { class: 'hint' }, rich(item.hint)) : null,
      h('textarea', { class: 'inp', rows: 6, value: ans ?? '', disabled: !editable, spellcheck: false, placeholder: 'Пишите здесь…',
        oninput: (e) => { upd(e.target.value); set(e.target.value); } }),
      count);
  },

  speak(item, ans, set, editable) {
    const wrap = h('div', { class: 'speak' });
    // The model gets the full player: a long sentence can be paused while the student thinks.
    if (item.model) wrap.append(h('p', { class: 'model' }, h('span', null, rich(item.model))), audioBar(item.model, false, { compact: true }));
    const transcript = h('p', { class: 'small muted transcript-line' });
    const showTranscript = (a) => { transcript.textContent = a?.transcript ? `Распознано: «${a.transcript}»` : ''; };
    if (editable) {
      wrap.append(voiceNote(ans?.audio, (res) => { set(res); showTranscript(res); },
        { label: 'Записать ответ', maxSeconds: item.maxSeconds || 30, big: true }));
    } else if (ans?.audio) {
      wrap.append(audioPill(ans.audio));
    } else {
      wrap.append(h('span', { class: 'muted' }, 'Запись не сделана.'));
    }
    showTranscript(ans);
    wrap.append(transcript);
    return wrap;
  },
};

// Typing in a short answer field: a soft pulse on each change (css .typing-pulse;
// switched off with «Анимация заданий» in Настройки).
if (typeof document !== 'undefined') {
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (!t.matches?.('.item .gap-inp, .item input.inp')) return;
    t.classList.remove('typing-pulse');
    void t.offsetWidth; // restart the animation
    t.classList.add('typing-pulse');
  });
}
