# Classbook

**A classroom agenda app that replaces the daily Google Slides agenda deck.** One page per class day, grouped by unit, with collapsible sections (Do Now, Today, notebook entries, objectives, assessments). Teachers edit and present; students open a view-only link with no sign-in.

Built by a high school teacher for AP Cybersecurity and Computer Science at a vocational health-careers school, and designed so any teacher can set it up for their own classes.

![Classbook editor](docs/screenshots/editor.png)

| Present mode | Countdown to a day | Student view |
| --- | --- | --- |
| ![Present mode with the bottom toolbar](docs/screenshots/present.png) | ![Full-screen countdown to Martin Luther King Jr. Day](docs/screenshots/countdown.png) | ![The view-only student page](docs/screenshots/student-view.png) |

## Why

A Google Slides agenda deck works until it reaches 80 slides: finding last Tuesday's notebook entry, keeping the footer and dates right, and sharing it with students without giving them edit access all get harder. Classbook keeps the same look, with one agenda per class day, and adds structure, sharing and classroom tools.

## Features

**Planning**
- Days grouped by unit, each with sections you can collapse, reorder, show to students or keep teacher-only
- Rich text, pictures (upload, paste, drag, link, with an optional credit line) with a size slider, code blocks, and free-form 16:9 slides
- Draft, published and scheduled days (scheduled days appear on the student page at a set time)
- Copy a day or a whole unit to another course; copy a course to next school year
- **Snow-day shift:** move every day from a date onward by N class days, skipping weekends and holidays
- Standards tagging with built-in libraries: AP (Cybersecurity, CSP, CSA, U.S. History, Literature), Massachusetts DLCS, CVTE Health Assisting and STE, Common Core ELA and Math, ISTE, and TSA. Includes suggested standards and a coverage dashboard with six views: overview, by standard, heatmap, over time, gaps and table

**Teaching**
- **Present mode:** the day fills the projector and shrinks to fit, with a "Now" marker, sections revealed one at a time, Focus mode, a clock, and day-to-day navigation
- Classroom timer with synthesized sounds
- Bell schedule with a block countdown and **bell chimes** (including Westminster), a heads-up ding, and an offset to match a school bell that runs a few seconds off
- **Day countdowns** to holidays or exams, counted in school days and calendar days, shown full screen with a week calendar or monthly bars
- **Name picker and group maker.** Rosters stay in the teacher's browser only
- **School calendars:** add several (district, school, US holidays) from .ics links or files or Google Calendar. No-school days are detected automatically and combined

**Sharing and Google**
- View-only student link and QR code, which can be turned off or replaced with a new link
- Co-teachers can edit the same course
- Import from Google Slides, including re-importing a growing deck without losing edits made in Classbook
- Export to Google Slides (with the theme's styling), Google Docs, Google Sheets, CSV, print, or a course file

**Look**
- 32 themes, each checked for contrast (text at least 12:1, links at least 6:1)
- 20 fonts, with text size and density controls
- 400+ built-in icons (education icons, app logos, emoji), plus every Simple Icons logo (3,400+), bundled so they work on networks that block outside sites, for section icons or inline in text

## Try it

- **No setup:** run `python3 build.py` and open `dist/preview.html` in a browser. The preview keeps everything in that browser and uses sample data in place of Google.
- **On a Google Site, no hosting:** follow [apps-script/SETUP-GOOGLE-SITES.md](apps-script/SETUP-GOOGLE-SITES.md). Each teacher pastes two files into a new Apps Script project, deploys it as a web app and embeds it in a Google Site, in about 10 minutes, with no Google Cloud project or keys.
- **For real use:** drag `dist/site` onto [Netlify Drop](https://app.netlify.com/drop) and open the address. A setup wizard opens and walks you through connecting Google or Supabase, checking each value as you paste it, then hands back the site with `config.js` filled in (see the [setup guide](docs/SETUP.md)). It takes about 15 minutes, and you pick where courses are stored:
  - **Google Drive (recommended):** each teacher's courses sync to their own Drive. No database, works offline.
  - **Supabase:** a free hosted Postgres database with email sign-in.

## Tech stack

| Layer | What it uses |
| --- | --- |
| App | Vanilla JavaScript (ES2020), HTML and CSS. No framework, no bundler, no npm |
| Build | One Python 3 script (`build.py`, standard library only) that makes a deployable static site and a single-file offline preview |
| Hosting | Any static host: Netlify, GitHub Pages, Cloudflare Pages, a school web server |
| Storage, option A | Google Drive API v3 with the `drive.file` scope: local-first (localStorage cache), synced to the teacher's Drive, with conflict detection and version history |
| Storage, option B | Supabase: Postgres with row-level security, magic-link auth, a storage bucket for pictures, and a `security definer` function that serves the student copy |
| Google sign-in | Google Identity Services token flow. Tokens live only in the tab's memory |
| Google APIs | Slides (import and export), Drive (storage, backups, exports), Picker (opening shared courses), Calendar (read-only school calendar) |
| Browser APIs | Web Audio (all sounds are synthesized, so there are no audio files), Fullscreen, CSS container queries (slides scale with their box), Clipboard and drag-and-drop for pictures |
| Libraries (CDN) | supabase-js v2, QRCode.js, highlight.js, Google Fonts |
| Bundled assets | Lucide icons (ISC); all 3,478 Simple Icons logos (CC0) in one gzip file, decompressed in the browser with `DecompressionStream` and loaded only when the logo picker opens |
| Apps Script | An optional exporter that turns a Slides agenda deck into a course file without the Google Cloud setup |
| Tests | Playwright (Python) end to end, against the preview and against stand-in Google and Supabase APIs |

About 6,400 lines of hand-written code. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how the pieces fit together.

```mermaid
flowchart LR
  T[Teacher's browser<br/>app.js] -->|store interface| S{Storage adapter}
  S -->|preview| L[(localStorage)]
  S -->|option A| D[(Teacher's Google Drive<br/>course file + student file)]
  S -->|option B| P[(Supabase<br/>Postgres + RLS)]
  T -->|read-only| G[Google Slides / Calendar]
  St[Student's browser<br/>view-only link] -->|API key, public file| D
  St -->|get_shared_course| P
```

## Project structure

```
src/            app source: app.js (UI), store.js and drivestore.js (storage), google.js, gdrive.js,
                gslides.js (Google), slides.js (slide editor), themes.js, styles.css, icons and standards data,
                setup.js and setup.css (the setup wizard, setup.html)
data/           made-up sample courses (seed.js) and the Simple Icons set (simple-icons.json.gz)
apps-script/    the Google Sites version: Code.gs, appsscript.json, Classbook.html (built) and its setup guide
tools/          update_simple_icons.py: refresh the bundled logos from github.com/simple-icons/simple-icons
supabase/       schema.sql (tables, row-level security, functions) and images.sql (picture storage)
import/         Apps Script exporter for Google Slides agenda decks
tests/          smoke_test.py (Playwright) and fixtures
docs/           setup guide, architecture, privacy notes, screenshots
build.py        builds dist/site (deploy this) and dist/preview.html (offline preview)
```

## Development

```bash
python3 build.py                                   # builds dist/site and dist/preview.html
open dist/preview.html                             # or double-click it
pip install playwright && python -m playwright install chromium
python3 tests/smoke_test.py                        # end-to-end checks against the preview
```

Edit files in `src/`, run `build.py`, and reload. See [CONTRIBUTING.md](CONTRIBUTING.md) for code conventions.

## Student privacy

Students never sign in, and Classbook stores nothing about them. The student link serves a copy of the course with drafts and teacher-only sections removed. Rosters for the name picker are kept only in the teacher's browser. Details for district reviewers are in [docs/PRIVACY.md](docs/PRIVACY.md).

## Credits

Icons from [Lucide](https://lucide.dev) (ISC) and [Simple Icons](https://simpleicons.org) (CC0). Logos belong to their owners. AP® is a registered trademark of College Board, which is not affiliated with this project. Full notices are in [NOTICE.md](NOTICE.md).
