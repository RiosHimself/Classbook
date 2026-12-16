# How Classbook works

Classbook is a static web app: HTML, CSS and plain JavaScript that run in the browser, with no server code of its own. Data lives in one of three places (the browser, the teacher's Google Drive, or Supabase), and the app reaches it through a single storage interface. This document covers the moving parts, for anyone reading or changing the code.

## Files and load order

`build.py` puts the files in `src/` into one page, in this order. Each file defines a global that later files use.

| File | Global | What it does |
| --- | --- | --- |
| `icons.js` | `ClassbookIcons` | Icon data: Lucide outlines, Simple Icons logos, emoji groups |
| `standards-lib.js` | `ClassbookStandardsLib` | Built-in standards libraries (codes plus short summaries) |
| `themes.js` | `ClassbookThemes` | 32 theme presets, fonts, section types, and the contrast checks |
| `slides.js` | `ClassbookSlides` | The 16:9 slide section: renderer and editor |
| `google.js` | `ClassbookGoogle` | Google sign-in: one token per scope, kept in memory |
| `gdrive.js` | `ClassbookDrive` | Drive backups and exports (Docs, Sheets, Slides) |
| `gslides.js` | `ClassbookGoogleSlides` | Reads a Slides deck and turns it into units, days and sections |
| `gslides-sample.js` | sample data | Preview only: a saved deck and sample Google calendars |
| `drivestore.js` | `ClassbookDriveStore` | Storage option A: Google Drive |
| `store.js` | `ClassbookStore` | Picks a storage adapter; defines what students may see |
| `app.js` | (none) | The whole UI: editor, present mode, student page, every dialog |

The site also has a separate page, `setup.html` (`setup.js`, `setup.css`): the setup wizard. Until `config.js` has values for the chosen storage, a small script in `index.html` sends visitors there (except student links, `?s=`, and `?demo`). The wizard keeps its progress in `localStorage` (`classbook.setup.v1`) and checks values live:

- **API key:** a keyed request for a file that doesn't exist, `drive/v3/files/classbook-setup-check`. A 404 means the key works from this site; Google's error reasons tell apart an invalid key, a missing website restriction, a disabled API and a key limited to other APIs.
- **Client ID:** its format, then a real sign-in with the `drive.file` scope. The project number (`GOOGLE_APP_ID`) is the Client ID's numeric prefix, so it isn't asked for.
- **Supabase:** `/auth/v1/settings` (email sign-in on, sign-ups off) and a call to `get_shared_course`, which only exists once `schema.sql` has run. `build.py` ships `schema.sql` as `data/setup.sql` for the Copy button.

At the end it fetches every file listed in `files.json` (written by `build.py`), swaps in the new `config.js`, and builds an uncompressed zip in the browser for Netlify. It then polls `config.js` until the new values are live.

### The Google Sites version (`apps-script/`, `gas.js`)

`Code.gs` serves `Classbook.html` (built by `build.py`: the app in one file, without the logo set or outside scripts) as an Apps Script web app that runs as the teacher who deployed it. `doGet` puts `window.CLASSBOOK_GAS` on the page: the visitor's role (teacher when `Session.getActiveUser()` is the deploying account, otherwise student), the web app's address, and the courses students can see. `gas.js` then replaces `ClassbookGoogle` so that the teacher's browser gets access tokens from `getToken()` (`ScriptApp.getOAuthToken()`, refused for anyone else). Because of that, `drivestore.js`, the Slides import, Google Calendar and the exports run unchanged, with no sign-in window. Students never get a token. Their page calls `listStudentCourses()` and `getStudentCourse(id)`, which read only student copies that Classbook made and that are shared, with a short cache. `Code.gs` loads `Classbook.html` from the project if there's a file by that name, otherwise from this repository on GitHub, and fetches the logo set the same way, so the school's network never needs to reach anything but Google.

`app.js` is one function holding the app. Its sections are marked with `/* ---- name ---- */` headers, and its top comment lists them.

## Data model

A course is a plain JSON object. It is the same shape in every storage option and in exported course files.

```js
{
  id, title, subtitle, initials, blocks,              // "AP Cybersecurity", "D, F"
  theme: { preset, accent, headFont, density, ... },
  units: [{ id, code, title }],                       // { code: "U3", title: "Securing Networks" }
  days: [{
    id, unitId, date: "2026-12-11",
    status: "published" | "draft" | "scheduled", publishAt,
    now,                                              // id of the section marked "Now"
    importSig,                                        // fingerprint from the last Slides import
    sections: [{
      id, type, label, html, icon, open,              // type: donow, today, nb, assessment, slide, ...
      audience: "all" | "teacher",
      standards: ["1.1.A", ...], slide                // slide: only for type "slide"
    }]
  }],
  standards: [{ id, code, text, lib }],
  bells: [{ id, name, start: "08:05", end: "09:00", days: [1,2,3,4,5] }],
  bellOffset,                                         // seconds the school bell runs late (+) or early (-)
  chime: { sound, volume, warnSec, presentOnly },
  calendars: [{ id, name, url, source, loadedAt, events: [{ id, title, start, end, noSchool }] }],  // any number; no-school days combine
  offDays: [{ date, note }], meetDays: [1,2,3,4,5],
  countdowns: [{ id, title, date, mode: "school" | "calendar" | "both", show, createdAt }],
  logos: { kalilinux: ["Kali Linux", "557C94", "M12.778 5.943…"] }    // brand logos in use: title, color, SVG path
}
```

Dates are `YYYY-MM-DD` strings in local time, never UTC, so a day can't shift at 7 p.m.

**What students see** comes from `publicView(course)` in `store.js`: published and scheduled days only, without teacher-only or empty sections, plus display settings. It leaves out the calendar, chimes, countdowns and anything else that is only for the teacher. `visibleNow()` then hides scheduled days until their time, in the student's browser.

## Storage adapters

`app.js` calls one `store` object, whichever backend is set up:

```
kind, init, signIn, signOut, listCourses, saveCourse, deleteCourse,
getShare, setShareEnabled, regenerateShare, loadShared,
listEditors, addEditor, removeEditor, uploadImage, reset
```

`config.js` picks the adapter: `STORAGE: 'drive'` with a Google client ID, Supabase keys for Supabase, and nothing for the offline preview.

### Preview: `demoStore`
Everything is in `localStorage` under `classbook.demo.v1`. Pictures become data URLs. Sample data stands in for Google.

### Option A: Google Drive (`drivestore.js`)
- **Local-first.** Each Google account has its own cache in `localStorage`. Edits save there right away and go up to Drive about 15 seconds after the teacher stops typing, or at once when the tab is hidden or closed. The app keeps working offline.
- **Two files per course** in a `Classbook` folder, each tagged with `appProperties` so it can be found again:
  - `<title> (Classbook course).json`: private, the full course.
  - `<title> (student view).json`: the `publicView`, shared as "anyone with the link can view". The student link is `?s=<fileId>`, and the student page reads it with the site's API key, with no sign-in.
- **Scope:** `drive.file`, so Classbook can only see files it created or that the teacher opened with it. It can't see the rest of the teacher's Drive.
- **Conflicts:** before writing, the adapter checks the file's `headRevisionId`. If it changed since the last sync (another computer, or a co-teacher), the course is flagged and the teacher chooses which version to keep: this computer's, Drive's, or both.
- **Version history** comes from Drive's revisions. The first save of each day uses `keepRevisionForever` so old versions aren't pruned.
- **Co-teachers** get writer access to both files and open them once with the Google Picker. That grant is what lets `drive.file` see them.
- **Tokens** last about an hour and need a click to renew, because browsers block pop-ups otherwise. The sync button then shows "Reconnect".

### Option B: Supabase (`store.js`, `supabase/schema.sql`)
- `courses(id, owner, title, data jsonb, public_data jsonb, share_token, share_enabled, updated_at)` and `course_editors(course_id, email)`.
- Row-level security: teachers can read and edit courses they own or are listed on. Only owners can delete a course or change its editors.
- Students call `get_shared_course(token)`, a `security definer` function that returns only `public_data`, and only while sharing is on.
- Pictures go in a public `classbook-images` bucket under random names. Only signed-in teachers can add them.

## Rendering

- **Templates:** HTML is built with template strings. All user text goes through `esc()`. Rich text goes through `sanitize()`, an allow-list that keeps basic formatting, links, pictures and Classbook's own `data-` attributes, and drops scripts, styles and event handlers.
- **Saving and undo:** every change goes through `commit(fn)`, which takes a snapshot for undo, applies the change, schedules a save and re-renders.
- **Clicks:** one delegated listener handles them. An element names its action with `data-act="name"`, and `ACTIONS[name]` runs it.
- **Themes** are CSS variables. `themeStyle(theme)` returns them, and the agenda, present mode, student page, countdown spotlight and Slides export all read the same variables.

## Present mode

- The day is drawn on a 1600 × 900 "stage" scaled to the window (`fitStage`). If it doesn't fit, `fitRows` shrinks pictures first, then spacing, then text, a little at a time.
- The bottom toolbar holds day navigation, reveal and hide, Now, Focus, the timer, Names, the countdown and Exit.
- Keys: ← → change days, ↑ ↓ move Now, Space and Page Down reveal, Backspace and Page Up hide (so a presentation clicker works), T timer, F focus, R names, C countdown, G day list, Esc exit. Keys are ignored while a dialog is open or a text box has focus.
- **Countdown spotlight:**
  - A count-up number in a ring that shrinks as the day gets closer.
  - A week calendar for days up to about ten weeks away (no-school days striped), or monthly bars for days farther off.
  - The card is measured and scaled so it always fits above the toolbar.

## Time-based features

- **Bell schedule:** `bellStatus()` finds the current block, or the next one within 15 minutes, after applying the bell offset.
- **Chimes:** `checkChimes()` runs every second and plays each block's heads-up and end chime once per day. Sounds are synthesized with Web Audio; the Westminster Quarters is four phrases on E-major tubular-bell tones.
- **School days:** `offDates()` combines events marked "no school" from all of a course's calendars with days added by hand. (Courses saved before multiple calendars stored a single `calendar`; `calsOf()` reads it as a list of one, and it's converted on the next save.) The countdowns, the snow-day shift and "copy to next class day" all use it.
- **Calendars:**
  - `.ics` files are parsed in the browser: line unfolding, all-day and timed events, exclusive end dates, cancelled events.
  - Many district sites block cross-site reads (CORS). In that case the teacher can download the file, or subscribe to it in Google Calendar and sync from there.
  - Google Calendar is read with `calendar.readonly`.
  - A course can have any number of calendars (district, school, US holidays). Each one refreshes on its own, and the teacher's no-school choices are kept by event id when it does. Countdown search lists an event found in two calendars once.

## Brand logos (Simple Icons)

All 3,478 Simple Icons logos ship in `data/simple-icons.json.gz` (about 2 MB: slug, title, brand color and SVG path for each). The build copies it to the site as `data/simple-icons.bin` (plus an uncompressed `simple-icons.json` for browsers without `DecompressionStream`), and inlines it in the preview as base64. It loads only when the logo picker needs it.

A logo reference is `c:<slug>`, used the same way as the other icon references: section icons, `<i data-icon>` in text, and slide icons. Before a course is saved, `syncLogos()` stores the drawing data of every logo it uses in `course.logos`, and `publicView()` passes that along. The agenda, present mode and the student page therefore draw logos from the course itself, without the full set. `tools/update_simple_icons.py` rebuilds the bundle from a simple-icons npm package or GitHub checkout.

## Standards coverage dashboard

`covData()` counts tagged sections per standard after the filters (one unit, or days up to today). `covView()` draws one of six views as plain HTML and inline SVG, with no chart library: overview (ring + progress per standard group), bars, a standards × units heatmap, cumulative coverage by week, gaps, and the table. A standard's group comes from its library group (for example "Unit 3: Securing Networks"), or from the first part of its code.

## Google Slides import and export

- **Import** (`gslides.js`): agenda decks are matched by their `Agenda - <unit> <course> <date> <initials>` footer.
  - Section labels in the left column are paired with contents on the right by vertical position. A dynamic-programming alignment handles rows that don't line up exactly.
  - Each imported day stores a fingerprint (`importSig`). On re-import, a day changed only in the deck is updated, a day changed only in Classbook is kept, and a day changed in both is listed for the teacher to decide.
- **Export** (`gdrive.js`): creates a presentation, then sends `batchUpdate` requests in chunks. Each slide gets the theme's background and fonts, a table with colored section borders, icons, highlighted lesson codes and the same footer, so an exported deck can be imported again.

## Google permissions

| Scope | Used for | When it's asked |
| --- | --- | --- |
| `drive.file` | Storage option A, backups, exports | Sign-in (option A), or the first backup or export |
| `presentations.readonly` | Import from Google Slides | First import |
| `calendar.readonly` | Sync a school calendar from Google Calendar | First calendar sync |

Each scope is asked for only when its feature is first used. In Drive mode, the student page uses an API key restricted to the Drive and Picker APIs and to the site's address.

## Testing

`tests/smoke_test.py` drives the built preview in headless Chromium: editing, the school calendar, countdown math, present mode, the name picker and the student view. During development, the Drive and Supabase adapters were also tested against stand-in Google and Supabase APIs (sign-in, sync, conflicts, offline, token expiry, co-teachers, sharing). Those harnesses aren't in this repository yet.
