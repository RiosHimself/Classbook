# Privacy and data: notes for schools

Classbook is designed so that it never handles student data. This page is for teachers, IT staff and anyone reviewing the app for a district.

## Students

- Students **never sign in** and have no accounts.
- The student link opens a **view-only copy** of a course: published and scheduled days only, with drafts and teacher-only sections removed. Scheduled days stay hidden until their publish time.
- Display choices a student makes, such as text size or contrast, are kept only in that student's browser.
- Classbook has no analytics, ads or tracking scripts.

## What teachers store, and where

| Data | Where it lives |
| --- | --- |
| Agendas, units, sections, themes, standards tags, bell schedule, countdowns, school calendar | The storage the school chose: the teacher's own Google Drive (option A) or the school's Supabase project (option B) |
| Pictures added to sections | Option A: the teacher's Drive, shared as "anyone with the link". Option B: a Supabase bucket with random file names |
| **Rosters** for the name picker and group maker | **Only that teacher's browser on that computer** (`localStorage`). Never synced, never uploaded, never on the student page |
| Google sign-in tokens | Only in the open tab's memory. They expire after about an hour and are never saved |

Anything a teacher types into an agenda becomes visible to anyone with the student link (except teacher-only sections and drafts), so teachers shouldn't put student names or grades in published sections.

## Google permissions

Classbook asks Google for the narrowest permission each feature needs, at the moment it's first used:

- **Drive** (`drive.file`): only files Classbook creates or the teacher opens with it, not the rest of their Drive.
- **Slides** (`presentations.readonly`): read a deck to import it. Classbook never changes the deck.
- **Calendar** (`calendar.readonly`): read a school calendar. Classbook never changes it.

If the school's Google Cloud project is set to **Internal**, only accounts in the school's Google Workspace domain can sign in.

## Third-party services the page loads

| Service | Why it's loaded |
| --- | --- |
| Google Fonts | Theme fonts |
| cdnjs (QRCode.js, highlight.js) | QR codes for the student link, and colors for code blocks |
| jsDelivr (supabase-js) | Supabase connection |
| Google Identity Services, Google APIs | Only when Google features are used |

None of them receive agenda content, except Google or Supabase as the chosen storage. Icons and brand logos are bundled with Classbook and make no outside requests.
