# Contributing to Classbook

Thanks for helping. Classbook is a teacher-built tool, so changes should make a teacher's day simpler, not add settings they have to think about.

## Set up

You need Python 3 and a browser. There's nothing to install for the app itself.

```bash
python3 build.py              # builds dist/site and dist/preview.html
open dist/preview.html        # the offline preview: no accounts needed
```

To run the end-to-end checks:

```bash
pip install playwright && python -m playwright install chromium
python3 tests/smoke_test.py
```

## Code conventions

- **Plain JavaScript, no build step beyond `build.py`.** Don't add a framework or npm dependencies; schools need to be able to host this as static files.
- **Every edit goes through `commit(fn)`.** That's what makes undo and saving work. Read state with `course()` and `day()`.
- **Clicks use `data-act`.** Add `data-act="my-action"` to an element and an entry in `ACTIONS`, rather than adding new listeners.
- **Escape everything.** Use `esc()` for any text in a template, and `sanitize()` for rich text. If a new feature needs a new HTML attribute in sections, add it to the allow-list in `sanitize()`.
- **Dates are `YYYY-MM-DD` strings in local time.** Use `isoOf`, `parseISO` and `todayISO`; never `toISOString().slice(0, 10)`, which is UTC.
- **Storage goes through the store interface** (`store.js`). Any new course data must work in all three adapters (preview, Google Drive, Supabase). Since courses are stored as one JSON object, new fields usually just work.
- **Student data stays out.** Don't add anything that stores information about students outside the teacher's browser. Rosters are the model to follow.
- **Themes are CSS variables.** Use `var(--ink)`, `var(--accent)` and so on, not fixed colors, inside the agenda, present mode and student page.
- **Comment the why.** Each function has a one-line comment above it; keep that up for new code.

## Writing for teachers

Labels, buttons and messages should be plain and specific: "Shift days", not "Execute shift". Errors say what happened and what to do. Avoid jargon such as "sync token" or "payload" in the UI.

## Pull requests

1. Keep each pull request to one change.
2. Run `python3 build.py && python3 tests/smoke_test.py`.
3. For anything visual, include a screenshot. If it's in present mode, include one at 1280×720.
4. Update `docs/SETUP.md` if teachers would do something differently.
