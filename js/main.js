import { CONFIG } from './config.js';
import { createStore, TEST_ACCOUNTS, isTestMode } from './store.js';
import { UNITS } from '../data/units/index.js';
import { buildTest, allTests, PAGE_SIZE, TEST_SIZE } from './content.js';
import { h, clear, toast, fmtDate, debounce, ask as askBox, pageLoading } from './ui.js';
import { renderItem, voiceNote, audioPill } from './tasks.js';
import { scoreUnit, suggestGrade, isAnswered } from './grading.js';
import { stopSpeaking } from './audio.js';
import { startThemeClock, themeButton, themeSettings } from './theme.js';
import { roleWord, pastEnd, setTeacherGender, teacherWord, teacherPast } from './words.js';
import { icon, logoMark } from './icons.js';
import { BOOKS, bookById, bookOfLesson } from '../data/books.js';
import { showConsent } from './consent.js';
import { installButton, registerServiceWorker, appReady, appSettings } from './pwa.js';
import { siteFooter, privacyView, consentNote } from './legal.js';

startThemeClock();
registerServiceWorker();

// Words / Grammar / Sounds (with their ~55 KB of data) load only when needed:
// in idle time after the first page is drawn, or when a student opens them.
let banksMod = null;
const loadBanks = () => (banksMod ||= import('./banks.js'));
const whenIdle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 1200));

const app = document.getElementById('app');
const TESTS = allTests(UNITS);
const TEST_LEN = TEST_SIZE.practice + TEST_SIZE.theory + TEST_SIZE.texts;
const testByCode = (code) => TESTS.find((t) => t.code === code);
let store;
let user = null;

const STATUS = {
  none: { t: 'Не начат', c: 'st-none', icon: '○' },
  draft: { t: 'В процессе', c: 'st-draft', icon: '…' },
  submitted: { t: 'На проверке', c: 'st-submitted', icon: '!' },
  returned: { t: 'На доработке', c: 'st-returned', icon: '↺' },
  graded: { t: 'Проверен', c: 'st-graded', icon: '✓' },
};
const statusChip = (s) => h('span', { class: 'chip-st ' + STATUS[s || 'none'].c }, STATUS[s || 'none'].t);
const fmtNum = (n) => (n == null ? '—' : String(Math.round(n * 100) / 100).replace('.', ','));

// Small per-tab flags (e.g. a dismissed banner). Storage may be unavailable.
function sessionFlag(name, value) {
  try {
    if (value === undefined) return sessionStorage.getItem('efp-' + name) === '1';
    sessionStorage.setItem('efp-' + name, value ? '1' : '0');
  } catch { return false; }
}

// While the phone keyboard is open, the fixed bottom bar would cover the input.
const TYPING_FIELDS = 'input:not([type=checkbox]):not([type=file]), textarea';
document.addEventListener('focusin', (e) => { if (e.target.matches?.(TYPING_FIELDS)) document.body.classList.add('typing'); });
document.addEventListener('focusout', () => setTimeout(() => {
  if (!document.activeElement?.matches?.(TYPING_FIELDS)) document.body.classList.remove('typing');
}, 50));

// Leave-page guard for unsaved work.
let pendingSave = null;
window.addEventListener('beforeunload', (e) => {
  if (pendingSave) { e.preventDefault(); e.returnValue = ''; }
});

// ---------- boot & routing ----------

async function boot() {
  try {
    store = await createStore(CONFIG);
    user = await store.currentUser();
  } catch (e) {
    app.replaceChildren(h('div', { class: 'page' }, h('div', { class: 'card error' },
      h('h2', null, 'Не удалось подключиться к базе данных'), h('p', null, e.message),
      h('p', null, 'Проверьте SUPABASE_URL и SUPABASE_ANON_KEY в js/config.js.'))));
    appReady();
    return;
  }
  window.addEventListener('hashchange', route);
  await route();
  appReady();
  showConsent();
  if (user?.role === 'student') whenIdle(loadBanks);
}

const go = (path) => (location.hash = '#' + path);

// Every page change runs with the loader (bar at the top, "Загрузка…" if it is slow).
// With animations on, the change is a View Transition: the old page sinks back, the new one
// comes forward, and a tapped lesson / book / work "grows" into the new page's header.
// If the page takes longer than 600 ms, the transition lets go and the loader shows instead.
async function route() {
  const stop = pageLoading();
  const animate = document.startViewTransition && document.documentElement.dataset.ui === 'on' && document.querySelector('main.page');
  try {
    if (animate) {
      const done = renderRoute();
      const t = document.startViewTransition(() => Promise.race([done, new Promise((r) => setTimeout(r, 600))]));
      // A newer page change skips this one: that is fine, so swallow the AbortError.
      t.ready.catch(() => {});
      t.updateCallbackDone.catch(() => {});
      t.finished.catch(() => {}).finally(clearMorph);
      await done;
    } else await renderRoute();
  } finally { stop(); }
}
// The element the user tapped gets the shared name "hero"; the new page's header takes it over.
let morphFrom = null;
function clearMorph() {
  if (morphFrom) morphFrom.style.viewTransitionName = '';
  morphFrom = null;
  delete document.documentElement.dataset.vt;
}
document.addEventListener('click', (e) => {
  const el = e.target.closest?.('a.test-row, a.book-card, a.queue-row');
  if (!el || !document.startViewTransition || e.defaultPrevented || e.ctrlKey || e.metaKey) return;
  clearMorph();
  morphFrom = el;
  el.style.viewTransitionName = 'hero';
  document.documentElement.dataset.vt = 'hero';
}, true);

async function renderRoute() {
  stopSpeaking();
  if (pendingSave) await pendingSave.flush();
  const parts = (location.hash.slice(1) || '/').split('/').filter(Boolean).map(decodeURIComponent);
  window.scrollTo(0, 0);
  // The privacy policy is open to everyone, also before logging in.
  if (parts[0] === 'privacy') return privacyView(shell, { loggedIn: !!user });
  if (!user) return parts[0] === 'login' ? loginView() : go('/login');
  if (parts[0] === 'login') return go('/');
  try {
    if (user.role === 'teacher') {
      // A teacher has only the cabinet (students, work to check, the journal where a book
      // and a topic are chosen) and settings. No books, words, grammar or sounds pages.
      setTeacherGender(user.gender);
      if (parts[0] === 'review' && parts[1]) return await reviewView(parts[1]);
      if (parts[0] === 'student' && parts[1]) return await studentProgressView(parts[1]);
      if (parts[0] === 'preview' && parts[1]) return await previewView(parts[1]);
      if (parts[0] === 'settings') return settingsView();
      if (parts[0] !== 'cabinet') return go('/cabinet');
      return await teacherHome();
    }
    // Reference pages: for students only.
    if (['words', 'grammar', 'sounds'].includes(parts[0])) {
      const b = await loadBanks();
      if (parts[0] === 'words') return parts[1] ? b.flashcards(shell, user, parts[1]) : b.wordsHome(shell, user);
      if (parts[0] === 'grammar') return parts[1] ? b.grammarLesson(shell, parts[1]) : b.grammarList(shell);
      return b.soundsView(shell);
    }
    if (parts[0] === 'settings') return settingsView();
    if (parts[0] === 'test' && parts[1]) return await testView(parts[1]);
    if (parts[0] === 'book' && parts[1]) return await bookView(parts[1]);
    return await libraryView();
  } catch (e) {
    console.error(e);
    shell(h('div', { class: 'card error' }, h('h2', null, 'Ошибка'), h('p', null, e.message)));
  }
}

// Student sections in the top bar (a bottom tab bar on a phone). Teachers have none:
// they only check work from their own page.
const NAV = {
  student: [
    ['', 'library', 'Книги'],
    ['words', 'layers', 'Слова'],
    ['grammar', 'book-open', 'Грамматика'],
    ['sounds', 'audio-lines', 'Звуки'],
    ['settings', 'settings', 'Настройки'],
  ],
  teacher: [
    ['cabinet', 'graduation-cap', 'Кабинет'],
    ['settings', 'settings', 'Настройки'],
  ],
};
// Pages that belong to a nav item other than "Книги".
const NAV_OF = { settings: 'settings', words: 'words', grammar: 'grammar', sounds: 'sounds', cabinet: 'cabinet', review: 'cabinet', student: 'cabinet' };
function topNav(cls = 'topnav') {
  const here = NAV_OF[(location.hash.slice(2) || '').split('/')[0]] || '';
  const items = NAV[user.role] || NAV.student;
  const nav = h('nav', { class: cls + ' n' + items.length, 'aria-label': 'Разделы' }, items.map(([path, ico, label]) =>
    h('a', { class: 'nav-link' + (here === path ? ' active' : ''), href: '#/' + path, title: label, 'data-nav': path },
      h('span', { class: 'nav-ico' }, icon(ico)), h('span', { class: 'nav-label' }, label))));
  const badge = (key, n) => n && nav.querySelector(`[data-nav="${key}"]`)?.append(h('span', { class: 'nav-badge' }, n > 99 ? '99+' : n));
  if (user.role === 'teacher') {
    // Work waiting to be checked.
    store.listSubmissions().then((subs) => badge('cabinet', subs.filter((x) => x.status === 'submitted').length)).catch(() => {});
  } else {
    // "Повторить сегодня" badge on Words, once the word bank has loaded.
    loadBanks().then((b) => badge('words', b.dueCount(user))).catch(() => {});
  }
  return nav;
}

// Three tiles on a book page: Words, Grammar, Sounds.
function bankTiles() {
  const words = h('small', null, 'Карточки с повторением');
  const wordsTile = h('a', { class: 'bank-tile', href: '#/words' },
    h('span', { class: 'bt-icon' }, icon('layers')), h('span', { class: 'bt-text' }, h('b', null, 'Слова'), words));
  loadBanks().then((b) => {
    const due = b.dueCount(user);
    words.textContent = due ? 'Повторить сегодня: ' + due : b.cardTotal() + ' слов в карточках';
    if (due) wordsTile.append(h('span', { class: 'bt-badge', title: 'Повторить сегодня' }, due));
  }).catch(() => {});
  const tile = (href, ico, title, sub) => h('a', { class: 'bank-tile', href },
    h('span', { class: 'bt-icon' }, icon(ico)), h('span', { class: 'bt-text' }, h('b', null, title), h('small', null, sub)));
  return h('div', { class: 'bank-tiles' }, wordsTile,
    tile('#/grammar', 'book-open', 'Грамматика', 'Правила каждого урока'),
    tile('#/sounds', 'audio-lines', 'Звуки', 'Как звучит /iː/, /æ/, /θ/…'));
}

function shell(...content) {
  const header = h('header', { class: 'topbar' },
    h('a', { class: 'brand', href: '#/' }, h('span', { class: 'brand-mark' }, logoMark()), h('span', { class: 'brand-name' }, CONFIG.SITE_TITLE)),
    user ? topNav() : null);
  const banner = store?.mode === 'local'
    && !sessionFlag('hide-demo')
    ? h('div', { class: 'demo-banner' },
      h('span', null, '🧪 Демо-режим: данные хранятся только в этом браузере. Для работы с разных устройств подключите Supabase (см. README.md).'),
      h('button', { class: 'x', title: 'Скрыть', 'aria-label': 'Скрыть', onclick: (e) => { sessionFlag('hide-demo', true); e.currentTarget.parentElement.remove(); } }, '✕'))
    : null;
  // On a phone the sections are a bottom tab bar. It lives outside the header: the header's
  // backdrop-filter would make position: fixed relative to the header instead of the screen.
  app.replaceChildren(header, banner || '', h('main', { class: 'page' }, ...content, siteFooter()), user ? topNav('topnav tabbar') : '');
}

// Saves the user's gender (only words on the site change; no work is touched).
async function changeGender(g, ask) {
  if (ask && !(await askBox({ title: 'Изменить обращение?', text: `Обращаться к вам «${roleWord(user.role, g, 'nom', true)}»?`, ok: 'Да, изменить' }))) return;
  try {
    user = (await store.setGender(g)) || { ...user, gender: g };
    toast('Сохранено: ' + roleWord(user.role, g, 'nom', true), 'ok');
    route();
  } catch (e) { toast(e.message, 'error'); }
}

// Asks old accounts (made before this choice existed) once: учитель/учительница, ученик/ученица.
function genderPrompt() {
  if (user.gender) return null;
  return h('div', { class: 'notice gender-ask' },
    h('b', null, 'Как к вам обращаться? '),
    h('span', { class: 'seg' }, ['m', 'f'].map((g) => h('button', { type: 'button', class: 'seg-btn', onclick: () => changeGender(g) }, roleWord(user.role, g, 'nom', true)))));
}

// Student: loads the teacher's name and gender (for "учитель / учительница").
async function loadTeacher() {
  const t = user.teacher_id ? await store.teacherInfo(user.teacher_id) : null;
  setTeacherGender(t?.gender);
  return t;
}

// Настройки: profile, appearance, the app and offline mode, privacy, log out.
function settingsView() {
  const sec = (ico, title, ...body) => h('section', { class: 'card set-sec' },
    h('h2', { class: 'with-ico' }, icon(ico), title), ...body);
  shell(
    h('div', { class: 'hero' }, h('div', null, h('h1', { class: 'with-ico' }, icon('settings'), 'Настройки'))),
    sec('user', 'Профиль',
      h('div', { class: 'set-profile' },
        h('span', { class: 'avatar mine big' }, (user.name || '?').slice(0, 1).toUpperCase()),
        h('div', { class: 'set-who' },
          h('b', null, user.name),
          h('span', { class: 'role ' + user.role }, roleWord(user.role, user.gender, 'nom', true)),
          user.email ? h('small', { class: 'muted' }, user.email) : null)),
      h('div', { class: 'tp-label' }, 'Как к вам обращаться'),
      h('div', { class: 'seg' }, ['m', 'f'].map((g) => h('button', { type: 'button', class: 'seg-btn' + (user.gender === g ? ' active' : ''),
        onclick: () => user.gender !== g && changeGender(g) }, roleWord(user.role, g, 'nom', true)))),
      user.gender ? null : h('p', { class: 'muted small' }, 'Пока не выбрано.')),
    sec('palette', 'Оформление', themeSettings()),
    sec('smartphone', 'Приложение и офлайн', appSettings()),
    sec('shield', 'Конфиденциальность',
      h('p', { class: 'muted small' }, 'Выбор в окне cookie: нужно ли озвучивать слова записями из открытого словаря dictionaryapi.dev.'),
      h('div', { class: 'set-row' },
        h('button', { type: 'button', class: 'btn soft small', onclick: () => showConsent(true) }, 'Настройки cookie'),
        h('a', { class: 'btn ghost small', href: '#/privacy' }, 'Политика конфиденциальности'))),
    h('button', { type: 'button', class: 'btn logout-btn', onclick: logout }, icon('log-out'), 'Выйти из аккаунта'));
}

async function logout() {
  if (pendingSave) await pendingSave.flush();
  await store.signOut();
  user = null;
  go('/login');
}

// ---------- login ----------

// Readable random password (no 0/O, 1/l/I look-alikes).
function makePassword(len = 10) {
  const chars = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rnd = new Uint32Array(len);
  crypto.getRandomValues(rnd);
  return Array.from(rnd, (n) => chars[n % chars.length]).join('');
}

// Password input with a 👁 show/hide button and an optional 🎲 generate button.
function passwordField(input, { generate = false } = {}) {
  const eye = h('button', { type: 'button', class: 'pw-btn', title: 'Показать пароль', 'aria-label': 'Показать пароль' }, '👁');
  const setVisible = (on) => {
    input.type = on ? 'text' : 'password';
    eye.textContent = on ? '🙈' : '👁';
    eye.title = on ? 'Скрыть пароль' : 'Показать пароль';
    eye.setAttribute('aria-label', eye.title);
  };
  eye.onclick = () => setVisible(input.type === 'password');
  const dice = h('button', { type: 'button', class: 'pw-btn', title: 'Придумать надёжный пароль', 'aria-label': 'Придумать пароль',
    onclick: async () => {
      input.value = makePassword();
      input.dispatchEvent(new Event('input', { bubbles: true }));
      setVisible(true);
      try { await navigator.clipboard.writeText(input.value); toast('Пароль придуман и скопирован. Запишите его!', 'ok'); } catch { toast('Пароль придуман. Запишите его!', 'ok'); }
    } }, '🎲');
  const wrap = h('div', { class: 'pw-wrap' }, input, h('div', { class: 'pw-tools' }, dice, eye));
  wrap.showGenerate = (on) => { dice.style.display = on ? '' : 'none'; };
  wrap.showGenerate(generate);
  return wrap;
}

function loginView() {
  const err = h('p', { class: 'form-error' });
  const fail = (e) => (err.textContent = e.message || String(e));
  const done = (u) => { user = u; go('/'); };
  let body;

  // Role switch shared by both modes.
  let role = 'student';
  const roleTabs = h('div', { class: 'seg wide' });
  const roleBtn = (r, label) => h('button', { type: 'button', class: 'seg-btn' + (r === role ? ' active' : ''), 'data-r': r, onclick: () => setRole(r) }, label);
  roleTabs.append(roleBtn('student', ''), roleBtn('teacher', ''));
  // Gender: only changes the words (учитель/учительница, ученик/ученица).
  let gender = null;
  const genderTabs = h('div', { class: 'seg wide gender-seg' });
  ['m', 'f'].forEach((g) => genderTabs.append(h('button', { type: 'button', class: 'seg-btn', 'data-g': g, onclick: () => setGender(g) }, g === 'm' ? '👨 Мужской' : '👩 Женский')));
  const genderWrap = h('div', { class: 'gender-wrap' }, h('div', { class: 'muted small' }, 'Пол (чтобы правильно обращаться к вам):'), genderTabs);
  const roleLabels = () => roleTabs.querySelectorAll('button').forEach((b) => {
    b.textContent = (b.dataset.r === 'teacher' ? '🧑‍🏫 Я ' : '🎒 Я ') + roleWord(b.dataset.r, gender);
  });
  let onRole = () => {};
  function setRole(r) {
    role = r;
    roleTabs.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.r === r));
    onRole();
  }
  function setGender(g) {
    gender = g;
    genderTabs.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.g === g));
    roleLabels();
    onRole();
  }
  roleLabels();

  if (store.mode === 'local') {
    const name = h('input', { class: 'inp', placeholder: 'Имя и фамилия', autocomplete: 'username' });
    const pass = h('input', { class: 'inp', placeholder: 'Пароль (придумайте при первом входе)', type: 'password', autocomplete: 'current-password' });
    body = h('form', { class: 'form', onsubmit: (e) => { e.preventDefault(); store.localLogin(name.value, role, pass.value, gender).then(done, fail); } },
      roleTabs, genderWrap, name, passwordField(pass, { generate: true }), err, h('button', { class: 'btn primary', type: 'submit' }, 'Войти'),
      h('p', { class: 'muted small' }, 'Демо-режим. При первом входе аккаунт создаётся с этим паролем; потом входите с тем же паролем.'), consentNote());
    // Test mode (?test): one tap logs in with a ready-made account.
    if (isTestMode()) {
      body.prepend(h('div', { class: 'test-accounts' },
        h('div', { class: 'tp-label' }, 'Тестовые аккаунты (пароль ' + TEST_ACCOUNTS[0].password + ')'),
        TEST_ACCOUNTS.map((a) => h('button', { type: 'button', class: 'btn soft small', onclick: () => store.localLogin(a.name, a.role, a.password, a.gender).then(done, fail) },
          icon(a.role === 'teacher' ? 'graduation-cap' : 'book-open'), ' ', a.name))));
    }
  } else {
    let mode = 'in';
    const name = h('input', { class: 'inp', placeholder: 'Имя и фамилия', autocomplete: 'name', style: { display: 'none' } });
    const email = h('input', { class: 'inp', placeholder: 'E-mail', type: 'email', autocomplete: 'email', required: true });
    const pass = h('input', { class: 'inp', placeholder: 'Пароль (минимум 6 символов)', type: 'password', autocomplete: 'current-password', required: true, minLength: 6 });
    const code = h('input', { class: 'inp', placeholder: 'Код учителя', type: 'password', autocomplete: 'off' });
    const passWrap = passwordField(pass);
    const codeWrap = passwordField(code);
    const roleWrap = h('div', { style: { display: 'none' } }, roleTabs, genderWrap);
    const submit = h('button', { class: 'btn primary', type: 'submit' }, 'Войти');
    const hint = h('p', { class: 'muted small' });
    const tabs = h('div', { class: 'seg wide' });
    const sync = () => {
      const up = mode === 'up';
      name.style.display = up ? '' : 'none';
      roleWrap.style.display = up ? '' : 'none';
      codeWrap.style.display = up && role === 'teacher' ? '' : 'none';
      passWrap.showGenerate(up);
      pass.autocomplete = up ? 'new-password' : 'current-password';
      submit.textContent = up ? 'Зарегистрироваться' : 'Войти';
      hint.textContent = up
        ? (role === 'teacher' ? 'Придумайте пароль. Код учителя даёт владелец сайта.' : 'Придумайте пароль. После регистрации учитель или учительница добавит вас в свой класс.')
        : '';
    };
    onRole = sync;
    const setMode = (m) => {
      mode = m;
      tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.m === m));
      err.textContent = '';
      sync();
    };
    tabs.append(
      h('button', { type: 'button', class: 'seg-btn active', 'data-m': 'in', onclick: () => setMode('in') }, 'Вход'),
      h('button', { type: 'button', class: 'seg-btn', 'data-m': 'up', onclick: () => setMode('up') }, 'Регистрация'));
    body = h('form', { class: 'form', onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = '';
      submit.disabled = true;
      try {
        if (mode === 'up') {
          if (!name.value.trim()) throw new Error('Введите имя и фамилию.');
          if (!gender) throw new Error('Выберите пол.');
          if (role === 'teacher' && !code.value.trim()) throw new Error('Введите код учителя.');
          const u = await store.signUp({ name: name.value.trim(), email: email.value.trim(), password: pass.value, role, teacherCode: code.value.trim(), gender });
          if (!u) { err.className = 'form-ok'; err.textContent = 'Мы отправили письмо для подтверждения. Подтвердите e-mail и войдите.'; setMode('in'); return; }
          done(u);
        } else {
          const u = await store.signIn(email.value.trim(), pass.value);
          if (!u) throw new Error('Профиль не найден.');
          done(u);
        }
      } catch (ex) { err.className = 'form-error'; fail(ex); } finally { submit.disabled = false; }
    } }, tabs, roleWrap, name, email, passWrap, codeWrap, err, submit, hint, consentNote());
    sync();
  }

  app.replaceChildren(h('div', { class: 'login-page' },
    h('div', { class: 'blob b1' }), h('div', { class: 'blob b2' }),
    h('div', { class: 'login-theme' }, installButton(), themeButton()),
    h('div', { class: 'login-card' },
      h('div', { class: 'login-cover' },
        h('div', { class: 'cover-dots' }, UNITS.map((u) => h('span', { style: { background: u.color } }))),
        h('h1', null, CONFIG.SITE_TITLE),
        h('p', null, `${TESTS.length} уроков по ${TEST_LEN} заданий: грамматика, лексика, произношение, аудирование, тексты и теория.`)),
      body),
    siteFooter()));
}

// ---------- student ----------

function unitBlocks(subsByTest, linkFor, units = UNITS, { status = true } = {}) {
  return h('div', { class: 'unit-grid' }, units.map((u) => h('section', { class: 'unit-card', style: { '--uc': u.color } },
    h('div', { class: 'uc-top' },
      h('span', { class: 'uc-num' }, u.unit),
      h('div', null, h('div', { class: 'uc-title' }, u.title), h('div', { class: 'uc-topics' }, u.topics))),
    h('div', { class: 'uc-tests' }, u.lessons.map((l) => {
      const s = subsByTest[l.code];
      const href = linkFor(l, s);
      const st = STATUS[s?.status || 'none'];
      return h(href ? 'a' : 'div', { class: 'test-row' + (href ? '' : ' disabled'), href },
        h('span', { class: 'tr-code' }, l.code),
        h('span', { class: 'tr-title' }, l.title),
        !status ? h('span', { class: 'tr-go' }, icon('chevron-right'))
          : s?.grade ? h('span', { class: 'grade-pill' }, s.grade) : h('span', { class: 'tr-st ' + st.c, title: st.t }, st.icon));
    })))));
}

// Home for both roles: the shelf of books.
async function libraryView() {
  const teacherMode = user.role === 'teacher';
  const subs = teacherMode ? [] : await store.listSubmissions(user.id);
  if (!teacherMode) user = (await store.currentUser()) || user;
  const teacher = teacherMode ? null : await loadTeacher();
  const card = (b) => {
    const codes = new Set(b.units.flatMap((u) => u.lessons.map((l) => l.code)));
    const mine = subs.filter((s) => codes.has(s.test));
    const graded = mine.filter((s) => s.status === 'graded').length;
    const total = codes.size;
    return h('a', { class: 'book-card', href: '#/book/' + b.id, style: { '--bk1': b.color, '--bk2': b.color2 } },
      h('div', { class: 'book-cover', 'aria-hidden': 'true' },
        h('span', { class: 'bc-spine' }),
        h('span', { class: 'bc-series' }, b.series),
        h('span', { class: 'bc-level' }, b.level),
        h('span', { class: 'bc-ed' }, b.edition),
        h('span', { class: 'bc-dots' }, b.units.map((u) => h('i', { style: { background: u.color } })))),
      h('div', { class: 'book-info' },
        h('div', { class: 'bi-top' }, h('b', null, b.series + ' ' + b.edition), h('span', { class: 'bi-cefr' }, b.cefr)),
        h('div', { class: 'bi-level' }, b.level),
        h('p', { class: 'muted small' }, b.about),
        h('div', { class: 'bi-meta' }, b.units.length + ' юнитов · ' + total + ' уроков · ' + total * TEST_LEN + ' заданий'),
        teacherMode ? null : h('div', { class: 'bi-progress' }, h('span', { class: 'wr-bar' }, h('i', { style: { width: Math.round((graded / total) * 100) + '%' } })),
          h('small', null, 'Начато ' + mine.length + ' · проверено ' + graded + ' из ' + total)),
        h('span', { class: 'btn primary small bi-open' }, 'Открыть ', icon('chevron-right'))));
  };
  shell(
    genderPrompt(),
    h('div', { class: 'hero' },
      h('div', null,
        h('h1', null, teacherMode ? 'Здравствуйте, ' : 'Привет, ', user.name.split(' ')[0], '! 👋'),
        h('p', { class: 'muted' }, teacherMode
          ? 'Выберите книгу, чтобы посмотреть темы и задания с ответами. Работы учеников — в разделе «Кабинет».'
          : 'Выберите книгу. Внутри — юниты и уроки, в каждом уроке ' + TEST_LEN + ' заданий.'),
        teacherMode ? null : teacherLine(teacher))),
    h('div', { class: 'book-grid' }, BOOKS.map(card),
      h('div', { class: 'book-card soon', 'aria-disabled': 'true' },
        h('div', { class: 'book-cover blank', 'aria-hidden': 'true' }, h('span', { class: 'bc-soon' }, 'Скоро')),
        h('div', { class: 'book-info soon-info' }, h('b', null, 'Скоро')))));
}

const teacherLine = (teacher) => h('p', { class: 'teacher-line' }, teacher
  ? [teacher.gender === 'f' ? '🧑‍🏫 Ваша учительница: ' : '🧑‍🏫 Ваш учитель: ', h('b', null, teacher.name)]
  : '⏳ Учитель ещё не добавил вас в свой класс. Задания можно делать уже сейчас — их увидят, когда вас добавят.');

// A book: its units and lessons table.
async function bookView(id) {
  const book = bookById(id);
  if (!book) return go('/');
  if (user.role === 'teacher') {
    return shell(
      h('a', { class: 'back dark', href: '#/' }, '← Все книги'),
      h('div', { class: 'hero' }, h('div', null,
        h('h1', null, book.series + ' ', h('span', { class: 'muted-h' }, book.edition + ' · ' + book.level)),
        h('p', { class: 'muted' }, 'Темы книги. Откройте урок, чтобы посмотреть все задания с правильными ответами.'))),
      unitBlocks({}, (l) => '#/preview/' + l.code, book.units, { status: false }));
  }
  const subs = await store.listSubmissions(user.id);
  const byTest = Object.fromEntries(subs.map((s) => [s.test, s]));
  const graded = subs.filter((s) => s.status === 'graded').length;
  // Refresh: the teacher may have added this student after they logged in.
  user = (await store.currentUser()) || user;
  const teacher = await loadTeacher();
  const lessons = book.units.flatMap((u) => u.lessons).length;
  shell(
    h('a', { class: 'back dark', href: '#/' }, '← Все книги'),
    h('div', { class: 'hero' },
      h('div', null,
        h('h1', null, book.series + ' ', h('span', { class: 'muted-h' }, book.edition + ' · ' + book.level)),
        h('p', { class: 'muted' }, `Выберите урок. В каждом уроке ${TEST_LEN} заданий вперемешку: практика, тексты и теория грамматики.`),
        teacherLine(teacher)),
      h('div', { class: 'hero-stats' },
        h('div', null, h('b', null, subs.length), h('small', null, 'начато')),
        h('div', null, h('b', null, graded), h('small', null, 'проверено')),
        h('div', null, h('b', null, lessons), h('small', null, 'всего уроков')))),
    bankTiles(),
    unitBlocks(byTest, (l) => '#/test/' + l.code, book.units));
}

async function testView(code) {
  const test = testByCode(code);
  if (!test) return go('/');
  const entries = buildTest(test);
  await loadTeacher();
  let sub = (await store.getSubmission(user.id, code)) || { student_id: user.id, test: code, answers: {}, status: 'draft', review: {} };
  sub.answers ||= {};
  const mode = ['draft', 'returned'].includes(sub.status) ? 'do' : 'result';

  const saveState = h('span', { class: 'save-state muted small' });
  const progress = h('div', { class: 'progress' }, h('div', { class: 'bar' }));
  // Tapping the counter jumps to the first unanswered item.
  const progressText = h('button', { type: 'button', class: 'jump-btn', onclick: () => {
    const next = entries.find((e) => !isAnswered(e.item, sub.answers[e.id]));
    if (next) pager?.goTo(next.id);
  } });
  let pager;
  let wasLeft = null;
  const updProgress = () => {
    const done = entries.filter((e) => isAnswered(e.item, sub.answers[e.id])).length;
    progress.firstChild.style.width = (done / entries.length) * 100 + '%';
    const left = entries.length - done;
    if (left === 0 && wasLeft > 0) celebrateAll();
    else if (left === 0 && wasLeft === null) setTimeout(() => document.querySelector('.sticky-bar .btn.primary')?.classList.add('ready'));
    else if (left > 0) document.querySelector('.sticky-bar .btn.primary')?.classList.remove('ready');
    wasLeft = left;
    progressText.textContent = left ? `${done}/${entries.length} · к пропущенному ↓` : `Все ${entries.length} выполнены ✓`;
    progressText.disabled = !left;
    pager?.refresh();
  };

  const doSave = async (status = sub.status) => {
    const sc = scoreUnit(entries, sub.answers);
    const payload = { ...sub, status, auto_score: sc.auto, max_score: sc.max };
    if (status === 'submitted') payload.submitted_at = new Date().toISOString();
    saveState.textContent = 'Сохранение…';
    try {
      const saved = await store.saveSubmission(payload);
      // Keep our own answers object: the page renders from it (ctx.answers). The server
      // returns a copy, and switching to it would make later clicks invisible.
      sub = { ...sub, ...saved, answers: sub.answers };
      saveState.textContent = '✓ Сохранено ' + fmtDate(saved.updated_at);
      return true;
    } catch (e) {
      saveState.textContent = 'Ошибка сохранения';
      toast(e.message, 'error');
      return false;
    } finally {
      if (pendingSave === saver) pendingSave = null;
    }
  };
  const saver = debounce(() => doSave(), 1200);
  const changed = () => { pendingSave = saver; saveState.textContent = 'Сохраняю…'; saver(); updProgress(); };

  const ctx = {
    mode, status: sub.status, answers: sub.answers, review: sub.review || {},
    onAnswer: (id, v) => { sub.answers[id] = v; changed(); },
  };

  const parts = [testHeader(test, [
    ruleButton(code),
    statusChip(sub.status),
    sub.grade ? h('span', { class: 'grade-big' }, 'Оценка: ', h('b', null, sub.grade)) : null,
  ])];
  if (sub.status === 'returned') parts.push(h('div', { class: 'notice warn' }, h('b', null, 'Работа возвращена на доработку. '), `Исправьте задания с комментариями ${teacherWord('gen')} и отправьте снова.`));
  const overall = sub.review?._overall || {};
  if ((sub.teacher_comment || overall.voice) && ['graded', 'returned'].includes(sub.status)) {
    parts.push(h('div', { class: 'notice teacher' },
      sub.teacher_comment ? [h('b', null, `💬 ${teacherWord('nom', true)}: `), sub.teacher_comment] : h('b', null, `💬 ${teacherWord('nom', true)} оставил${teacherPast()} голосовой комментарий:`),
      overall.voice ? h('div', { class: 'tn-voice' }, audioPill(overall.voice)) : null));
  }
  if (sub.status === 'graded') parts.push(scoreSummary(scoreUnit(entries, sub.answers, sub.review || {}), sub.grade));
  else if (sub.status === 'submitted') parts.push(h('div', { class: 'notice' }, '📨 Работа отправлена ', fmtDate(sub.submitted_at), `. ${teacherWord('nom', true)} скоро её проверит.`));

  pager = paged(test, entries, (e) => renderItem(e, ctx), mode === 'do' ? (e) => isAnswered(e.item, sub.answers[e.id]) : null);
  parts.push(pager.el);

  if (mode === 'do') {
    updProgress();
    const submitBtn = h('button', { class: 'btn primary', onclick: async () => {
      const sc = scoreUnit(entries, sub.answers);
      const missing = entries.length - sc.answered;
      const sure = await askBox(missing
        ? { title: `Не выполнено заданий: ${missing}`, text: `Всё равно отправить работу ${teacherWord('dat')}? После отправки изменить ответы будет нельзя.`, ok: 'Отправить', cancel: 'Вернуться', danger: true }
        : { title: `Отправить работу ${teacherWord('dat')}?`, text: 'После отправки изменить ответы будет нельзя.', ok: 'Отправить', cancel: 'Ещё проверю' });
      if (!sure) return;
      saver.cancel();
      pendingSave = null;
      if (await doSave('submitted')) { toast(`Работа отправлена ${teacherWord('dat')}! 🎉`, 'ok'); route(); }
    } }, 'Отправить', h('span', { class: 'hide-sm' }, ' ' + teacherWord('dat')));
    parts.push(h('div', { class: 'sticky-bar' }, h('div', { class: 'sb-left' }, progress, h('div', { class: 'sb-row' }, progressText, saveState)), submitBtn));
  }
  shell(...parts);
}

// Opens the lesson's grammar rule over the test.
// Opens the lesson's grammar rule over the test (students only).
const ruleButton = (code) => h('button', { type: 'button', class: 'rule-btn', onclick: async () => {
  const b = await loadBanks();
  if (b.hasGrammar(code)) b.openGrammarSheet(code); else toast('Для этого урока правила пока нет.');
} }, icon('book-open'), ' Правило');

function testHeader(test, extra = [], back = '#/book/' + bookOfLesson(test.code).id) {
  const u = test.unit;
  return h('section', { class: 'unit-header', style: { '--uc': u.color } },
    h('a', { class: 'back', href: back }, '← Назад'),
    h('div', { class: 'uh-main' },
      h('div', { class: 'uh-num' }, h('small', null, 'UNIT ' + u.unit), test.code),
      h('div', null, h('h1', null, test.title), h('p', null, test.topics))),
    h('div', { class: 'uh-extra' }, extra));
}

const wowOn = () => document.documentElement.dataset.ui === 'on';
function celebratePage(tab, page) {
  tab.classList.remove('just-done');
  void tab.offsetWidth;
  tab.classList.add('just-done');
  if (!wowOn()) return;
  const r = tab.getBoundingClientRect();
  import('./wow.js').then((m) => m.confetti({ x: r.left + r.width / 2, y: r.top + r.height / 2, count: 70 }));
  toast(`Задания ${page[0].num}–${page[page.length - 1].num} готовы! ✨`, 'ok');
}
// All 50 answered: confetti over the screen, quiet fireworks, the submit button shines.
function celebrateAll() {
  const btn = document.querySelector('.sticky-bar .btn.primary');
  btn?.classList.add('ready');
  if (!wowOn()) return;
  import('./wow.js').then((m) => {
    m.shower(180);
    const r = btn?.getBoundingClientRect();
    if (r) setTimeout(() => m.confetti({ x: r.left + r.width / 2, y: r.top, count: 90, up: true, power: 1.2 }), 500);
  });
  import('./fireworks.js').then((m) => m.fireworks({ sound: false, rockets: 5 })).catch(() => {});
}

// Splits the items into pages of 10 (each page ends with a text).
function paged(test, entries, renderEntry, isDone) {
  const wrap = h('section', { class: 'lessons', style: { '--uc': test.unit.color } });
  const tabs = h('nav', { class: 'page-tabs' });
  const body = h('div', { class: 'lesson-body' });
  const pages = [];
  for (let i = 0; i < entries.length; i += PAGE_SIZE) pages.push(entries.slice(i, i + PAGE_SIZE));
  let active = 0;
  try { active = Number(sessionStorage.getItem('page-' + test.code)) || 0; } catch {}
  if (active >= pages.length) active = 0;

  const tabBtns = pages.map((p, k) => h('button', { type: 'button', class: 'ptab', onclick: () => show(k, true) },
    h('b', null, `${p[0].num}–${p[p.length - 1].num}`), h('small', null, '')));
  tabs.append(...tabBtns);

  // A page that has just been filled in: confetti from its tab (not on first draw).
  const wasComplete = tabBtns.map(() => null);
  const refresh = () => tabBtns.forEach((b, k) => {
    b.classList.toggle('active', k === active);
    if (isDone) {
      const n = pages[k].filter(isDone).length;
      const full = n === pages[k].length;
      b.lastChild.textContent = `${n}/${pages[k].length}`;
      b.classList.toggle('complete', full);
      if (full && wasComplete[k] === false) celebratePage(b, pages[k]);
      wasComplete[k] = full;
    }
  });

  function show(k, scroll, dir) {
    if (k < 0 || k >= pages.length) return;
    active = k;
    try { sessionStorage.setItem('page-' + test.code, String(k)); } catch {}
    clear(body);
    body.classList.remove('swipe-left', 'swipe-right');
    if (dir) { void body.offsetWidth; body.classList.add(dir > 0 ? 'swipe-left' : 'swipe-right'); }
    body.append(...pages[k].map(renderEntry));
    // Items fade in once when the page opens; cards re-rendered later must not replay it.
    body.classList.add('appear');
    clearTimeout(body._appear);
    body._appear = setTimeout(() => body.classList.remove('appear'), 900);
    const nav = h('div', { class: 'page-nav' });
    if (k > 0) nav.append(h('button', { class: 'btn', onclick: () => show(k - 1, true, -1) }, '← Назад'));
    if (k < pages.length - 1) nav.append(h('button', { class: 'btn soft', onclick: () => show(k + 1, true, 1) }, `Дальше: ${pages[k + 1][0].num}–${pages[k + 1][pages[k + 1].length - 1].num} →`));
    body.append(nav);
    refresh();
    tabBtns[k].scrollIntoView?.({ block: 'nearest', inline: 'center' });
    if (scroll) wrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Swipe left/right on a phone to change page. Ignored when the swipe starts on
  // something that scrolls or is draggable, or when the gesture is mostly vertical.
  let sx = 0, sy = 0, st = 0, ok = false;
  body.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    ok = e.touches.length === 1 && !e.target.closest('input, textarea, select, audio, .order, .table-wrap, .syllables');
    sx = t.clientX; sy = t.clientY; st = Date.now();
  }, { passive: true });
  // A clearly horizontal drag is ours: stop the browser from treating it as "go back".
  body.addEventListener('touchmove', (e) => {
    if (!ok) return;
    const t = e.touches[0];
    const dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) > 16 && Math.abs(dx) > Math.abs(dy) * 1.8 && e.cancelable) e.preventDefault();
  }, { passive: false });
  body.addEventListener('touchend', (e) => {
    if (!ok) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.8 && Date.now() - st < 700) show(active + (dx < 0 ? 1 : -1), true, dx < 0 ? 1 : -1);
  }, { passive: true });

  // Opens the page with this item and scrolls to it.
  function goTo(id) {
    const k = pages.findIndex((p) => p.some((e) => e.id === id));
    if (k < 0) return;
    if (k !== active) show(k, false, k > active ? 1 : -1);
    const el = document.getElementById('item-' + id);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el?.querySelector('input:not([disabled]), textarea:not([disabled]), button:not([disabled])')?.focus({ preventScroll: true });
  }

  wrap.append(tabs, h('p', { class: 'swipe-hint' }, '← листайте страницы свайпом →'), body);
  show(active, false);
  return { el: wrap, refresh, goTo };
}

function scoreSummary(sc, grade) {
  return h('div', { class: 'score-summary' },
    h('div', { class: 'ss-cell' }, h('small', null, 'Баллы'), h('b', null, `${fmtNum(sc.total)} / ${sc.max}`)),
    h('div', { class: 'ss-cell' }, h('small', null, 'Процент'), h('b', null, sc.percent + '%')),
    grade ? h('div', { class: 'ss-cell grade' }, h('small', null, 'Оценка'), h('b', null, grade)) : null,
    sc.pending ? h('div', { class: 'ss-cell' }, h('small', null, 'Не проверено'), h('b', null, sc.pending)) : null);
}

// ---------- teacher ----------

async function teacherHome() {
  const [subs, allStudents] = await Promise.all([store.listSubmissions(), store.listStudents()]);
  const students = allStudents.filter((s) => s.teacher_id === user.id);
  const free = allStudents.filter((s) => !s.teacher_id);
  const toCheck = subs.filter((s) => s.status === 'submitted').sort((a, b) => String(a.submitted_at).localeCompare(String(b.submitted_at)));
  const byKey = Object.fromEntries(subs.map((s) => [s.student_id + ':' + s.test, s]));

  const queue = toCheck.length
    ? h('div', { class: 'queue' }, toCheck.map((s) => {
      const t = testByCode(s.test);
      return h('a', { class: 'queue-row', href: '#/review/' + s.id, style: { '--uc': t?.unit.color } },
        h('span', { class: 'q-unit' }, s.test),
        h('span', { class: 'q-name' }, s.student_name || '—'),
        h('span', { class: 'muted small q-meta' }, fmtDate(s.submitted_at), ' · авто ', fmtNum(s.auto_score), '/', s.max_score),
        h('span', { class: 'btn small primary' }, 'Проверить'));
    }))
    : h('p', { class: 'muted' }, 'Новых работ на проверку нет. ☕');

  const journal = journalBlock(students, byKey);

  // "My students": the teacher picks students who registered and have no teacher yet.
  const run = async (fn, okMsg) => {
    // Refresh in both cases: another teacher may have picked this student a moment ago.
    try { await fn(); toast(okMsg, 'ok'); } catch (e) { toast(e.message, 'error'); }
    teacherHome();
  };
  const search = h('input', { class: 'inp', placeholder: '🔎 Найти ученика по имени…', oninput: () => drawFree() });
  const freeList = h('div', { class: 'pick-list' });
  function drawFree() {
    const q = search.value.trim().toLowerCase();
    const found = free.filter((s) => s.name.toLowerCase().includes(q));
    freeList.replaceChildren(...(found.length
      ? found.map((s) => h('div', { class: 'pick-row' },
        h('span', { class: 'avatar' }, s.name.slice(0, 1).toUpperCase()), h('span', { class: 'pick-name' }, s.name),
        h('button', { class: 'btn small soft', onclick: () => run(() => store.claimStudent(s.id), `${s.name} добавлен${pastEnd(s.gender)} в ваш класс.`) }, '+ Добавить')))
      : [h('p', { class: 'muted small' }, free.length ? 'Никого не нашлось.' : 'Свободных учеников нет. Попросите учеников зарегистрироваться на сайте.')]));
  }
  drawFree();
  const myStudents = h('section', { class: 'card' },
    h('h2', null, 'Мои ученики ', h('span', { class: 'count' }, students.length)),
    students.length
      ? h('div', { class: 'pick-list' }, students.map((s) => h('div', { class: 'pick-row' },
        h('span', { class: 'avatar mine' }, s.name.slice(0, 1).toUpperCase()),
        h('a', { class: 'pick-name', href: '#/student/' + s.id }, s.name),
        h('button', { class: 'btn small ghost', title: 'Убрать из класса', onclick: async () => {
          if (await askBox({ title: `Убрать ${s.name} из класса?`, text: `Работы ${roleWord('student', s.gender, 'gen')} сохранятся.`, ok: 'Убрать', danger: true })) run(() => store.releaseStudent(s.id), `${s.name} убран${pastEnd(s.gender)} из класса.`);
        } }, '✕'))))
      : h('p', { class: 'muted' }, 'У вас пока нет учеников.'),
    h('details', { class: 'add-students', open: !students.length },
      h('summary', null, '➕ Добавить ученика'),
      h('p', { class: 'muted small' }, 'Здесь ученики, которые зарегистрировались на сайте и ещё не выбраны учителем.'),
      search, freeList));

  shell(
    genderPrompt(),
    h('div', { class: 'hero' }, h('div', null, h('h1', null, 'Кабинет ' + roleWord('teacher', user.gender, 'gen')), h('p', { class: 'muted' }, 'Добавляйте учеников, проверяйте их работы, исправляйте ошибки и оставляйте комментарии.'))),
    myStudents,
    h('section', { class: 'card' }, h('h2', null, 'На проверку ', h('span', { class: 'count' }, toCheck.length)), queue),
    journal);
}

// The journal: the teacher picks a book, then a topic (unit). "Все темы" shows every unit
// with three small cells (A, B, C); one unit shows its lessons in full, with a link to the
// lesson with answers. The choice is kept for the session.
function journalBlock(students, byKey) {
  let pick = {};
  try { pick = JSON.parse(sessionStorage.getItem('journal') || '{}'); } catch {}
  let book = bookById(pick.book) || BOOKS[0];
  let unitNo = book.units.some((u) => u.unit === pick.unit) ? pick.unit : null;
  const save = () => { try { sessionStorage.setItem('journal', JSON.stringify({ book: book.id, unit: unitNo })); } catch {} };
  const sec = h('section', { class: 'card journal' });

  const mini = (st, l) => {
    const s = byKey[st.id + ':' + l.code];
    if (!s) return h('span', { class: 'mini st-none', title: l.code + ': не начат' }, '·');
    const txt = s.status === 'graded' ? String(s.grade ?? '✓') : STATUS[s.status].icon;
    return h('a', { class: 'mini ' + STATUS[s.status].c, href: '#/review/' + s.id, title: `${l.code}: ${STATUS[s.status].t}` }, txt);
  };
  const full = (st, l) => {
    const s = byKey[st.id + ':' + l.code];
    if (!s) return h('span', { class: 'jcell st-none' }, 'Не начат');
    const grade = s.status === 'graded' && s.grade != null;
    return h('a', { class: 'jcell ' + STATUS[s.status].c + (grade ? ' has-grade' : ''), href: '#/review/' + s.id, title: STATUS[s.status].t },
      grade ? h('b', null, s.grade) : null, STATUS[s.status].t);
  };

  // A book is passed by a student when every lesson of it is graded. Books go in order:
  // the first one not passed is the current one, the rest wait (the next book "lights up").
  const codesOf = (b) => b.units.flatMap((u) => u.lessons.map((l) => l.code));
  const gradedIn = (st, b) => codesOf(b).filter((c) => byKey[st.id + ':' + c]?.status === 'graded').length;
  const passed = (st, b) => gradedIn(st, b) === codesOf(b).length;
  const classPassed = (b) => students.length > 0 && students.every((st) => passed(st, b));
  const bookName = (b) => b.series + ' ' + b.level;
  const bookNo = (b) => BOOKS.indexOf(b) + 1;
  // Per student: steps ①✓ ② … (the last is the book that is still "Скоро") and the progress.
  const bookCell = (st) => {
    const nowIdx = BOOKS.findIndex((b) => !passed(st, b));
    const steps = [...BOOKS, null].map((b, k) => {
      const state = b && passed(st, b) ? 'done' : (k === (nowIdx < 0 ? BOOKS.length : nowIdx) ? 'now' : 'wait');
      const title = b ? `Книга ${k + 1}: ${bookName(b)} — ${state === 'done' ? 'пройдена' : state === 'now' ? 'проходит сейчас' : 'впереди'}`
        : `Книга ${k + 1}: скоро` + (state === 'now' ? ' — следующая' : '');
      return h('span', { class: 'bstep ' + state + (b ? '' : ' soon'), title, style: b ? { '--uc': b.color } : null }, state === 'done' ? '✓' : String(k + 1));
    });
    const n = gradedIn(st, book), total = codesOf(book).length;
    return h('div', { class: 'bcell' },
      h('div', { class: 'bsteps' }, steps),
      passed(st, book)
        ? h('span', { class: 'bdone' }, 'Книга пройдена')
        : h('div', { class: 'bprog', title: `Проверено уроков: ${n} из ${total}` },
          h('span', { class: 'wr-bar' }, h('i', { style: { width: Math.round((n / total) * 100) + '%' } })), h('small', null, n + '/' + total)));
  };

  function draw() {
    save();
    const unit = book.units.find((u) => u.unit === unitNo) || null;
    const lastPassed = classPassed(BOOKS[BOOKS.length - 1]);
    const books = h('div', { class: 'j-pills', role: 'tablist', 'aria-label': 'Книга' },
      BOOKS.map((b) => h('button', { type: 'button', class: 'j-pill book' + (b === book ? ' active' : '') + (classPassed(b) ? ' passed' : ''), role: 'tab', 'aria-selected': String(b === book),
        title: classPassed(b) ? 'Все ученики прошли эту книгу' : bookName(b),
        style: { '--uc': b.color }, onclick: () => { book = b; unitNo = null; draw(); } },
        h('span', { class: 'j-num' }, classPassed(b) ? '✓' : String(bookNo(b))), h('span', null, bookName(b)))),
      h('span', { class: 'j-pill soon' + (lastPassed ? ' lit' : ''), 'aria-disabled': 'true',
        title: lastPassed ? 'Следующая книга — скоро' : 'Откроется после книги ' + BOOKS.length },
        h('span', { class: 'j-num' }, String(BOOKS.length + 1)), 'Скоро'));
    // The table's top row names the book, so it is clear what the units belong to.
    const bookHead = (span, extra) => h('th', { colspan: span, class: 'j-bookhead', style: { '--uc': book.color } },
      h('span', { class: 'j-num' }, String(bookNo(book))), 'Книга ' + bookNo(book) + ' · ' + bookName(book) + (extra ? ' · ' + extra : ''));
    const units = h('div', { class: 'j-pills units', role: 'tablist', 'aria-label': 'Тема' },
      h('button', { type: 'button', class: 'j-pill' + (!unit ? ' active' : ''), onclick: () => { unitNo = null; draw(); } }, 'Все темы'),
      book.units.map((u) => h('button', { type: 'button', class: 'j-pill unit' + (unit === u ? ' active' : ''), title: u.title,
        style: { '--uc': u.color }, onclick: () => { unitNo = u.unit; draw(); } }, 'U' + u.unit)));

    let table;
    if (!students.length) table = h('p', { class: 'muted' }, 'Добавьте учеников в блоке «Мои ученики», и здесь появятся их оценки.');
    else if (!unit) {
      table = h('div', { class: 'table-wrap' }, h('table', { class: 'matrix' },
        h('thead', null,
          h('tr', null, h('th', { rowspan: 2 }, 'Ученик'), h('th', { rowspan: 2, class: 'j-bcol' }, 'Книги'), bookHead(book.units.length)),
          h('tr', null, book.units.map((u) => h('th', { style: { '--uc': u.color } },
            h('button', { type: 'button', class: 'th-btn', title: u.title, onclick: () => { unitNo = u.unit; draw(); } }, 'U' + u.unit))))),
        h('tbody', null, students.map((st) => h('tr', { class: passed(st, book) ? 'row-passed' : '' },
          h('td', null, h('a', { href: '#/student/' + st.id }, st.name)),
          h('td', { class: 'j-bcol' }, bookCell(st)),
          book.units.map((u) => h('td', null, h('div', { class: 'minis' }, u.lessons.map((l) => mini(st, l))))))))));
    } else {
      table = h('div', { class: 'table-wrap' }, h('table', { class: 'matrix jfull', style: { '--uc': unit.color } },
        h('thead', null,
          h('tr', null, h('th', { rowspan: 2 }, 'Ученик'), bookHead(unit.lessons.length, 'Unit ' + unit.unit)),
          h('tr', null, unit.lessons.map((l) => h('th', null,
          h('div', { class: 'jl-code' }, l.code),
          h('div', { class: 'jl-title' }, l.title),
          h('a', { class: 'jl-key', href: '#/preview/' + l.code }, icon('book-open'), 'Ответы'))))),
        h('tbody', null, students.map((st) => h('tr', null,
          h('td', null, h('a', { href: '#/student/' + st.id }, st.name)),
          unit.lessons.map((l) => h('td', null, full(st, l))))))));
    }

    sec.replaceChildren(
      h('h2', null, 'Журнал'),
      h('div', { class: 'j-step' }, h('span', { class: 'j-label' }, '1. Книга'), books),
      h('div', { class: 'j-step' }, h('span', { class: 'j-label' }, '2. Тема'), units),
      unit
        ? h('div', { class: 'j-unit', style: { '--uc': unit.color } }, h('b', null, 'Unit ' + unit.unit + '. ' + unit.title), unit.topics ? h('span', { class: 'muted small' }, unit.topics) : null)
        : h('p', { class: 'muted small' }, 'В каждой клетке три урока (A, B, C). Цифра — оценка, «!» — ждёт проверки, «…» — ученик делает, «↺» — на доработке. Нажмите на тему, чтобы открыть её уроки.'),
      table);
  }
  draw();
  return sec;
}

async function studentProgressView(studentId) {
  const [subs, students] = await Promise.all([store.listSubmissions(studentId), store.listStudents()]);
  const st = students.find((s) => s.id === studentId && s.teacher_id === user.id);
  if (!st) throw new Error('Этого ученика нет в вашем классе.');
  const byTest = Object.fromEntries(subs.map((s) => [s.test, s]));
  shell(
    h('a', { class: 'back dark', href: '#/cabinet' }, '← Кабинет'),
    h('div', { class: 'hero' }, h('h1', null, st?.name || 'Ученик')),
    unitBlocks(byTest, (l, s) => (s ? '#/review/' + s.id : null)));
}

async function previewView(code) {
  const test = testByCode(code);
  if (!test) return go('/');
  const entries = buildTest(test);
  const ctx = { mode: 'review', status: 'graded', showKey: true, answers: {}, review: {}, onAnswer() {}, onReview() {} };
  shell(
    testHeader(test, [h('span', { class: 'chip-st st-none' }, 'Просмотр с ответами')], '#/cabinet'),
    paged(test, entries, (e) => {
      const card = renderItem(e, ctx);
      card.querySelector('.review-ctl')?.remove();
      card.querySelector('.feedback .fb-row')?.remove();
      return card;
    }).el);
}

async function reviewView(subId) {
  let sub = await store.getSubmissionById(subId);
  if (!sub) throw new Error('Работа не найдена.');
  const test = testByCode(sub.test);
  if (!test) throw new Error('Урок ' + sub.test + ' не найден.');
  const entries = buildTest(test);
  sub.review ||= {};
  sub.answers ||= {};
  const review = sub.review;
  let grade = sub.grade ?? null;
  const commentBox = h('textarea', { class: 'inp', rows: 3, placeholder: 'Общий комментарий к работе (необязательно)…', value: sub.teacher_comment || '' });
  // Optional voice comment for the whole work, kept in review._overall (not an item id).
  const overallVoice = h('div', { class: 'overall-voice' }, h('div', { class: 'tp-label' }, 'Голосовой комментарий (необязательно)'),
    voiceNote(review._overall?.voice, (res) => { review._overall = { ...(review._overall || {}), voice: res?.audio || undefined }; pendingSave = autosave; autosave(); }));

  const totals = h('div');
  const gradeBtns = h('div', { class: 'seg grade-seg' });
  const saveState = h('span', { class: 'muted small' });
  const drawTotals = () => {
    const sc = scoreUnit(entries, sub.answers, review);
    totals.replaceChildren(scoreSummary(sc, grade),
      h('p', { class: 'small muted' }, 'Рекомендуемая оценка по баллам: ', h('b', null, suggestGrade(sc.percent)),
        sc.pending ? ` (ещё не проверено заданий: ${sc.pending})` : ''));
    gradeBtns.replaceChildren(...[2, 3, 4, 5].map((g) => h('button', { type: 'button', class: 'seg-btn' + (grade === g ? ' active' : ''),
      onclick: () => { grade = grade === g ? null : g; drawTotals(); } }, g)));
  };

  const persist = async (status, msg) => {
    const patch = { review, grade, teacher_comment: commentBox.value, status };
    if (status === 'graded') patch.graded_at = new Date().toISOString();
    saveState.textContent = 'Сохранение…';
    try {
      sub = { ...sub, ...(await store.saveReview(sub.id, patch)) };
      saveState.textContent = '✓ Сохранено ' + fmtDate(sub.updated_at);
      if (msg) toast(msg, 'ok');
      return true;
    } catch (e) {
      saveState.textContent = 'Ошибка сохранения';
      toast(e.message, 'error');
      return false;
    }
  };
  const autosave = debounce(() => { pendingSave = null; persist(sub.status); }, 1500);

  // Re-render only the changed card so text inputs keep focus while typing.
  const ctx = {
    mode: 'review', status: 'graded', answers: sub.answers, review, studentGender: sub.student_gender,
    onReview: (id, patch, typing) => {
      const r = { ...(review[id] || {}), ...patch };
      if (patch.points === undefined && 'points' in patch) delete r.points;
      review[id] = r;
      if (!typing) {
        const entry = entries.find((e) => e.id === id);
        document.getElementById('item-' + id)?.replaceWith(renderItem(entry, ctx));
      }
      drawTotals();
      pendingSave = autosave;
      autosave();
    },
  };

  drawTotals();
  shell(
    testHeader(test, [h('span', { class: 'who-big' }, '👤 ', sub.student_name), statusChip(sub.status)], '#/cabinet'),
    h('div', { class: 'notice' }, 'Автопроверка уже выставлена. Проверьте Speaking и Writing, при необходимости измените оценку любого задания, напишите исправление и комментарий. Всё сохраняется автоматически.'),
    paged(test, entries, (e) => renderItem(e, ctx)).el,
    h('section', { class: 'card grade-card' },
      h('h2', null, 'Итог'), totals,
      h('div', { class: 'grade-row' }, h('span', null, 'Оценка:'), gradeBtns),
      commentBox,
      overallVoice,
      h('div', { class: 'actions' },
        h('button', { class: 'btn primary', onclick: async () => {
          if (!grade) return toast('Выберите оценку.', 'error');
          autosave.cancel();
          pendingSave = null;
          if (await persist('graded', 'Оценка поставлена.')) go('/cabinet');
        } }, 'Поставить оценку'),
        h('button', { class: 'btn', onclick: async () => {
          if (!(await askBox({ title: `Вернуть работу ${roleWord('student', sub.student_gender, 'dat')}?`, text: `${roleWord('student', sub.student_gender, 'nom', true)} сможет изменить ответы и отправить снова.`, ok: 'Вернуть' }))) return;
          autosave.cancel();
          pendingSave = null;
          if (await persist('returned', `Работа возвращена ${roleWord('student', sub.student_gender, 'dat')}.`)) go('/cabinet');
        } }, 'Вернуть на доработку'),
        saveState)),
  );
}

boot();
