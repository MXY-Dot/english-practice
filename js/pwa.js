// Installable app (PWA) and offline mode.
//  - registers sw.js (offline cache, see sw.js)
//  - "📲" button: installs the app on Android / desktop Chrome, shows steps on iPhone,
//    and downloads all audio so listening tasks work without internet
//  - appReady(): hides the start-up loader from index.html
import { h, toast } from './ui.js';

let deferredPrompt = null;
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = () => /android/i.test(navigator.userAgent);

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  document.querySelectorAll('.install-btn').forEach((b) => b.classList.add('can-install'));
});
window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  toast('Приложение установлено! Ищите значок «English» на главном экране.', 'ok');
});

export function appReady() {
  window.__appReady?.();
}

export function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('Service worker:', e.message));
  });
}

export function installButton() {
  const label = isStandalone() ? 'Офлайн' : 'Приложение';
  return h('button', { type: 'button', class: 'install-btn' + (deferredPrompt ? ' can-install' : ''), title: label, 'aria-label': label, onclick: openAppSheet },
    '📲');
}

async function cachedAudioCount() {
  try {
    const cache = await caches.open('efp-media');
    return (await cache.keys()).filter((r) => r.url.includes('/audio/')).length;
  } catch { return 0; }
}

function openAppSheet() {
  document.getElementById('app-sheet')?.remove();
  const close = () => dlg.close();
  const dlg = h('dialog', { id: 'app-sheet', class: 'sheet', 'aria-label': 'Приложение' },
    h('div', { class: 'sheet-bar' }, h('b', null, '📲 Приложение и офлайн'), h('button', { type: 'button', class: 'x', 'aria-label': 'Закрыть', onclick: close }, '✕')),
    appSettings(close, 'sheet-body app-sheet'));
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

// Install steps and offline audio download. Used by the sheet and the Настройки page.
export function appSettings(close = () => {}, cls = 'app-sheet') {
  const body = h('div', { class: cls });

  const step = (n, ...text) => h('li', null, h('span', { class: 'step-n' }, n), h('span', null, ...text));
  let install;
  if (isStandalone()) {
    install = h('p', { class: 'notice' }, '✅ Вы уже пользуетесь приложением.');
  } else if (deferredPrompt) {
    install = h('div', null,
      h('p', null, 'Установите сайт как приложение: значок на главном экране, открывается без адресной строки, работает без интернета.'),
      h('button', { class: 'btn primary', onclick: async () => {
        const p = deferredPrompt;
        deferredPrompt = null;
        p.prompt();
        const { outcome } = await p.userChoice;
        if (outcome === 'accepted') close();
      } }, '📲 Установить приложение'));
  } else if (isIOS()) {
    install = h('div', null, h('p', null, 'На iPhone и iPad откройте сайт в Safari и:'),
      h('ol', { class: 'steps' },
        step(1, 'Нажмите «Поделиться» ', h('b', null, '⬆️'), ' внизу экрана.'),
        step(2, 'Выберите ', h('b', null, '«На экран „Домой“»'), '.'),
        step(3, 'Нажмите ', h('b', null, '«Добавить»'), '.')));
  } else {
    install = h('div', null, h('p', null, isAndroid() ? 'На Android откройте сайт в Chrome и:' : 'В Chrome или Edge:'),
      h('ol', { class: 'steps' },
        step(1, 'Откройте меню браузера ', h('b', null, '⋮'), '.'),
        step(2, 'Выберите ', h('b', null, '«Установить приложение»'), ' или ', h('b', null, '«Добавить на главный экран»'), '.'),
        step(3, 'Подтвердите установку.')));
  }

  // Offline audio: listening tasks need the mp3 clips, so they can be saved in advance.
  const status = h('p', { class: 'muted small' }, 'Проверяю…');
  const bar = h('div', { class: 'progress' }, h('div', { class: 'bar' }));
  const dl = h('button', { class: 'btn soft', onclick: downloadAudio }, '📥 Скачать аудио (~14 МБ)');
  let total = 0;
  const showCount = async () => {
    const n = await cachedAudioCount();
    bar.firstChild.style.width = total ? (n / total) * 100 + '%' : '0';
    status.textContent = total ? `Сохранено аудио: ${n} из ${total}.` : '';
    if (total && n >= total) { dl.disabled = true; dl.textContent = '✅ Всё аудио сохранено'; }
  };
  async function downloadAudio() {
    if (!('caches' in window)) return toast('Браузер не поддерживает офлайн-режим.', 'error');
    dl.disabled = true;
    dl.textContent = 'Скачиваю…';
    try {
      const files = (await (await fetch('audio/manifest.json')).json()).files || [];
      total = files.length;
      const cache = await caches.open('efp-media');
      const have = new Set((await cache.keys()).map((r) => r.url));
      const todo = files.map((f) => new URL(`audio/${f}.mp3`, location.href).href).filter((u) => !have.has(u));
      let done = total - todo.length;
      // A few downloads at a time, so the page stays responsive on a slow connection.
      const worker = async () => {
        while (todo.length) {
          const url = todo.shift();
          try { const r = await fetch(url); if (r.ok) await cache.put(url, r); } catch {}
          done++;
          bar.firstChild.style.width = (done / total) * 100 + '%';
          status.textContent = `Скачано: ${done} из ${total}`;
        }
      };
      await Promise.all(Array.from({ length: 6 }, worker));
      await showCount();
      toast('Аудио сохранено. Задания на аудирование работают без интернета.', 'ok');
    } catch (e) {
      toast('Не удалось скачать: ' + e.message, 'error');
      dl.disabled = false;
      dl.textContent = '📥 Повторить';
    }
  }

  body.append(
    h('h3', null, 'Установить на телефон'), install,
    h('h3', null, 'Без интернета'),
    h('p', null, 'Задания, слова, грамматика и звуки открываются без интернета после первого посещения. Чтобы работало и аудирование, сохраните аудио заранее.'),
    bar, status, dl,
    h('p', { class: 'muted small' }, 'Ответы, сделанные без интернета, сохраняются на устройстве в демо-режиме. С облачной базой отправить работу учителю можно только при подключении к сети.'));
  fetch('audio/manifest.json').then((r) => r.json()).then((m) => { total = (m.files || []).length; showCount(); }).catch(() => showCount());
  return body;
}
