// Cookie / local-storage consent window.
// Necessary storage (login, answers, theme, flashcard progress) is always on: the site cannot work without it.
// "Принять все" also allows outside services: real word recordings from dictionaryapi.dev.
// The choice is stored per device in localStorage (efp_consent) and can be changed from the footer.
import { h } from './ui.js';

const KEY = 'efp_consent';
const VERSION = 1;

function load() {
  try {
    const c = JSON.parse(localStorage.getItem(KEY));
    return c && c.v === VERSION ? c : null;
  } catch { return null; }
}

// Optional features: 'dictionary'. Before the user decides, they are off.
export function consentAllows(feature) {
  if (typeof localStorage === 'undefined') return false;
  return !!load()?.[feature];
}

function save(all) {
  try { localStorage.setItem(KEY, JSON.stringify({ v: VERSION, necessary: true, dictionary: all, at: new Date().toISOString() })); } catch {}
}

// Shows the window once, until the user picks; `force` opens it again (footer link).
export function showConsent(force = false) {
  if (!force && load()) return;
  document.getElementById('consent')?.remove();
  const close = (all) => {
    save(all);
    box.classList.add('is-out');
    setTimeout(() => box.remove(), 300);
  };
  const box = h('div', { id: 'consent', class: 'consent-box', role: 'dialog', 'aria-live': 'polite', 'aria-label': 'Файлы cookie и хранение данных' },
    h('div', { class: 'cb-icon', 'aria-hidden': 'true' }, '🍪'),
    h('div', { class: 'cb-text' },
      h('b', null, 'Мы бережём ваши данные'),
      h('p', null,
        'Сайт хранит в браузере только то, что нужно для работы: вход, ответы, оформление и прогресс по карточкам. ',
        'Мы не показываем рекламу и не используем трекеры. С кнопкой «Принять все» слова также озвучиваются записями живых людей из открытого словаря dictionaryapi.dev. ',
        h('a', { href: '#/privacy' }, 'Подробнее в политике конфиденциальности'), '.')),
    h('div', { class: 'cb-actions' },
      h('button', { type: 'button', class: 'btn primary', onclick: () => close(true) }, 'Принять все'),
      h('button', { type: 'button', class: 'btn ghost', onclick: () => close(false) }, 'Только необходимые')));
  document.body.append(box);
}
