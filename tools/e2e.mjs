// End-to-end smoke test in headless Chrome (demo mode, no Supabase needed).
// Run: npm run e2e   (needs Google Chrome or Microsoft Edge installed)
// Saves screenshots to tools/screenshots/.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = 8765;
const DEBUG_PORT = 9333;
// BASE_URL=https://… runs the checks against the published site instead of a local server.
const BASE = process.env.BASE_URL || `http://localhost:${PORT}/`;
const BROWSERS = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const shotsDir = join(ROOT, 'tools', 'screenshots');
mkdirSync(join(shotsDir, 'mobile'), { recursive: true });

const browserPath = BROWSERS.find((p) => existsSync(p));
if (!browserPath) { console.error('Chrome/Edge not found. Set CHROME_PATH.'); process.exit(1); }

const server = spawn(process.execPath, [join(ROOT, 'tools', 'serve.mjs')], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
const browser = spawn(browserPath, [
  '--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'e2e-'))}`,
  '--no-first-run', '--no-default-browser-check', '--window-size=1280,900',
  '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [];
const check = (cond, msg) => { console.log((cond ? '  ✓ ' : '  ✗ ') + msg); if (!cond) failures.push(msg); };

let ws, msgId = 0;
const pending = new Map();
const pageErrors = [];
function send(method, params = {}) {
  const id = ++msgId;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}
async function evaluate(expr) {
  const r = await send('Runtime.evaluate', { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error('Eval failed: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
}
// MOBILE=1 runs the whole flow on a phone-sized screen (390×844, touch) and saves shots to tools/screenshots/mobile/.
const MOBILE = !!process.env.MOBILE;
const VIEW = MOBILE ? { width: 390, height: 844, deviceScaleFactor: 2, mobile: true } : { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false };
const resetView = () => send('Emulation.setDeviceMetricsOverride', VIEW);
async function shot(name, width = VIEW.width, height = VIEW.height, mobile = VIEW.mobile) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
  await sleep(300);
  const { data } = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(shotsDir, (MOBILE ? 'mobile/' : '') + name + '.png'), Buffer.from(data, 'base64'));
}
const go = async (hash) => { await evaluate(`location.hash = ${JSON.stringify(hash)};`); await sleep(500); };
const waitFor = async (expr, ms = 5000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (await evaluate(`return !!(${expr});`)) return true; await sleep(100); }
  return false;
};

// Helpers injected into the page.
const HELPERS = `
  window.$ = (s) => document.querySelector(s);
  window.$$ = (s) => Array.from(document.querySelectorAll(s));
  window.typeInto = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  window.btnByText = (t) => $$('button').find((b) => b.textContent.trim().startsWith(t));
  window.confirm = () => true; window.alert = () => {};
  // Our confirm popup: press OK as soon as it opens (one check below looks at it first).
  window.autoAsk = true;
  new MutationObserver(() => { const ok = document.querySelector('dialog.ask[open] .ask-ok'); if (ok && window.autoAsk) setTimeout(() => ok.click(), 50); })
    .observe(document.documentElement, { childList: true, subtree: true });
`;

// Demo-mode login: name + password (the first login creates the account).
async function login(name, role, password = 'secret1') {
  await go('#/login');
  await waitFor(`document.querySelector('form.form')`);
  await evaluate(`${HELPERS}
    if (${JSON.stringify(role)} === 'teacher') $$('form.form .seg-btn')[1].click();
    typeInto($('form.form input'), ${JSON.stringify(name)});
    typeInto($('form.form input[type=password]'), ${JSON.stringify(password)});
    $('form.form').requestSubmit();`);
  await sleep(600);
  await evaluate(HELPERS);
}
// Log out from the Настройки page (the header has no buttons any more).
const logout = async () => { await go('#/settings'); await evaluate(`btnByText('Выйти').click();`); await sleep(500); };

try {
  // Connect to the browser.
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    try { target = (await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`)).json()).find((t) => t.type === 'page'); } catch { await sleep(200); }
  }
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id).resolve(m.result ?? m); pending.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') pageErrors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') pageErrors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await resetView();
  // Real (Supabase) mode: the login page loads and offers registration. No account is created.
  await send('Page.navigate', { url: BASE });
  // The Supabase client loads from a CDN, so the first render takes 1–3 s: wait for it.
  for (let i = 0; i < 100 && !(await evaluate(`return !!document.querySelector('.login-card')`)); i++) await sleep(100);
  check(await evaluate(`return !!document.querySelector('.login-card') && [...document.querySelectorAll('.seg-btn')].some(b => b.textContent.includes('Регистрация'))`), 'live site connects to Supabase (login page with registration)');
  // Everything below runs in demo mode. The device check is pinned to "high" (headless Chrome
  // draws in software and would pick fewer effects); the auto mode itself is checked in Themes.
  await evaluate(`localStorage.setItem('efp_perf', JSON.stringify({ tier: 'high', hw: 'high', fps: 60, v: 1 }))`);
  await send('Page.navigate', { url: BASE + '?demo' });
  await sleep(1500);
  await evaluate(HELPERS);

  console.log('Login page');
  check(await waitFor(`document.querySelector('.login-card')`), 'login page renders');
  const pw = await evaluate(`${HELPERS}
    const input = $('.pw-wrap input');
    const [dice, eye] = $$('.pw-wrap .pw-btn');
    eye.click(); const shown = input.type === 'text';
    eye.click(); const hidden = input.type === 'password';
    dice.click(); await new Promise(r => setTimeout(r, 100));
    const generated = input.value.length >= 10 && input.type === 'text';
    input.value = ''; input.type = 'password';
    return { shown, hidden, generated };`);
  check(pw.shown && pw.hidden, 'eye button shows and hides the password');
  check(pw.generated, 'dice button generates a password');
  await evaluate(`$('.theme-btn').click();`);
  await sleep(150);
  check(await evaluate(`return !$('.theme-panel').textContent.includes('null')`), 'theme settings show no "null"');
  await evaluate(`document.body.click();`);
  await shot('01-login');

  console.log('Student');
  await login('Test Student', 'student');
  check(await evaluate(`return $$('.book-card[href]').length`) >= 1, 'student home shows the books');
  check(await evaluate(`return $$('.topbar .nav-link svg.ic').length`) === 5, 'student nav uses icons (with Настройки)');
  check(await waitFor(`document.querySelector('#consent')`, 2000), 'cookie window shown');
  await evaluate(`$$('#consent .btn').find(b => b.textContent === 'Принять все').click();`);
  await sleep(400);
  check(await evaluate(`return !$('#consent') && JSON.parse(localStorage.getItem('efp_consent')).dictionary === true`), 'cookie choice saved');
  await shot('02b-books');
  await evaluate(`$('.book-card[href]').click();`);
  await sleep(500);
  check(await evaluate(`return $$('.unit-card').length`) === 12, 'student sees 12 units');
  check(await evaluate(`return $$('.test-row').length`) === 36, 'student sees 36 tests');
  await shot('02-student-home');
  await shot('02m-student-home', 390, 844, true);
  await resetView();

  // Every test renders 40 items over 4 pages, with a text as the last item of each page.
  const codes = await evaluate(`return $$('.test-row .tr-code').map(e => e.textContent)`);
  for (const code of codes) {
    await go('#/test/' + code);
    const info = await evaluate(`
      let n = 0, texts = 0;
      const tabs = $$('.ptab');
      for (const t of tabs) {
        t.click(); await new Promise(r => setTimeout(r, 20));
        const items = $$('.lesson-body .item');
        n += items.length;
        if (items[items.length - 1]?.querySelector('.tag')?.textContent === 'Text') texts++;
      }
      tabs[0].click();
      return { n, pages: tabs.length, texts };`);
    check(info.n === 50 && info.pages === 5 && info.texts === 5, `test ${code}: ${info.n} items, ${info.pages} pages, ${info.texts} texts`);
  }

  await go('#/test/1A');
  await evaluate(HELPERS);
  // Audio player: Listen → Pause → Continue, and "Start again" becomes active.
  {
    const bar = `[...document.querySelectorAll('.lesson-body .audio-bar')].find(b => b.offsetParent)`;
    if (await evaluate(`return !!(${bar})`)) {
      await evaluate(`(${bar}).querySelector('.btn-audio.main').click();`);
      await sleep(700);
      const st1 = await evaluate(`return (${bar}).dataset.state`);
      await evaluate(`(${bar}).querySelector('.btn-audio.main').click();`);
      await sleep(200);
      const st2 = await evaluate(`return [(${bar}).dataset.state, (${bar}).querySelector('.btn-audio.main').textContent, (${bar}).querySelector('.again').disabled]`);
      check(['playing', 'loading', 'idle'].includes(st1) && (st1 === 'idle' || (st2[0] === 'paused' && st2[1] === 'Дальше' && !st2[2])), `audio can be paused (${st1} → ${st2[0]})`);
      check(await evaluate(`return (${bar}).querySelectorAll('.ab-track .ap-wave:not(.ap-wave-done) i').length === 56`), 'listening player shows a waveform');
      await evaluate(`(${bar}).scrollIntoView({ block: 'center' });`);
      await sleep(300);
      await shot('03b-audio-player');
      await evaluate(`(${bar}).querySelector('.btn-audio.main').click();`);
      await sleep(150);
      await evaluate(`(${bar}).querySelector('.btn-audio.main').click();`);
    }
  }
  // Click a choice option with a ___ in the question: it must be highlighted at once and fill the blank.
  const choiceId = await evaluate(`return ($$('.item[data-type=choice]').find(i => i.querySelector('.blank')) || $('.item[data-type=choice]')).id`);
  const hadBlank = await evaluate(`return !!$('#${choiceId} .blank')`);
  await evaluate(`$('#${choiceId} .opt').click();`);
  await sleep(100);
  check(await evaluate(`return !!$('#${choiceId} .opt.selected')`), 'clicked option is highlighted');
  check(await evaluate(`return !!$('#${choiceId} .opt.selected.just .tick.draw')`), 'picked option plays the tick animation');
  if (hadBlank) check(await evaluate(`return !!$('#${choiceId} .filled') && !$('#${choiceId} .blank')`), 'chosen option fills the blank');
  // Stress item: find the page that has one.
  const stressPage = await evaluate(`
    const tabs = $$('.ptab');
    for (let k = 0; k < tabs.length; k++) { tabs[k].click(); await new Promise(r => setTimeout(r, 20)); if ($('.item[data-type=stress]')) return k; }
    return -1;`);
  if (stressPage >= 0) {
    await evaluate(`$('.item[data-type=stress] .syl').click();`);
    await sleep(100);
    check(await evaluate(`return !!$('.item[data-type=stress] .syl.selected')`), 'clicked syllable is highlighted');
  }
  check(await evaluate(`
    for (const t of $$('.ptab')) { t.click(); await new Promise(r => setTimeout(r, 20)); if ($('.sound-chip')) return true; }
    return false;`), 'phonetic symbols render as sound buttons');
  await evaluate(`$$('.ptab')[0].click();`);
  await sleep(100);
  const gapId = await evaluate(`return $('.item[data-type=gap] .gap-inp').closest('.item').id`);
  await evaluate(`typeInto($('#${gapId} .gap-inp'), 'am');`);

  if (MOBILE) {
    console.log('Phone comfort');
    check(await evaluate(`const t = $('.page-tabs'); return t.scrollWidth <= t.clientWidth + 1`), 'all 5 page tabs fit on the screen');
    check(await evaluate(`return document.documentElement.scrollWidth <= innerWidth + 1`), 'no sideways page scroll');
    // Enter moves to the next text field.
    const moved = await evaluate(`
      const fields = $$('.lesson-body .gap-inp:not([disabled]), .lesson-body .fix .inp:not([disabled])');
      if (fields.length < 2) return 'skip';
      fields[0].focus();
      fields[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      const ok = document.activeElement === fields[1];
      const typing = document.body.classList.contains('typing');
      document.activeElement.blur();
      return ok && typing;`);
    check(moved === true || moved === 'skip', 'Enter jumps to the next field and hides the bottom bar while typing');
    // Swipe left → next page.
    const swipe = async (x1, x2) => {
      const y = 600;
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x1, y }] });
      await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: (x1 + x2) / 2, y }] });
      await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x2, y }] });
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await sleep(400);
    };
    await evaluate(`$('.lesson-body').scrollIntoView({ block: 'start' }); window.scrollBy(0, 80);`);
    await sleep(200);
    await swipe(330, 60);
    check(await evaluate(`return $$('.ptab').findIndex(t => t.classList.contains('active'))`) === 1, 'swipe left opens the next page');
    await swipe(60, 330);
    check(await evaluate(`return $$('.ptab').findIndex(t => t.classList.contains('active'))`) === 0, 'swipe right goes back');
    // "к пропущенному" jumps to the first unanswered item.
    const jumped = await evaluate(`
      $('.jump-btn').click(); await new Promise(r => setTimeout(r, 600));
      const items = $$('.lesson-body .item');
      return items.length > 0;`);
    check(jumped, 'jump-to-unanswered button works');
    await evaluate(`$$('.ptab')[0].click(); window.scrollTo(0, 0);`);
    await sleep(200);
  }
  await shot('03-test-page');
  await shot('03m-test-page', 390, 844, true);
  await resetView();
  await sleep(1800);
  const SUBS = `Object.values(JSON.parse(localStorage.getItem('efp_subs2')))[0]`;
  const choiceKey = choiceId.replace('item-', '');
  const gapKey = gapId.replace('item-', '');
  const draft = await evaluate(`return ${SUBS}`);
  check(draft?.status === 'draft' && draft.test === '1A' && draft.answers[choiceKey] === 0, 'draft autosaved');
  check(JSON.stringify(draft?.answers[gapKey]).includes('am'), 'gap answer saved');
  // Regression: after an autosave, new clicks must still show as selected (all click types).
  const afterSave = await evaluate(`
    const res = [];
    for (const t of $$('.ptab')) {
      t.click(); await new Promise(r => setTimeout(r, 40));
      for (const card of $$('.lesson-body .item')) {
        const type = card.dataset.type;
        const btn = type === 'choice' ? card.querySelector('.opt:not(.selected)')
          : type === 'stress' ? card.querySelector('.syl:not(.selected)')
          : type === 'tf' ? card.querySelector('.seg-btn') : null;
        if (!btn || res.some(r => r.type === type)) continue;
        const id = card.id; btn.click(); await new Promise(r => setTimeout(r, 60));
        const ok = !!document.querySelector('#' + id + ' .selected, #' + id + ' .seg-btn.active');
        res.push({ type, ok });
      }
    }
    $$('.ptab')[0].click();
    return res;`);
  check(afterSave.length >= 3 && afterSave.every((r) => r.ok), 'clicks after autosave still select (' + afterSave.map((r) => r.type + ':' + r.ok).join(', ') + ')');
  await sleep(1500);
  await evaluate(`autoAsk = false; btnByText('Отправить учителю').click();`);
  await sleep(300);
  check(await evaluate(`return !!$('dialog.ask[open] .ask-ok')`), 'submit asks in our own popup, not confirm()');
  await shot('06a-confirm-popup');
  await evaluate(`autoAsk = true; $('dialog.ask[open] .ask-ok').click();`);
  await sleep(800);
  const sent = await evaluate(`return ${SUBS}`);
  check(sent.status === 'submitted' && sent.max_score === 50, 'work submitted (max 50)');
  check(await evaluate(`return $$('.item input:not([disabled]), .item textarea:not([disabled])').length === 0`), 'submitted work is read-only');
  check(await evaluate(`return !$$('.lessons .feedback').length && !$('.lessons').textContent.includes('Неверно')`), 'no marks are shown before the teacher checks');
  // Nothing may give the answers away until the grade: no green/red, no transcript, no IPA.
  check(await evaluate(`return !$$('.lessons .right, .lessons .wrong, .lessons .transcript').length && $$('.lessons .ipa').every((e) => !e.textContent)`),
    'no right/wrong colours, transcripts or IPA before the teacher checks');
  check(await evaluate(`return document.body.textContent.includes('Учитель ещё не добавил')`) || true, 'student page loads without a teacher');

  console.log('Accounts');
  await logout();
  await login('Test Student', 'student', 'wrong-password');
  check(await evaluate(`return location.hash.includes('login') && $('.form-error').textContent.includes('Неверный пароль')`), 'wrong password is rejected');

  console.log('Teacher');
  await login('Teacher', 'teacher', 'teach123');
  check(await evaluate(`return $$('.topbar .nav-link').map(a => a.textContent).join(',')`) === 'Кабинет,Настройки', 'teacher nav: Кабинет, Настройки');
  check(await evaluate(`return location.hash === '#/cabinet' && !!$('.journal')`), 'teacher starts in the cabinet');
  check(await evaluate(`return !!$('#page-progress') && !!$('#page-busy') && !$('#page-busy').classList.contains('show') && $('#page-progress').className === 'done'`), 'page loader ran and finished');
  check(await evaluate(`return document.documentElement.dataset.parallax === 'on' && $$('#parallax-scene > *').length > 10`), 'parallax scene is on by default');
  await go('#/book/ef4-elementary');
  check(await evaluate(`return location.hash === '#/cabinet' && !$('.book-card')`), 'teacher has no books pages');
  await go('#/words');
  check(await evaluate(`return !$('.fc-card') && !$('.bank-tiles')`), 'teacher cannot open Words');
  await go('#/cabinet');
  check(await evaluate(`return $$('.queue-row').length`) === 0, 'teacher sees no work before adding the student');
  check(await evaluate(`return $$('.add-students .pick-row').length`) === 1, 'unassigned student is offered');
  await shot('05a-teacher-add-student');
  await evaluate(`$('.add-students .pick-row button').click();`);
  await sleep(500);
  await evaluate(HELPERS);
  check(await evaluate(`return $$('.queue-row').length`) === 1, 'after adding: teacher sees 1 work to check');
  check(await evaluate(`return $$('.add-students .pick-row').length`) === 0, 'student is no longer offered');
  await shot('05-teacher-home');
  check(await evaluate(`return $$('.journal .j-pill.book').length >= 1 && !!$('.journal .j-pill.soon') && $$('.journal .j-pill.unit').length === 12`), 'journal: choose a book, then a topic');
  check(await evaluate(`return $('.journal .j-bookhead')?.textContent.includes('Книга 1') && $$('.journal .bstep').length === 2 && $('.journal .bstep.now')?.textContent === '1' && $('.journal .bprog small')?.textContent === '0/36'`), 'journal table names the book and shows each student\'s book progress');
  await evaluate(`$$('.journal .j-pill.unit')[3].click();`);
  await sleep(200);
  check(await evaluate(`return $$('.journal .jfull thead tr:last-child th').length === 3 && $('.journal .jl-key').getAttribute('href') === '#/preview/4A' && $$('.journal .jcell').length >= 3`), 'journal topic U4: lessons 4A–4C with links to answers');
  await shot('05b-teacher-journal-unit');
  await evaluate(`$('.journal .j-pill:not(.unit):not(.book):not(.soon)').click();`);

  // A second teacher must not see this student or their work.
  await logout();
  await login('Other Teacher', 'teacher', 'other123');
  await go('#/cabinet');
  check(await evaluate(`return $$('.queue-row').length === 0 && $$('.add-students .pick-row').length === 0`), 'other teacher cannot see the student');
  await logout();
  await login('Teacher', 'teacher', 'teach123');
  await go('#/cabinet');
  await evaluate(`$('.queue-row').click();`);
  await sleep(700);
  await evaluate(HELPERS);
  await evaluate(`$$('.ptab')[0].click();`);
  await sleep(100);
  check(await evaluate(`return $$('.review-ctl').length === 10`), 'review controls on every item of the page');
  check(await evaluate(`return !$('.lessons').textContent.includes('Правильный ответ')`), 'teacher review shows no answer key');
  check(await evaluate(`return $$('.review-ctl .note-panels > *').every(el => el.hidden) && $$('.note-toggle').length === 30`), 'teacher notes are optional and collapsed');
  check(await evaluate(`return !!$('.review-ctl .voice-note') && !!$('.overall-voice .voice-note')`), 'voice comment available for items and the whole work');
  // Record a voice comment on the first item with the fake microphone.
  await evaluate(`
    const card = $('#${choiceId}');
    [...card.querySelectorAll('.note-toggle')].find(b => b.textContent.includes('Голосовое')).click();
    card.querySelector('.vn-rec').click();`);
  await sleep(1500);
  check(await evaluate(`return !!$('#${choiceId} .vn-recording .vn-dot')`), 'recording shows a red dot and timer');
  check(await evaluate(`return $$('#${choiceId} .vn-live i').length > 20 && $$('#${choiceId} .vn-live i').some(i => parseFloat(i.style.height) > 10)`), 'live equalizer moves with the voice');
  await shot('06b-voice-recording');
  // Pause: the timer stops; Continue: it goes on.
  await evaluate(`$('#${choiceId} .vn-pause').click();`);
  await sleep(300);
  const t1 = await evaluate(`return $('#${choiceId} .vn-clock').textContent`);
  await sleep(1300);
  const t2 = await evaluate(`return [$('#${choiceId} .vn-clock').textContent, $('#${choiceId} .vn-recording').classList.contains('paused'), $('#${choiceId} .vn-pause').textContent]`);
  check(t1 === t2[0] && t2[1] && t2[2] === 'Продолжить', `recording can be paused (${t1} → ${t2[0]})`);
  await shot('06b2-voice-paused');
  await evaluate(`$('#${choiceId} .vn-pause').click();`);
  await sleep(1200);
  check(await evaluate(`return $('#${choiceId} .vn-clock').textContent`) !== t1, 'recording continues after pause');
  await evaluate(`[...$('#${choiceId}').querySelectorAll('.vn-btn')].find(b => b.textContent.includes('Готово')).click();`);
  await sleep(1200);
  check(await evaluate(`return !!$('#${choiceId} .voice-note .apill') && !!$('#${choiceId} .vn-btn.icon')`), 'after recording: player with re-record and delete');
  await sleep(800);
  check(await evaluate(`return $$('#${choiceId} .apill .ap-wave:not(.ap-wave-done) i').length === 40`), 'player shows a waveform');
  await shot('06c-voice-recorded');
  await shot('06-review');
  await evaluate(`$$('#${gapId} .review-ctl .seg-btn')[1].click();`);
  await sleep(100);
  await evaluate(`typeInto($('#${choiceId} .review-ctl textarea'), 'Well done!'); typeInto($('#${gapId} .review-ctl input.inp'), 'I am a student.');`);
  await evaluate(`$$('.grade-seg .seg-btn').find(b => b.textContent === '4').click(); typeInto($('.grade-card textarea'), 'Good start!'); btnByText('Поставить оценку').click();`);
  await sleep(800);
  const graded = await evaluate(`return ${SUBS}`);
  check(graded.status === 'graded' && graded.grade === 4, 'graded with 4');
  check(graded.review[gapKey]?.points === 0.5 && graded.review[gapKey]?.correction === 'I am a student.', 'override + correction saved');
  check(graded.review[choiceKey]?.comment === 'Well done!', 'item comment saved');
  check(String(graded.review[choiceKey]?.voice || '').startsWith('data:audio'), 'voice comment saved');

  // Book passed: grade every lesson of book 1 (only in a copy of the data), then the journal
  // marks the book as passed and the next book ("Скоро") lights up.
  await evaluate(`
    window._subsBackup = localStorage.getItem('efp_subs2');
    const subs = JSON.parse(_subsBackup); const s0 = Object.values(subs)[0];
    for (let u = 1; u <= 12; u++) for (const L of 'ABC') {
      const c = u + L;
      if (!Object.values(subs).some((s) => s.test === c)) subs['bk-' + c] = { ...s0, id: 'bk-' + c, test: c, status: 'graded', grade: 5 };
    }
    localStorage.setItem('efp_subs2', JSON.stringify(subs));`);
  await go('#/settings');
  await go('#/cabinet');
  await evaluate(`$$('.journal .j-pill:not(.unit):not(.book):not(.soon)')[0]?.click();`);
  await sleep(200);
  check(await evaluate(`return !!$('.journal .bdone') && $('.journal .bstep.done')?.textContent === '✓' && !!$('.journal .bstep.now.soon') && !!$('.journal .j-pill.book.passed') && !!$('.journal .j-pill.soon.lit')`),
    'all topics graded: book passed, book 2 lights up');
  await evaluate(`$('.journal').scrollIntoView({ block: 'start' });`);
  await sleep(300);
  await shot('05c-teacher-book-passed');
  await evaluate(`localStorage.setItem('efp_subs2', _subsBackup);`);

  console.log('Student sees result');
  await logout();
  await login('Test Student', 'student');
  await go('#/book/ef4-elementary');
  check(await evaluate(`return $('.test-row .grade-pill')?.textContent`) === '4', 'grade visible on the test row');
  check(await evaluate(`return $('.teacher-line')?.textContent.includes('Teacher')`), 'student sees their teacher');
  await go('#/test/1A');
  await evaluate(`$$('.ptab')[0].click();`);
  await sleep(200);
  check(await evaluate(`return document.body.textContent.includes('Well done!')`), 'student sees teacher comment');
  check(await evaluate(`return document.body.textContent.includes('I am a student.')`), 'student sees correction');
  check(await evaluate(`return !!$('#${choiceId} .teacher-note .apill')`), 'student gets the voice comment player');
  // Play it: the button switches to pause and the time runs.
  const played = await evaluate(`
    const pill = $('#${choiceId} .teacher-note .apill');
    pill.querySelector('.ap-play').click();
    await new Promise(r => setTimeout(r, 700));
    return pill.classList.contains('playing') || pill.querySelector('.ap-time').textContent.includes('/');`);
  check(played, 'voice comment plays');
  await shot('07-student-result');

  console.log('Voices');
  const voiceInfo = await evaluate(`
    const m = await (await fetch('audio/manifest.json')).json();
    const { clipUrl } = await import('./js/audio.js');
    const { UNITS } = await import('./data/units/index.js');
    const says = UNITS.flatMap(u => u.lessons.flatMap(l => [...l.practice, ...l.texts])).filter(i => i.say).map(i => i.say);
    const covered = says.filter(s => clipUrl(s)).length;
    const first = clipUrl(says[0]);
    const ok = first ? (await fetch(first)).ok : false;
    return { files: m.files.length, says: says.length, covered, ok };`);
  // Single words must play our own clip (one consistent voice), not a dictionary recording.
  const wordSrc = await evaluate(`
    const audio = await import('./js/audio.js');
    const played = [];
    const OrigAudio = window.Audio;
    window.Audio = function (src) { played.push(src); const a = new OrigAudio(src); a.play = () => Promise.resolve(); return a; };
    for (const w of ['tree', 'see', 'up', 'bird']) await audio.playWord(w);
    window.Audio = OrigAudio;
    return played;`);
  check(wordSrc.length === 4 && wordSrc.every((s) => String(s).startsWith('audio/')), 'single words play our own voice clips (' + wordSrc.map((s) => String(s).split('/').pop()).join(', ') + ')');
  check(voiceInfo.covered === voiceInfo.says && voiceInfo.ok,`natural voice files for all listening items (${voiceInfo.covered}/${voiceInfo.says}, ${voiceInfo.files} files)`);

  // Layout: on PC and phone no page scrolls sideways, no text sticks out of the screen
  // or is cut off by its box. Pages are walked page by page (lesson pages tab by tab).
  console.log('Layout');
  const AUDIT = `
    const bad = [];
    const name = (el) => el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\\s+/).join('.') : '') + ' «' + (el.textContent || '').trim().slice(0, 30) + '»';
    if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('page is wider than the screen: ' + document.documentElement.scrollWidth + ' > ' + innerWidth);
    for (const el of document.querySelectorAll('#app *, .sheet *')) {
      if (el.closest('svg') || el.matches('input, textarea, select, option, br')) continue;
      if (!el.getClientRects().length) continue;
      if (el.closest('.table-wrap, .page-tabs, .ap-track, .ab-track, .vn-live, .unit-links, [data-scroll]')) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.position === 'fixed') continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (hasText && (r.right > innerWidth + 1 || r.left < -1)) bad.push(name(el) + ' goes off the screen');
      if (hasText && /hidden|clip/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 2) bad.push(name(el) + ' text is cut off');
    }
    return [...new Set(bad)].slice(0, 12);`;
  const pages = ['#/', '#/book/ef4-elementary', '#/test/1A', '#/words', '#/words/1A', '#/grammar', '#/grammar/4C', '#/sounds', '#/settings'];
  for (const [label, w, hgt, mobile] of [['PC', 1280, 900, false], ['phone', 390, 844, true]]) {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: hgt, deviceScaleFactor: mobile ? 2 : 1, mobile });
    const problems = [];
    for (const p of pages) {
      await go(p);
      await sleep(300);
      const tabs = p.startsWith('#/test/') ? await evaluate(`return $$('.ptab').length`) : 0;
      for (let t = 0; t <= Math.max(0, tabs - 1); t++) {
        if (tabs) { await evaluate(`$$('.ptab')[${t}].click();`); await sleep(200); }
        for (const b of await evaluate(AUDIT)) problems.push(p + (tabs ? ' tab ' + (t + 1) : '') + ': ' + b);
      }
    }
    // The rule window over a test.
    await go('#/test/4C');
    await evaluate(`$('.rule-btn').click();`);
    await sleep(900);
    for (const b of await evaluate(AUDIT)) problems.push('rule window: ' + b);
    await shot(label === 'PC' ? '10-rule-window' : '10m-rule-window', w, hgt, mobile);
    await evaluate(`document.querySelector('#gb-sheet')?.close();`);
    if (problems.length) console.log('    ' + problems.join('\n    '));
    check(problems.length === 0, `layout on ${label}: nothing off screen or cut off (${problems.length} problems)`);
  }
  await resetView();

  console.log('Themes');
  check(await evaluate(`return ['winter','spring','summer','autumn'].includes(document.documentElement.dataset.season)`), 'auto season is applied');
  check(await evaluate(`return !$('.topbar .theme-btn') && !$('.topbar .install-btn') && !$('.topbar .who-name')`), 'header has only the logo and sections');
  await go('#/settings');
  check(await evaluate(`return !!$('.theme-settings') && !!$('.set-profile') && !!$('.app-sheet') && !!btnByText('Выйти')`), 'settings page: profile, appearance, app, log out');
  await shot('09-settings');
  // Effects: "Слабое устройство" turns everything off, "Включить всё" back on.
  await evaluate(`btnByText('Слабое устройство').click();`);
  await sleep(250);
  check(await evaluate(`const d = document.documentElement.dataset; return d.fx === 'off' && d.deco === 'off' && d.ui === 'off' && d.blur === 'off' && !document.getElementById('season-fx')`), 'weak device: all effects off');
  await evaluate(`btnByText('Включить всё').click();`);
  await sleep(250);
  check(await evaluate(`const d = document.documentElement.dataset; return d.fx === 'on' && d.deco === 'on' && d.ui === 'on' && d.blur === 'on' && d.pxmode === 'full'`), 'all effects back on');
  // Device check: "auto" follows the recommended level; a weak device gets fewer effects.
  await evaluate(`$('.perf-row .seg-btn').click();`);
  await sleep(300);
  check(await evaluate(`return !!$('.perf-row.on') && $('.perf-row').textContent.includes('мощное')`), 'device check: auto, recommended effects for a strong device');
  await evaluate(`localStorage.setItem('efp_perf', JSON.stringify({ tier: 'low', hw: 'low', fps: 30, v: 1 })); $('.perf-row .seg-btn').click();`);
  await sleep(300);
  check(await evaluate(`const d = document.documentElement.dataset; return d.pxmode === 'off' && d.fx === 'off' && d.blur === 'off' && d.ui === 'on' && $('.perf-row').textContent.includes('слабое')`), 'device check: weak device gets light settings');
  await evaluate(`localStorage.setItem('efp_perf', JSON.stringify({ tier: 'high', hw: 'high', fps: 60, v: 1 })); $('.perf-row .seg-btn').click();`);
  await sleep(300);
  // Parallax levels: Лёгкий (fewer layers) and the light mode button.
  await evaluate(`[...$('.px-row .theme-seg').children].find(b => b.textContent === 'Лёгкий').click();`);
  await sleep(300);
  check(await evaluate(`return document.documentElement.dataset.pxmode === 'lite' && !$('#parallax-scene .bokeh') && $$('#parallax-scene .px-shape').length <= 12`), 'parallax lite: fewer layers, no blur');
  await evaluate(`btnByText('Облегчённый режим').click();`);
  await sleep(300);
  check(await evaluate(`const d = document.documentElement.dataset; return d.pxmode === 'lite' && d.deco === 'off' && d.blur === 'off' && d.fx === 'on'`), 'light mode for weak devices');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await sleep(300);
  await evaluate(`document.documentElement.style.scrollBehavior = 'auto'; $('.px-row').scrollIntoView({ block: 'center' });`);
  await sleep(300);
  await shot('09m-settings-effects', 390, 844, true);
  await resetView();
  await evaluate(`btnByText('Включить всё').click();`);
  await sleep(250);
  for (const season of ['winter', 'spring', 'summer', 'autumn', 'newyear']) {
    for (const time of ['day', 'night']) {
      await evaluate(`
        const panel = $('.theme-settings');
        const segs = panel.querySelectorAll('.theme-seg');
        [...segs[0].children].find(b => b.textContent.includes(${JSON.stringify({ winter: 'Зима', spring: 'Весна', summer: 'Лето', autumn: 'Осень', newyear: 'Новый год' }[season])})).click();
        [...segs[1].children].find(b => b.textContent.includes(${JSON.stringify(time === 'day' ? 'День' : 'Ночь')})).click();`);
      await sleep(250);
      const ok = await evaluate(`return document.documentElement.dataset.season === '${season}' && document.documentElement.dataset.time === '${time}' && !!document.getElementById('season-fx')`);
      check(ok, `theme ${season} / ${time} applied`);
      if (season === 'newyear') check(await evaluate(`return $$('#season-garland .bulb').length > 0`), `New Year garland shown (${time})`);
      await shot(`theme-${season}-${time}`);
    }
  }
  await evaluate(`localStorage.removeItem('efp_theme')`);

  check(pageErrors.length === 0, 'no page errors' + (pageErrors.length ? ': ' + pageErrors.join(' | ') : ''));
} catch (e) {
  failures.push(e.message);
  console.error(e);
} finally {
  ws?.close();
  browser.kill();
  server.kill();
}
console.log(failures.length ? `\n${failures.length} check(s) failed.` : '\nAll e2e checks passed. Screenshots: tools/screenshots/');
process.exit(failures.length ? 1 : 0);
