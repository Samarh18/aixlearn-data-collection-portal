# AIxLearn Data Collection Portal

**A research website of the LALD Lab at the Technion – Israel Institute of Technology.**

AIxLearn is a research study of how students use AI tools such as ChatGPT and Gemini in their studies. Students who take part register once, upload conversations they had with an AI tool while studying, and answer a short questionnaire. Each accepted upload earns a ticket in a prize draw of BuyMe vouchers. Researchers work in a separate dashboard.

## Notice to students and visitors

- **This repository is the source code of a research website. It is not the website itself, and nothing here lets you take part.**
- **Taking part is by invitation, for Technion students only.** The link to the portal comes from the research team. Sign-in requires a Technion email address, and the portal is not open to the public.
- **Please do not try to use, test or send data to the portal in any other way.** Uploads, sign-in attempts and registrations are recorded as research data and checked by the team. Entries made outside the study (test files, someone else's conversations, repeated or automated attempts) harm the research and may be removed.
- **The researcher dashboard is for the research team only.** Access is limited to named researchers and every sensitive action is logged.
- **This repository contains no participant data.** The code is published for transparency only. All names, addresses and conversations shown in the tests and examples are made up.
- Taking part is voluntary. A participant can withdraw from the study at any time from the portal, which deletes their data.

## About the study

- **Who:** the LALD Lab at the Technion (<https://roll.net.technion.ac.il/>).
- **Privacy in short:** a participant's name and ID are stored apart from their conversations. Researchers analyse conversations by a research code and do not see who wrote them. Conversations are never shared with lecturers or teaching staff.
- **Questions about the study, or trouble with the portal:** aixlearn.research@gmail.com

## For developers

The code is shared so the study's methods can be inspected. No licence for reuse is granted. Please write to the team before reusing any part of it.

**Stack:** a plain HTML/CSS/JavaScript front end (Hebrew, Arabic and English; the dashboard is English only) and an Azure Functions back end (TypeScript, Node 22) with PostgreSQL, Blob Storage for the files, Azure Communication Services for email, and Key Vault for secrets. `api/deploy.sh` publishes the site and the API.

### Run it on your own computer

Everything runs locally with made-up data, with no Azure account needed (PostgreSQL 16, Azurite and Azure Functions Core Tools are required):

```
cd api && npm install
./dev.sh               # website + API at http://localhost:8000; sign-in codes are printed in the terminal
bash test/run.sh       # the automated tests, on a throw-away database
```

Opened on its own (without `dev.sh`), `index.html` runs as a prototype on mock data and a reload resets everything.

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
