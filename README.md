# AIxLearn

Website for collecting the conversations Technion students have with AI tools while studying. Built by the LALD Lab. Students register once and upload conversations as `.txt` files; researchers manage everything from a dashboard.

**Status: front-end prototype, backend in progress.** The website still runs on mock data: nothing is saved and a reload resets everything. The backend in `api/` has the database, sign-in and registration, and is not connected to the website or deployed yet.

## Run it

No build step and no dependencies. Open `index.html` in a browser, or serve the folder:

```
python3 -m http.server 8000
```

## Backend

Azure Functions (TypeScript, Node 22) with PostgreSQL. `api/test/run.sh` runs the tests with a temporary database and made-up data (run `npm install` in `api/` first). To try the website connected to the backend, run `./api/dev.sh` and open http://localhost:8000: data stays on your computer and sign-in codes are printed in the terminal. To run only the API, copy `api/local.settings.example.json` to `local.settings.json`, fill it in, load `api/db/schema.sql` and `seed.sql`, then `npm start`.

## Layout

```
index.html            page shell + the ordered list of scripts
api/                  backend: db/ (tables), src/functions/ (endpoints), src/lib/, test/
css/
  fonts.css           self-hosted IBM Plex (files in fonts/)
  tokens.css          colors, fonts, light/dark theme
  base.css            reset, typography, layout primitives
  layout.css          prototype strip, header band, language switch, sub-header
  forms.css           fields, invalid + shake states, checkboxes
  components.css      buttons, notes, chips, tickets, tables, toast, modal
  student.css         welcome, file section, how-to, withdrawal
  researcher.css      tabs, stats, bars, transcript, question editor
js/
  config.js           ADMINS, CONTACT, DEMO_CODE
  i18n/               he.js, ar.js, en.js (student text), labels.js (dropdown labels), core.js (t())
  data/               option lists, questions, small selectors
  mock/               MOCK DATA (courses, rounds, participants, submissions, samples)
  lib/                prompt.js (transcription prompt students paste into their AI tool; its markers must match validate.js), transcript.js (conversation rules, generated from api/src/lib/transcript.ts), validate.js (email + file checks), api.js (server calls), codes.js (sign-in code limits)
  ui/                 DOM helpers, icons, form helpers, copy-to-clipboard
  state.js            mutable app state
  student/            signin, register (+ profile edit), home (upload, submissions, withdrawal)
  researcher/         signin, dashboard shell, one file per tab, csv
  live.js             used only with the backend (LIVE in config.js)
  app.js              render() and language switching; loaded last
```

Everything is plain scripts sharing globals, so **the order of the `<script>` tags in `index.html` matters**. A new file goes in after the files it uses.

## Where to change things

| To change | Edit |
|---|---|
| Student-facing wording | `js/i18n/he.js`, `ar.js` **and** `en.js` |
| A dropdown's option labels | `js/i18n/labels.js` and the question's options in `js/data/questions.js` |
| The conversation file checks | `api/src/lib/transcript.ts`, then `npm run build` in `api/` (update `describeRules()` too) |
| The transcription prompt | `js/lib/prompt.js` (keep its markers in sync with `validate()`) |
| Colors / dark mode | `css/tokens.css` |
| A dashboard tab | its file in `js/researcher/` |
| Mock data | `js/mock/` (this folder goes away when the database arrives) |
