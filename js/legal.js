// Site footer and the privacy policy page (#/privacy, open without logging in).
import { h } from './ui.js';
import { showConsent } from './consent.js';

const DEV = { name: '@niceboyiam', url: 'https://t.me/niceboyiam' };
const UPDATED = '2 декабря 2026';

const ext = (href, text) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);

// A quote under the footer, "handwritten" in a script font when it comes into view:
// the outline is drawn left to right, then the letters fill with the logo gradient.
const QUOTE = 'May the Force be with you.';
const NS = 'http://www.w3.org/2000/svg';
let quoteSeq = 0;
function quote() {
  const id = ++quoteSeq;
  const el = (tag, attrs, text) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (text) n.textContent = text; return n; };
  const svg = el('svg', { viewBox: '0 0 640 110', class: 'sf-quote', role: 'img', 'aria-label': QUOTE });
  const defs = el('defs', {});
  const grad = el('linearGradient', { id: 'q-grad' + id, x1: '0', y1: '0', x2: '1', y2: '0' });
  grad.append(el('stop', { offset: '0', 'stop-color': '#7c5cff' }), el('stop', { offset: '1', 'stop-color': '#ff6a9e' }));
  const clip = el('clipPath', { id: 'q-clip' + id });
  clip.append(el('rect', { class: 'q-reveal', x: '0', y: '0', width: '640', height: '110' }));
  defs.append(grad, clip);
  const text = el('text', { class: 'q-text', x: '320', y: '74', 'text-anchor': 'middle', fill: `url(#q-grad${id})`, 'clip-path': `url(#q-clip${id})` }, QUOTE);
  svg.append(defs, text);
  // Start when it is seen (wait for the script font, so the drawing uses the right letters).
  const io = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    const go = () => svg.classList.add('play');
    (document.fonts?.load ? document.fonts.load('64px "Great Vibes"').catch(() => {}) : Promise.resolve()).then(() => requestAnimationFrame(go));
  }, { threshold: 0.4 });
  requestAnimationFrame(() => io.observe(svg));
  return svg;
}

export function siteFooter() {
  const year = new Date().getFullYear();
  return h('footer', { class: 'site-footer' },
    h('div', { class: 'sf-row' },
      h('span', null, '© ', year, ' English Practice'),
      h('span', { class: 'sf-dot' }, '·'),
      h('a', { href: '#/privacy' }, 'Политика конфиденциальности'),
      h('span', { class: 'sf-dot' }, '·'),
      h('button', { type: 'button', class: 'link-btn', onclick: () => showConsent(true) }, 'Настройки cookie'),
      h('span', { class: 'sf-dot' }, '·'),
      h('span', null, 'Разработано ', ext(DEV.url, DEV.name))),
    h('p', { class: 'sf-note' },
      'Неофициальный учебный сайт. Задания составлены самостоятельно по темам учебника English File 4th Edition Elementary. ',
      'English File — товарный знак Oxford University Press; сайт не связан с OUP и не публикует материалы учебника.'),
    quote());
}

// Consent line under the registration form.
export const consentNote = () => h('p', { class: 'muted small consent' },
  'Входя или регистрируясь, вы соглашаетесь с ', h('a', { href: '#/privacy' }, 'политикой конфиденциальности'), '.');

export function privacyView(shell, { loggedIn }) {
  const sec = (title, ...body) => h('section', { class: 'pp-sec' }, h('h2', null, title), ...body);
  const ul = (...items) => h('ul', null, items.map((i) => h('li', null, i)));
  shell(
    h('a', { class: 'back dark', href: loggedIn ? '#/' : '#/login' }, '← ', loggedIn ? 'Главная' : 'Вход'),
    h('article', { class: 'card privacy' },
      h('h1', null, 'Политика конфиденциальности'),
      h('p', { class: 'muted small' }, 'Обновлено: ', UPDATED),
      h('p', null, 'English Practice — бесплатный учебный сайт с заданиями по английскому языку. Здесь простыми словами написано, какие данные мы собираем, зачем и как их удалить.'),

      sec('1. Какие данные мы храним',
        ul(
          [h('b', null, 'Аккаунт: '), 'имя и фамилия, e-mail, роль (ученик или учитель). Пароль хранится только в зашифрованном (хешированном) виде, мы его не видим.'],
          [h('b', null, 'Учёба: '), 'ваши ответы на задания, оценки, исправления и комментарии учителя.'],
          [h('b', null, 'Голосовые записи: '), 'если вы сами нажимаете «Записать» в заданиях Speaking или учитель записывает голосовой комментарий. Микрофон включается только по нажатию кнопки.'],
          [h('b', null, 'На вашем устройстве: '), 'настройки оформления, прогресс карточек со словами и файлы для работы без интернета. Это хранится в браузере (localStorage и кэш), на сервер не отправляется.'])),

      sec('2. Зачем',
        h('p', null, 'Только для учёбы: чтобы вы выполняли задания, а ваш учитель проверял их и ставил оценки. Мы ', h('b', null, 'не показываем рекламу'), ', ', h('b', null, 'не продаём и не передаём'), ' ваши данные третьим лицам для рекламы и ', h('b', null, 'не используем счётчики и трекеры'), ' (Google Analytics, Яндекс Метрика и т. п.).')),

      sec('3. Кто видит ваши данные',
        ul(
          'Ученик — только свои работы.',
          'Учитель — работы только тех учеников, которых он добавил в свой класс.',
          'Администратор сайта — только для технической поддержки (например, восстановить доступ или удалить аккаунт).'),
        h('p', null, 'Доступ защищён правилами базы данных (row-level security): один ученик не может прочитать работы другого.')),

      sec('4. Где хранятся данные',
        h('p', null, 'Аккаунты и работы хранятся в облачной базе ', ext('https://supabase.com/privacy', 'Supabase'), '. В демо-режиме (без базы) всё хранится только в вашем браузере.'),
        h('p', null, 'Сайт загружает шрифт с Google Fonts, библиотеку с jsDelivr и — только если в окне cookie выбрано «Принять все» — произношение отдельных слов с dictionaryapi.dev. Выбор можно изменить по ссылке «Настройки cookie» внизу страницы. Эти сервисы, как любой сайт, видят ваш IP-адрес при загрузке файлов, но не получают ваших ответов и личных данных.')),

      sec('5. Дети',
        h('p', null, 'Сайтом пользуются школьники. Если вы несовершеннолетний, пользуйтесь сайтом с согласия родителей (законных представителей) или по заданию учителя. Родители могут попросить показать или удалить данные ребёнка.')),

      sec('6. Как удалить данные',
        h('p', null, 'Напишите разработчику в Telegram ', ext(DEV.url, DEV.name), ' с именем и e-mail аккаунта. Мы удалим аккаунт, ответы и записи в течение 30 дней. Данные на вашем устройстве удаляются очисткой данных сайта в настройках браузера.')),

      sec('7. Авторские права',
        h('p', null, 'Задания, тексты и аудио на сайте созданы самостоятельно для учебных целей; голоса сгенерированы синтезом речи. Оригинальные тексты и аудиозаписи учебника не публикуются. English File — товарный знак Oxford University Press; сайт не является официальным и не связан с издательством.')),

      sec('8. Изменения и контакты',
        h('p', null, 'Если политика изменится, мы обновим эту страницу и дату вверху. Вопросы: ', ext(DEV.url, 'Telegram ' + DEV.name), '.'))),
  );
}
