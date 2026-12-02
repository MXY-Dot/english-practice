# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A static student/teacher practice site for an Elementary English course (topics follow English File 4th Edition Elementary). There are 12 units with 3 lessons each (1A, 1B, 1C … 12C). **Each lesson is one test of 50 items**: 35 practice items + 10 grammar-theory items in a fixed mixed order, plus 5 short texts at positions 10, 20, 30, 40 and 50. Students answer and submit. Teachers review each item (override points, write a correction and a comment) and give a 2–5 grade or return the work. The UI text is Russian and the exercise text is English. The owner and users speak Russian.

Hosting target is **GitHub Pages**: no build step, no npm dependencies, plain ES modules loaded by the browser. Use only relative paths, because the site is served from `/<repo>/`.

## Commands

```bash
npm run serve      # static server on http://localhost:8080 (tools/serve.mjs)
npm test           # node:test unit tests for js/grading.js
npm run validate   # checks all content: 12 units × 3 lessons, 35/10/5 per lesson, texts at every 10th
                   # position, valid shapes, every answer key grades as 1
npm run check      # test + validate; run this after any content or grading change
npm run e2e        # headless Chrome/Edge via CDP, demo mode: opens all 36 tests, checks accounts and teacher–student assignment, then a full
                   # student → teacher → student flow; screenshots go to tools/screenshots/
```

Run a single test: `node --test --test-name-pattern="order" tools/grading.test.mjs`.

## Architecture

- `index.html` → `js/main.js`: hash router (`#/login`, `#/` = shelf of books from `data/books.js` for both roles (the next book is a card that only says «Скоро»), `#/book/<id>` = the book's units (student: with tiles, stats and statuses; teacher: only the topics, lessons open `#/preview/<code>`), `#/cabinet` = teacher's students, queue and journal (nav: Книги / Кабинет), `#/test/1A`, `#/review/<id>`, `#/student/<id>`, `#/preview/1A`) and all views. The test page shows 10 items per page. Views rebuild the DOM with the `h()` helper in `js/ui.js`. User text is always added as text nodes, never `innerHTML`. `h()` sets `--css-vars` with `setProperty`, which colors depend on (`--uc` = unit color, `--sc` = section color).
- `js/content.js`: `buildTest(lesson)` turns a lesson into the ordered 40 entries. Practice and theory items are shuffled with `seededShuffle(…, lesson.code)`, so the order is the same on every device, and texts are placed at every 10th position. Item ids are **stable per group**: `p1…p35`, `t1…t10`, `x1…x5`. Inserting or removing an item inside a group shifts the ids after it and breaks saved answers.
- `js/store.js`: one data API with two backends, chosen by `js/config.js`:
  - **Supabase** (when `SUPABASE_URL` and `SUPABASE_ANON_KEY` are set). The client is loaded from jsDelivr ESM. Security lives in `supabase/schema.sql`: RLS policies, an `is_teacher()` helper, and a trigger that stops students writing `review/grade/teacher_comment`. Roles are changed only from the SQL editor.
  - **localStorage demo mode** (keys `efp_users2`, `efp_subs2`, `efp_session2`), name + password (SHA-256 hashed).
  Any new store method must be added to **both** backends with the same return shape.
- One `submissions` row per (student, test code). Fields: `answers` (keyed by item id), `status` (`draft` → `submitted` → `graded`, or `returned` → back to the student), `review` (per item `{points, correction, comment}`), `grade`, `teacher_comment`. Voice recordings are stored inline as data URLs in `answers`.
- `js/grading.js` is pure (no DOM) and shared by the UI and the Node tools. `gradeItem` returns points from 0 to 1, or `null` for answered `speak` and `write` items, which the teacher grades (an empty one scores 0). A teacher override in `review[id].points` wins over the auto grade. `normalize()` ignores case, final punctuation and commas, and expands contractions (`isn't` = `is not`) unless the item has `strict: true`.
- `js/tasks.js` renders items in three modes: `do`, `review` and `result`. Click-based types (choice, stress, tf, reading, order) re-render their card on change so the selection shows at once. A choice whose question has `___` writes the chosen option into the blank. `/ʌ/`-style symbols in any text become 🔊 buttons (`richSounds` + `js/sounds.js`, which maps symbols to example words).
- `js/theme.js`: seasonal themes. It sets `<html data-season="winter|spring|summer|autumn|newyear" data-time="day|night">`. "Auto" picks the season from the date (newyear = 20 Dec – 14 Jan, with a light garland `#season-garland`) and night from 19:00 to 7:00, and is re-checked every 5 minutes. The setting is stored per device in localStorage (`efp_theme`). All colors in `css/style.css` must use the tokens (`--paper`, `--soft`, `--ink`, `--accent`…), never hard-coded `#fff`, or the night theme breaks. The decorative particles layer is `#season-fx` (with a `.fx-ground` strip). `data-fx="on|off"` turns animations of the seasonal card decorations off. Card decorations are pseudo-elements on `.card, .unit-card, .bank-tile, .lessons, .gb-card, .book-card` (winter/newyear snow caps `::after` + frost, newyear knitted scarves `::before`, spring sprig, summer sun, autumn leaf), with icicles under the top bar in winter. New Year adds a tree `#season-tree`; tapping it starts `js/fireworks.js` (canvas + Web Audio sound, imported only on tap).
- `js/audio.js`: phrases and dialogues play **pre-generated natural voices** from `audio/<key>.mp3` (key = `audioKey(say)` in `js/audiokey.js`, listed in `audio/manifest.json`). If a clip is missing, browser `speechSynthesis` is used. One playback at a time (a "session"): `pauseSpeaking`/`resumeSpeaking`/`seekSpeaking`; TTS is split into sentences and resumes from the current one. `audioBar` in `js/tasks.js` is the player (Слушать ↔ Пауза/Дальше, Медленно, Сначала, progress) and is also used for speak `model`. **Single words** try our own clip first, then a real recording from `api.dictionaryapi.dev` only if the user chose "Принять все" in the cookie window (`js/consent.js`, localStorage `efp_consent`), then TTS. After adding or changing any `say`, speak `model`, `odd` options or stress words, run `npm run voices` (Kokoro TTS, dev-only dependency; the first run downloads a ~90 MB model). It generates only missing clips and rewrites the manifest. Speaker voices are chosen in `tools/voices.mjs` (`castDialogue`): female/male British voices by speaker name.
- `js/banks.js`: reference pages for **students only** (a teacher's nav is only Книги / Кабинет). It is loaded with dynamic `import()` from main.js (idle time or on open), so its data is off the critical path. `#/words` = Vocabulary Bank flashcards (`data/bank/vocab.js`, one `english = русский` line per word) with Leitner spaced repetition in `js/srs.js` (localStorage `efp_srs_<userId>`, per device, not in the store). `#/grammar` = Grammar Bank (`data/bank/grammar.js`, one entry per lesson, also opened from a test with the "Правило" bottom sheet). `#/sounds` = Sound Bank built from `js/sounds.js`. Card and example audio uses `speakable()` from vocab.js, which `tools/voices.mjs` also uses, so run `npm run voices` after changing bank words. On a phone the sections are a bottom tab bar (`.topnav.tabbar`, rendered outside the header because the header's backdrop-filter breaks `position: fixed`); it hides on pages with `.sticky-bar`.
- Header = logo + sections only. Theme, app/offline, profile (gender), cookie settings and log out live on `#/settings` («Настройки», in the nav for both roles; `themeSettings()` in theme.js, `appSettings()` in pwa.js). The login page keeps its own theme and install buttons.
- Voice: `startRecording()` can pause/resume (time limit counts recorded time only) and gives `level()` for the live equalizer; `audioPill` and the listening `audioBar` draw a waveform (`waveformPeaks()`, decoded lazily when visible; text-based bars for TTS).
- Icons: Lucide paths inlined in `js/icons.js` (`icon(name)` → `<svg>`); add new icons there, no CDN.
- Test mode: `?test` in the URL forces the local store and seeds `TEST_ACCOUNTS` from `js/store.js` (teacher + two students already assigned), with one-tap login buttons. `?demo` forces the local store without seeding (e2e).
- PWA: `sw.js` (network-first for app files, cache-first for mp3/images, Supabase never cached). `PRECACHE` must list every module (validate checks it); bump `VERSION` when it changes. `js/pwa.js`: 📲 button (install prompt / iOS steps / "Скачать аудио" into cache `efp-media`) and `appReady()`, which hides the start-up loader inlined in `index.html` (`#preloader`, plus an inline script that sets `data-season/data-time` before first paint, mirroring `js/theme.js`). Icons come from `node tools/make-images.mjs` (transparent `icon-*.png` and `logo.png`, full-bleed `apple-touch-icon.png` and `icon-maskable-512.png`).
- `js/legal.js`: footer on every page (developer link, non-affiliation note for OUP) and the privacy policy `#/privacy`, open without login. Keep the policy true when adding data collection, analytics or third-party services.
- Teachers and students: a teacher registers with a teacher code (Supabase, `app_settings.teacher_code`) or name + password (demo), then "claims" students who have no teacher yet (`claim_student()` in SQL is atomic, so two teachers cannot claim the same student). A teacher sees and grades only their own students (RLS `is_my_student`). Recording uses `MediaRecorder` plus an optional `SpeechRecognition` transcript. Copyrighted book MP3s are deliberately not used or published.

## Unit content (`data/units/uNN.js`, registered in `data/units/index.js`)

```js
{ unit, title, color, topics, lessons: [
  { code: '1A', title, topics, practice: [35 items], theory: [10 items], texts: [5 items] }, … 3 lessons ] }
```

Write items with the helpers in `data/helpers.js` (`ch`, `lch`, `odd`, `gap`, `lgap`, `fix`, `tr`, `ord`, `mt`, `tf`, `st`, `sp`, `wr`, `rd`, `cloze`, `strict`). Wrap practice groups in `sec('grammar' | 'vocabulary' | 'pronunciation' | 'listening' | 'speaking' | 'writing', [...])`, which gives the colored tag. Theory items have no `sec`. Texts must be `rd`, `tf` (with text) or `cloze`, with at least 90 characters of text. Current practice mix per lesson: 12 grammar, 10 vocabulary, 5 pronunciation, 6 listening, 1 speaking, 1 writing. About 50% of items need typed answers (`gap`, `fix`, `tr`). Keep that share when adding content.

Item types: `choice` `{options, answer}`, `gap` `{text with ___, answer: [per gap: string | alternatives[]]}`, `fix` `{text, answer}`, `order` `{words, answer}` (chips can be phrases), `match` `{pairs}` (right sides unique), `tf` `{text?, statements: [[s, bool]]}`, `stress` `{word: [syllables], answer}`, `reading` `{title, text, questions}`, `speak` `{model}`, `write` `{minWords, hint}`. Any item can have `say` for an audio player.
