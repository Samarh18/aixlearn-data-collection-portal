# AIxLearn Data Collection Portal

## About the study

**Who:** the LALD Lab at the Technion (<https://roll.net.technion.ac.il/>).

AIxLearn is a research study of how students use AI tools such as ChatGPT and Gemini in their studies. Students who take part register once, upload conversations they had with an AI tool while studying, and answer a short questionnaire. Each accepted upload earns a ticket in a prize draw of BuyMe vouchers. Researchers work in a separate dashboard.

**Questions about the study, or trouble with the portal:** aixlearn.research@gmail.com


## Notice to students and visitors

- **Taking part is by invitation, for Technion students only.** The link to the portal comes from the research team. Sign-in requires a Technion email address, and the portal is not open to the public.
- **Please do not try to use, test or send data to the portal in any other way.** Uploads, sign-in attempts and registrations are recorded as research data and checked by the team. Entries made outside the study (test files, someone else's conversations, repeated or automated attempts) harm the research and may be removed.
- **The researcher dashboard is for the research team only.** Access is limited to named researchers and every sensitive action is logged.
- Taking part is voluntary. A participant can withdraw from the study at any time from the portal, which deletes their data.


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


