# Changelog

## 1.0.0 (December 2026)

First public release.

- **Agendas:** days by unit, collapsible sections, teacher-only sections, drafts and scheduled days, rich text, pictures (with an optional credit line), code blocks and 16:9 slides.
- **Present mode:** fit-to-screen, Now marker, reveal one at a time, Focus mode, a clock, day navigation from the bottom toolbar, and keyboard and clicker shortcuts.
- **Classroom tools:**
  - A timer with synthesized sounds.
  - A bell schedule with a block countdown.
  - Bell chimes (including Westminster), a heads-up ding and a bell offset.
  - A name picker and group maker (rosters stay in the browser).
- **Calendar:**
  - Any number of school calendars per course, from .ics links or files or Google Calendar, with their no-school days combined.
  - A snow-day shift that skips weekends and holidays.
  - Day countdowns in school days and calendar days, with a full-screen view.
- **Standards:** built-in libraries (AP, Massachusetts, Common Core, ISTE, TSA), quick tagging with suggestions, and a coverage dashboard (overview, by standard, heatmap, over time, gaps, table) with unit and taught-so-far filters.
- **Sharing:** a view-only student link and QR code, links that can be turned off or replaced, and co-teachers.
- **Google:**
  - Import from Slides, including re-import that keeps your edits.
  - Export to Slides (styled), Docs, Sheets, CSV and print.
  - Drive backup.
- **Storage:** Google Drive (local-first sync, conflicts, version history) or Supabase.
- **Google Sites version:** Classbook as an Apps Script web app that runs as the teacher, embedded in a Google Site. Google handles sign-in, courses sync to the teacher's Drive, and everyone else at the school gets the student page. No hosting, Cloud project or keys.
- **Setup wizard:** a new site opens `setup.html`, which links to each Google Cloud or Supabase page, gives Copy buttons for the values to paste there, checks each value live, and downloads the site as a zip with `config.js` filled in.
- **Look:** 32 contrast-checked themes, 20 fonts, 400+ built-in icons, and every Simple Icons logo (3,400+), bundled so they work on filtered school networks, for section icons or inline in text.
