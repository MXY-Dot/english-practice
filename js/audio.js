// Audio for listening tasks and microphone recording for speaking tasks.
// Order of preference:
//  1. pre-generated natural voices in audio/*.mp3 (tools/voices.mjs, listed in audio/manifest.json)
//  2. browser speech synthesis (fallback)
// Single words first try our own clip, then a real recording from a dictionary API.
// Only one thing plays at a time; it can be paused and resumed (see "session" below).
import { audioKey } from './audiokey.js';
import { consentAllows } from './consent.js';

const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;

let clipSet = new Set();
const manifestReady = typeof fetch !== 'undefined' && typeof window !== 'undefined'
  ? fetch('audio/manifest.json').then((r) => (r.ok ? r.json() : { files: [] }))
    .then((m) => { clipSet = new Set(m.files || []); }).catch(() => {})
  : Promise.resolve();

export function clipUrl(say) {
  const key = audioKey(say);
  return clipSet.has(key) ? `audio/${key}.mp3` : null;
}

let voicesCache = [];

function englishVoices() {
  if (!synth) return [];
  if (!voicesCache.length) voicesCache = synth.getVoices();
  const en = voicesCache.filter((v) => /^en[-_]/i.test(v.lang));
  const rank = (v) => (/en[-_]GB/i.test(v.lang) ? 0 : /en[-_]US/i.test(v.lang) ? 1 : 2) - (/(natural|google|online)/i.test(v.name) ? 0.5 : 0);
  return en.sort((a, b) => rank(a) - rank(b));
}
if (synth) synth.addEventListener?.('voiceschanged', () => (voicesCache = synth.getVoices()));

// Audio buttons are shown when either generated files or TTS can play.
export const ttsSupported = !!synth || typeof Audio !== 'undefined';

// ---------- one playback at a time, with pause / resume ----------
// A "session" is the current playback: a clip (<audio>) or speech-synthesis lines.
// onState(state, progress) reports 'loading' | 'playing' | 'paused' | 'idle' and 0…1.
// Speech synthesis is paused by stopping it and remembering the current sentence
// (synth.pause() is unreliable on Android), so "resume" repeats that sentence.
let session = null;

function begin({ onState, onEnd }) {
  stopSpeaking();
  session = { onState, onEnd, paused: false, clip: null, tts: null };
  emit(session, 'loading');
  return session;
}
function progressOf(s) {
  if (s.clip) return s.clip.duration ? s.clip.currentTime / s.clip.duration : 0;
  if (s.tts) return s.tts.idx / s.tts.lines.length;
  return 0;
}
function emit(s, state, p = progressOf(s)) {
  if (session === s) s.onState?.(state, p);
}
function finish(s) {
  if (session !== s) return;
  session = null;
  s.onState?.('idle', 0);
  s.onEnd?.();
}

async function playClip(s, url, slow) {
  const a = new Audio(url);
  a.playbackRate = slow ? 0.75 : 1;
  a.preservesPitch = true;
  s.clip = a;
  a.onended = () => finish(s);
  a.ontimeupdate = () => emit(s, s.paused ? 'paused' : 'playing');
  try {
    await a.play();
    emit(s, 'playing');
    return true;
  } catch {
    if (s.clip === a) s.clip = null;
    return false;
  }
}

// Long text is split into sentences so a pause can resume from the current one.
function ttsLines(say) {
  const lines = typeof say === 'string' ? [[null, say]] : say;
  return lines.flatMap(([spk, t]) => String(t).split(/(?<=[.!?…])\s+(?=\S)/).filter(Boolean).map((x) => [spk, x]));
}

function ttsStart(s, say, slow) {
  if (!synth) return finish(s);
  const lines = ttsLines(say);
  s.tts = { lines, idx: 0, slow, gen: 0, speakers: [...new Set(lines.map(([spk]) => spk))] };
  ttsFrom(s, 0);
}

function ttsFrom(s, from) {
  synth.cancel();
  const t = s.tts;
  const gen = ++t.gen;
  const live = () => session === s && t.gen === gen && !s.paused;
  const voices = englishVoices();
  t.idx = from;
  t.lines.slice(from).forEach(([spk, text], k) => {
    const i = from + k;
    const u = new SpeechSynthesisUtterance(text);
    const idx = t.speakers.indexOf(spk);
    u.lang = 'en-GB';
    if (voices.length) u.voice = voices[idx % voices.length];
    // With a single voice, vary the pitch so speakers sound different.
    if (voices.length < 2 && idx > 0) u.pitch = idx % 2 ? 1.35 : 0.75;
    u.rate = t.slow ? 0.65 : 0.92;
    u.onstart = () => { if (live()) { t.idx = i; emit(s, 'playing'); } };
    if (i === t.lines.length - 1) u.onend = () => { if (live()) finish(s); };
    synth.speak(u);
  });
  emit(s, 'playing');
}

// `say` is a string, or a dialogue: [["Anna", "Hi!"], ["Tom", "Hello."]].
export async function speak(say, { slow = false, onEnd, onState } = {}) {
  const s = begin({ onState, onEnd });
  await manifestReady;
  if (session !== s) return;
  const url = clipUrl(say);
  if (url && await playClip(s, url, slow)) return;
  if (session === s) ttsStart(s, say, slow);
}

export function pauseSpeaking() {
  const s = session;
  if (!s || s.paused) return;
  s.paused = true;
  if (s.clip) s.clip.pause();
  else if (s.tts) { s.tts.gen++; synth.cancel(); }
  emit(s, 'paused');
}

export function resumeSpeaking() {
  const s = session;
  if (!s || !s.paused) return;
  s.paused = false;
  if (s.clip) s.clip.play().then(() => emit(s, 'playing'), () => finish(s));
  else if (s.tts) ttsFrom(s, s.tts.idx);
}

// Jumps inside a clip (0…1). Speech synthesis cannot seek: it goes to the nearest sentence.
export function seekSpeaking(frac) {
  const s = session;
  if (!s) return;
  const f = Math.max(0, Math.min(1, frac));
  if (s.clip?.duration) { s.clip.currentTime = f * s.clip.duration; emit(s, s.paused ? 'paused' : 'playing'); }
  else if (s.tts) {
    s.tts.idx = Math.min(s.tts.lines.length - 1, Math.floor(f * s.tts.lines.length));
    if (s.paused) emit(s, 'paused'); else ttsFrom(s, s.tts.idx);
  }
}

export function stopSpeaking() {
  const s = session;
  session = null;
  synth?.cancel();
  if (s?.clip) { s.clip.onended = null; s.clip.ontimeupdate = null; s.clip.pause(); }
  s?.onState?.('idle', 0);
}

// ---------- recorded human pronunciation for single words ----------
// Free Dictionary API (https://dictionaryapi.dev) returns recordings made by
// real speakers. UK recordings are preferred; falls back to TTS if none.
const DICT_API = 'https://api.dictionaryapi.dev/api/v2/entries/en/';
const wordCache = new Map(); // word -> Promise<{ audio, ipa } | null>

export function lookupWord(word) {
  const w = String(word).toLowerCase().trim();
  // An outside service: only after "Принять все" in the cookie window.
  if (!consentAllows('dictionary')) return Promise.resolve(null);
  if (!wordCache.has(w)) {
    wordCache.set(w, fetch(DICT_API + encodeURIComponent(w))
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!Array.isArray(data)) return null;
        const ph = data.flatMap((e) => e.phonetics || []);
        const withAudio = ph.filter((p) => p.audio);
        const pick = withAudio.find((p) => /-uk\.mp3$/.test(p.audio)) || withAudio.find((p) => /-(gb|au)\.mp3$/.test(p.audio)) || withAudio[0];
        const ipa = (pick?.text || ph.find((p) => p.text)?.text || data[0]?.phonetic || '').trim();
        return pick || ipa ? { audio: pick?.audio || null, ipa } : null;
      })
      .catch(() => null));
  }
  return wordCache.get(w);
}

export const isSingleWord = (t) => /^[a-z][a-z'-]*$/i.test(String(t).trim());

// Single words: our own clip first (one clear voice for every word); dictionary
// recordings (mixed accents and quality) only when no clip exists and the user
// accepted outside services in the cookie window; then TTS.
export async function playWord(word, { slow = false, onEnd, onState } = {}) {
  const s = begin({ onState, onEnd });
  await manifestReady;
  if (session !== s) return;
  const own = clipUrl(String(word).trim().toLowerCase()) || clipUrl(String(word).trim());
  if (own && await playClip(s, own, slow)) return;
  const info = isSingleWord(word) && consentAllows('dictionary') ? await lookupWord(word) : null;
  if (session !== s) return;
  if (info?.audio && await playClip(s, info.audio, slow)) return;
  if (session === s) ttsStart(s, word, slow);
}

export const recordingSupported = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';
const Recognition = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

// Records up to `maxMs` of actual recording (pauses do not count).
// Returns { stop(), done, pause(), resume(), paused, elapsed(), level() }:
//  - done resolves to { audio: dataURL, transcript } after stop();
//  - level() is the current loudness 0…1 for the live equalizer (0 while paused).
export async function startRecording(maxMs = 20000) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) => MediaRecorder.isTypeSupported?.(m));
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
  const chunks = [];

  // Speech recognition (optional): restarted after a pause, the text parts are joined.
  const parts = [];
  let recog = null;
  function startRecog() {
    if (!Recognition) return;
    try {
      const r = new Recognition();
      const idx = parts.push('') - 1;
      r.lang = 'en-GB';
      r.interimResults = false;
      r.continuous = true;
      r.onresult = (e) => { parts[idx] = Array.from(e.results).map((x) => x[0].transcript).join(' ').trim(); };
      r.onerror = () => {};
      r.start();
      recog = r;
    } catch { recog = null; }
  }
  const stopRecog = () => { try { recog?.stop(); } catch {} recog = null; };

  // Loudness for the equalizer.
  let ac = null;
  let analyser = null;
  let buf = null;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    ac = new AC();
    analyser = ac.createAnalyser();
    analyser.fftSize = 512;
    buf = new Uint8Array(analyser.fftSize);
    ac.createMediaStreamSource(stream).connect(analyser);
    // Created after the microphone prompt, the context may start "suspended" (silent levels).
    if (ac.state === 'suspended') ac.resume().catch(() => {});
  } catch { analyser = null; }

  // Recorded time without pauses.
  let total = 0;
  let since = Date.now();
  let paused = false;
  const elapsed = () => total + (paused ? 0 : Date.now() - since);

  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise((resolve) => {
    rec.onstop = async () => {
      clearInterval(limit);
      stream.getTracks().forEach((t) => t.stop());
      stopRecog();
      try { ac?.close(); } catch {}
      // Give recognition a moment to deliver its final result.
      await new Promise((r) => setTimeout(r, 400));
      const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
      resolve({ audio: await blobToDataURL(blob), transcript: parts.filter(Boolean).join(' ').trim() });
    };
  });
  rec.start();
  startRecog();
  const limit = setInterval(() => { if (elapsed() >= maxMs && rec.state !== 'inactive') rec.stop(); }, 200);

  const ctl = {
    done,
    get paused() { return paused; },
    elapsed,
    stop() {
      if (rec.state !== 'inactive') rec.stop();
      return done;
    },
    pause() {
      if (paused || rec.state !== 'recording' || !rec.pause) return;
      rec.pause();
      total += Date.now() - since;
      paused = true;
      stopRecog();
    },
    resume() {
      if (!paused || rec.state !== 'paused') return;
      rec.resume();
      since = Date.now();
      paused = false;
      startRecog();
    },
    level() {
      if (!analyser || paused) return 0;
      analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
      return Math.min(1, Math.sqrt(sum / buf.length) * 3.2);
    },
  };
  return ctl;
}

// Waveform of a recording for the player: `count` peaks 0…1 (cached by source).
const peaksCache = new Map();
export function waveformPeaks(src, count = 48) {
  const key = count + '|' + src;
  if (!peaksCache.has(key)) {
    peaksCache.set(key, (async () => {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      const data = await (await fetch(src)).arrayBuffer();
      const ac = new AC();
      try {
        const audio = await ac.decodeAudioData(data);
        const ch = audio.getChannelData(0);
        const step = Math.floor(ch.length / count) || 1;
        const peaks = [];
        for (let i = 0; i < count; i++) {
          let sum = 0;
          const from = i * step;
          const to = Math.min(ch.length, from + step);
          for (let j = from; j < to; j++) sum += ch[j] * ch[j];
          peaks.push(Math.sqrt(sum / Math.max(1, to - from)));
        }
        const max = Math.max(...peaks) || 1;
        return peaks.map((p) => p / max);
      } finally { try { ac.close(); } catch {} }
    })().catch(() => null));
  }
  return peaksCache.get(key);
}

export function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}

// Shrinks a photo to a JPEG data URL (for workbook pages).
export async function compressImage(file, maxSide = 1400, quality = 0.72) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// The generated clip for a phrase or word (for the player's waveform), or null when TTS will speak it.
export async function clipFor(say) {
  await manifestReady;
  if (typeof say === 'string' && isSingleWord(say)) return clipUrl(say.trim().toLowerCase()) || clipUrl(say.trim());
  return clipUrl(say);
}
