// Reference pages that sit beside the tests:
//   #/words, #/words/<code>, #/words/due — Vocabulary Bank flashcards with spaced repetition
//   #/sounds                              — Sound Bank: every sound with example words
//   #/grammar, #/grammar/<code>           — Grammar Bank: a short rule for every lesson
// Each view gets `shell` (page frame from main.js) and the current user.
import { h, rich } from './ui.js';
import { icon } from './icons.js';
import { UNITS } from '../data/units/index.js';
import { VOCAB, cardId, speakable } from '../data/bank/vocab.js';
import { GRAMMAR } from '../data/bank/grammar.js';
import { SOUNDS } from './sounds.js';
import { speak, playWord, isSingleWord, stopSpeaking } from './audio.js';
import { loadSrs, grade, isDue, stats, todayStr } from './srs.js';

const LESSONS = UNITS.flatMap((u) => u.lessons.map((l) => ({ ...l, unit: u })));
const lessonBy = (code) => LESSONS.find((l) => l.code === code);
const lessonCards = (code) => (VOCAB[code] || []).map((w) => ({ ...w, code, id: cardId(code, w.en) }));
const ALL_CARDS = LESSONS.flatMap((l) => lessonCards(l.code));

// Speaks a word or phrase. "go – went" is read as two words; "…" is dropped.
export function sayText(text) {
  const t = speakable(text);
  return isSingleWord(t) ? playWord(t) : speak(t);
}

const sayBtn = (text, cls = 'say') => h('button', { type: 'button', class: cls, title: 'Послушать', 'aria-label': 'Послушать',
  onclick: (e) => { e.stopPropagation(); sayText(text); } }, icon('volume-2'));

function shuffle(a) {
  const r = a.slice();
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

// How many cards are due today for this user (badge in the top bar and on the home page).
export function dueCount(user) {
  const srs = loadSrs(user?.id);
  const today = todayStr();
  return ALL_CARDS.filter((c) => isDue(srs[c.id], today)).length;
}

// Number of flashcards (shown on the Words tile of a book page).
export const cardTotal = () => ALL_CARDS.length;

const backLink = (href, text) => h('a', { class: 'back dark', href }, '← ', text);

// ---------- Vocabulary Bank ----------

export function wordsHome(shell, user) {
  const srs = loadSrs(user?.id);
  const today = todayStr();
  const total = stats(srs, ALL_CARDS.map((c) => c.id), today);
  shell(
    backLink('#/', 'Главная'),
    h('div', { class: 'hero' },
      h('div', null,
        h('h1', { class: 'with-ico' }, icon('layers'), 'Слова'),
        h('p', { class: 'muted' }, 'Карточки со словами каждого урока. Нажмите на карточку, чтобы увидеть перевод. Отвечайте честно: «Помню» — слово вернётся через несколько дней, «Не помню» — повторим ещё раз сегодня и завтра.')),
      h('div', { class: 'hero-stats' },
        h('div', null, h('b', null, total.learned), h('small', null, 'выучено')),
        h('div', null, h('b', null, total.due), h('small', null, 'повторить')),
        h('div', null, h('b', null, total.total), h('small', null, 'всего слов')))),
    total.due
      ? h('a', { class: 'btn primary big-cta', href: '#/words/due' }, `🔁 Повторить сегодня: ${total.due} ${plural(total.due, 'слово', 'слова', 'слов')}`)
      : h('div', { class: 'notice' }, total.seen ? '🎉 На сегодня всё повторено! Выберите урок, чтобы выучить новые слова.' : 'Выберите урок и начните учить слова. Прогресс сохраняется на этом устройстве.'),
    h('div', { class: 'unit-grid' }, UNITS.map((u) => h('section', { class: 'unit-card', style: { '--uc': u.color } },
      h('div', { class: 'uc-top' }, h('span', { class: 'uc-num' }, u.unit), h('div', null, h('div', { class: 'uc-title' }, u.title))),
      h('div', { class: 'uc-tests' }, u.lessons.map((l) => {
        const s = stats(srs, lessonCards(l.code).map((c) => c.id), today);
        return h('a', { class: 'test-row words-row', href: '#/words/' + l.code },
          h('span', { class: 'tr-code' }, l.code),
          h('span', { class: 'tr-title' }, l.title,
            h('span', { class: 'wr-bar', title: `Выучено ${s.learned} из ${s.total}` }, h('i', { style: { width: (s.learned / (s.total || 1)) * 100 + '%' } }))),
          s.due ? h('span', { class: 'wr-due', title: 'Повторить сегодня' }, s.due) : h('span', { class: 'wr-count' }, `${s.learned}/${s.total}`));
      }))))));
}

function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
  return many;
}

const DIR_KEY = 'efp_fc_dir';
const getDir = () => { try { return localStorage.getItem(DIR_KEY) || 'en'; } catch { return 'en'; } };
const setDir = (d) => { try { localStorage.setItem(DIR_KEY, d); } catch {} };

export function flashcards(shell, user, code) {
  const srs = loadSrs(user?.id);
  const today = todayStr();
  let title, source, lesson;
  if (code === 'due') {
    title = 'Повторение на сегодня';
    source = ALL_CARDS.filter((c) => isDue(srs[c.id], today));
  } else {
    lesson = lessonBy(code);
    if (!lesson || !VOCAB[code]) return wordsHome(shell, user);
    title = `${code} · ${lesson.title}`;
    const all = lessonCards(code);
    // New and due cards first; when everything is learned, practise the whole list.
    source = all.filter((c) => !srs[c.id] || isDue(srs[c.id], today));
    if (!source.length) source = all;
  }
  if (!source.length) {
    shell(backLink('#/words', 'Все слова'), h('div', { class: 'card' }, h('h2', null, '🎉 На сегодня всё повторено'), h('p', { class: 'muted' }, 'Приходите завтра или выучите слова нового урока.')));
    return;
  }

  let queue = shuffle(source);
  const total = queue.length;
  let done = 0;
  const missed = new Set();
  let dir = getDir();
  let flipped = false;

  const counter = h('span', { class: 'fc-counter' });
  const bar = h('div', { class: 'progress' }, h('div', { class: 'bar' }));
  const stage = h('div', { class: 'fc-stage' });
  const dirSeg = h('div', { class: 'seg wide fc-dir' });

  function drawDir() {
    dirSeg.replaceChildren(...[['en', 'English → Русский'], ['ru', 'Русский → English']].map(([v, label]) =>
      h('button', { type: 'button', class: 'seg-btn' + (dir === v ? ' active' : ''), onclick: () => { dir = v; setDir(v); drawDir(); draw(); } }, label)));
  }

  function draw() {
    stopSpeaking();
    counter.textContent = `${Math.min(done + 1, total)} / ${total}`;
    bar.firstChild.style.width = (done / total) * 100 + '%';
    if (!queue.length) return finish();
    flipped = false;
    const c = queue[0];
    const front = dir === 'en'
      ? [h('div', { class: 'fc-word', lang: 'en' }, c.en), sayBtn(c.en, 'say fc-say')]
      : [h('div', { class: 'fc-word' }, c.ru)];
    const back = [h('div', { class: 'fc-word', lang: dir === 'en' ? 'ru' : 'en' }, dir === 'en' ? c.ru : c.en),
      h('div', { class: 'fc-sub', lang: dir === 'en' ? 'en' : 'ru' }, dir === 'en' ? c.en : c.ru), sayBtn(c.en, 'say fc-say')];
    const card = h('button', { type: 'button', class: 'fc', 'aria-label': 'Перевернуть карточку', onclick: flip },
      h('div', { class: 'fc-inner' },
        h('div', { class: 'fc-face fc-front' }, h('span', { class: 'fc-tag' }, c.code), front, h('small', { class: 'fc-hint' }, 'нажмите, чтобы перевернуть')),
        h('div', { class: 'fc-face fc-back' }, h('span', { class: 'fc-tag' }, c.code), back)));
    const actions = h('div', { class: 'fc-actions' },
      h('button', { type: 'button', class: 'btn fc-show', onclick: flip }, 'Показать перевод'),
      h('button', { type: 'button', class: 'btn fc-no', onclick: () => answer(false) }, '😕 Не помню'),
      h('button', { type: 'button', class: 'btn fc-yes', onclick: () => answer(true) }, '🙂 Помню'));
    stage.replaceChildren(card, actions);
    if (dir === 'en') sayText(c.en);
  }

  function flip() {
    flipped = !flipped;
    stage.classList.toggle('flipped', flipped);
    if (flipped && dir === 'ru') sayText(queue[0].en);
  }

  function answer(remembered) {
    if (!flipped) return flip();
    const c = queue.shift();
    grade(user?.id, c.id, remembered);
    if (remembered) done++; else {
      missed.add(c.id);
      // Show the forgotten card again a few cards later in this session.
      queue.splice(Math.min(3, queue.length), 0, c);
    }
    stage.classList.remove('flipped');
    draw();
  }

  function finish() {
    stopSpeaking();
    bar.firstChild.style.width = '100%';
    counter.textContent = `${total} / ${total}`;
    stage.classList.remove('flipped');
    stage.replaceChildren(h('div', { class: 'card fc-done' },
      h('div', { class: 'fc-done-icon' }, missed.size ? '💪' : '🏆'),
      h('h2', null, 'Готово!'),
      h('p', null, `Слов: ${total}. Вспомнили сразу: ${total - missed.size}. Повторили ещё раз: ${missed.size}.`),
      h('p', { class: 'muted small' }, 'Забытые слова вернутся завтра, выученные — через несколько дней.'),
      h('div', { class: 'actions' },
        h('a', { class: 'btn primary', href: '#/words' }, 'К списку слов'),
        lesson ? h('button', { class: 'btn', onclick: () => flashcards(shell, user, code) }, 'Ещё раз') : null)));
  }

  // Keyboard: Space / Enter flips, ← or 1 = "Не помню", → or 2 = "Помню".
  const onKey = (e) => {
    if (!document.body.contains(stage)) return document.removeEventListener('keydown', onKey);
    if (e.target.closest?.('input, textarea')) return;
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (queue.length) flip(); }
    else if (flipped && (e.key === 'ArrowLeft' || e.key === '1')) answer(false);
    else if (flipped && (e.key === 'ArrowRight' || e.key === '2')) answer(true);
  };
  document.addEventListener('keydown', onKey);

  drawDir();
  shell(
    backLink('#/words', 'Все слова'),
    h('section', { class: 'fc-page', style: { '--uc': lesson?.unit.color || 'var(--accent)' } },
      h('div', { class: 'fc-head' }, h('h1', null, title), counter),
      bar, dirSeg, stage,
      h('p', { class: 'muted small fc-keys hide-sm' }, 'Клавиши: пробел — перевернуть, ← — не помню, → — помню.')));
  draw();
}

// ---------- Grammar Bank ----------

export function grammarCard(code) {
  const g = GRAMMAR[code];
  const l = lessonBy(code);
  if (!g) return h('p', { class: 'muted' }, 'Для этого урока справки пока нет.');
  // Blocks: rules (numbered cards) → table → examples → tip.
  const block = (label, ...body) => h('section', { class: 'gb-block' }, h('div', { class: 'tp-label' }, label), ...body);
  return h('article', { class: 'gb-card', style: { '--uc': l?.unit.color } },
    h('div', { class: 'gb-head' }, h('span', { class: 'gb-code' }, code), h('h2', { lang: 'en' }, g.title)),
    block('Правило', h('ol', { class: 'gb-rules' }, g.rules.map((r, i) =>
      h('li', { class: 'gb-rule' }, h('span', { class: 'gb-n' }, i + 1), h('div', { class: 'gb-rule-text' }, rich(r)))))),
    g.table ? block('Таблица', h('div', { class: 'table-wrap gb-table-wrap' }, h('table', { class: 'gb-table' },
      h('thead', null, h('tr', null, g.table[0].map((c) => h('th', null, c)))),
      h('tbody', null, g.table.slice(1).map((row) => h('tr', null, row.map((c) => h('td', null, c))))))))
      : null,
    block('Примеры', h('div', { class: 'gb-examples' },
      g.examples.map(([en, ru]) => h('div', { class: 'gb-ex' }, sayBtn(en), h('div', null, h('b', { lang: 'en' }, en), h('small', null, ru)))))),
    g.tip ? h('div', { class: 'gb-tip' }, h('span', { class: 'gb-tip-ico', 'aria-hidden': 'true' }, '💡'), h('div', null, h('div', { class: 'gb-tip-title' }, 'Обратите внимание'), h('div', null, rich(g.tip)))) : null);
}

export function grammarList(shell) {
  shell(
    backLink('#/', 'Главная'),
    h('div', { class: 'hero' }, h('div', null, h('h1', { class: 'with-ico' }, icon('book-open'), 'Грамматика'),
      h('p', { class: 'muted' }, 'Короткие правила к каждому уроку: таблица, примеры и частые ошибки. Справку можно открыть и прямо из теста — кнопка «Правило».'))),
    h('div', { class: 'unit-grid' }, UNITS.map((u) => h('section', { class: 'unit-card', style: { '--uc': u.color } },
      h('div', { class: 'uc-top' }, h('span', { class: 'uc-num' }, u.unit), h('div', null, h('div', { class: 'uc-title' }, u.title))),
      h('div', { class: 'uc-tests' }, u.lessons.map((l) => h('a', { class: 'test-row', href: '#/grammar/' + l.code },
        h('span', { class: 'tr-code' }, l.code),
        h('span', { class: 'tr-title', lang: 'en' }, GRAMMAR[l.code]?.title || l.title))))))));
}

export function grammarLesson(shell, code) {
  const i = LESSONS.findIndex((l) => l.code === code);
  if (i < 0) return grammarList(shell);
  const prev = LESSONS[i - 1], next = LESSONS[i + 1];
  shell(
    backLink('#/grammar', 'Вся грамматика'),
    grammarCard(code),
    h('div', { class: 'page-nav' },
      prev ? h('a', { class: 'btn', href: '#/grammar/' + prev.code }, '← ', prev.code) : h('span'),
      h('a', { class: 'btn soft', href: '#/words/' + code }, icon('layers'), ' Слова ', code),
      next ? h('a', { class: 'btn', href: '#/grammar/' + next.code }, next.code, ' →') : h('span')));
}

// Bottom sheet with the lesson's rule, opened from a test without leaving it.
export function openGrammarSheet(code) {
  document.getElementById('gb-sheet')?.remove();
  const close = () => { dlg.close(); };
  const dlg = h('dialog', { id: 'gb-sheet', class: 'sheet', 'aria-label': 'Правило урока' },
    h('div', { class: 'sheet-bar' }, h('b', { class: 'with-ico' }, icon('book-open'), 'Правило урока'), h('button', { type: 'button', class: 'x', 'aria-label': 'Закрыть', onclick: close }, '✕')),
    h('div', { class: 'sheet-body' }, grammarCard(code)));
  // A click on the dimmed backdrop (outside the panel) closes it.
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  dlg.addEventListener('close', () => { stopSpeaking(); dlg.remove(); });
  document.body.append(dlg);
  dlg.showModal();
}

export const hasGrammar = (code) => !!GRAMMAR[code];

// ---------- Sound Bank ----------

const SOUND_GROUPS = [
  { title: 'Короткие гласные', color: '#4f7cff', sounds: [
    ['ɪ', 'короткий «и», ближе к «ы»'], ['e', 'как «э» в слове «это»'], ['æ', 'между «а» и «э», рот широко открыт'],
    ['ɒ', 'короткий открытый «о»'], ['ʊ', 'короткий «у», губы не вытягивать'], ['ʌ', 'короткий «а», как в «мама» (безударное)'],
    ['ə', 'нейтральный безударный звук (шва)']] },
  { title: 'Долгие гласные', color: '#22a06b', sounds: [
    ['iː', 'долгий «и», губы в улыбке'], ['ɑː', 'долгий глубокий «а»'], ['ɔː', 'долгий «о», губы округлены'],
    ['uː', 'долгий «у»'], ['ɜː', 'похож на «ё» без «й»']] },
  { title: 'Дифтонги', color: '#a35ee8', sounds: [
    ['eɪ', '«эй»'], ['aɪ', '«ай»'], ['ɔɪ', '«ой»'], ['əʊ', '«оу», начинается с нейтрального звука'], ['aʊ', '«ау»'],
    ['ɪə', '«иэ»'], ['eə', '«эа»'], ['ʊə', '«уэ»']] },
  { title: 'Согласные', color: '#f08a24', sounds: [
    ['p', '«п» с придыханием'], ['b', '«б»'], ['t', '«т», язык на бугорках за зубами'], ['d', '«д», язык на бугорках'],
    ['k', '«к» с придыханием'], ['g', '«г»'], ['f', '«ф»'], ['v', '«в»'],
    ['θ', 'кончик языка между зубами, глухой'], ['ð', 'кончик языка между зубами, звонкий'],
    ['s', '«с»'], ['z', '«з»'], ['ʃ', 'мягкое «ш»'], ['ʒ', 'мягкое «ж»'], ['tʃ', '«ч»'], ['dʒ', '«дж» слитно'],
    ['h', 'лёгкий выдох, не «х»'], ['m', '«м»'], ['n', '«н»'], ['ŋ', '«н» через нос, задней частью языка'],
    ['l', '«л»'], ['r', 'язык не касается нёба, не вибрирует'], ['j', '«й»'], ['w', 'губы трубочкой, быстрый «у»']] },
];

export function soundsView(shell) {
  shell(
    backLink('#/', 'Главная'),
    h('div', { class: 'hero' }, h('div', null, h('h1', { class: 'with-ico' }, icon('audio-lines'), 'Звуки'),
      h('p', { class: 'muted' }, 'Все звуки английского языка с примерами. Нажмите на карточку, чтобы послушать слово. В заданиях символы вроде /æ/ тоже можно нажать.'))),
    SOUND_GROUPS.map((g) => h('section', { class: 'card sb-group', style: { '--sc': g.color } },
      h('h2', null, g.title),
      h('div', { class: 'sb-grid' }, g.sounds.map(([sym, hint]) => {
        const words = SOUNDS[sym] || [];
        let n = 0;
        return h('div', { class: 'sb-tile' },
          h('button', { type: 'button', class: 'sb-sym', title: 'Послушать: ' + words.join(', '), onclick: () => words.length && sayText(words[n++ % words.length]) }, '/' + sym + '/'),
          h('div', { class: 'sb-words' }, words.map((w) => h('button', { type: 'button', class: 'sb-word', lang: 'en', onclick: () => sayText(w) }, w))),
          h('small', { class: 'sb-hint' }, hint));
      })))));
}
