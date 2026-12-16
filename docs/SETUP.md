# Classbook setup guide

> **Working from the GitHub repository?** Run `python3 build.py` first. The `site` folder this guide talks about is `dist/site`. The wizard's zip already has your settings; if you build from source, put that `config.js` next to `build.py` so every build copies it into `dist/site` (`.gitignore` keeps it out of git). A ready-made `site` folder is also attached to each release.

Classbook is your class agenda app. Teachers sign in and edit; students open a link and only view. You set it up once, in one of two ways. Both use the same app.

| | **Google Drive** (recommended) | **Supabase** |
| --- | --- | --- |
| Where courses are kept | Each teacher's own Google Drive, in a **Classbook** folder | A free Supabase database |
| Teacher sign-in | Google account | An emailed sign-in link |
| Services to set up | Google Cloud (once) and Netlify | Supabase and Netlify |
| Works offline | Yes: edits are saved on the computer and sync later | No |
| Co-teachers | Shared through Google Drive | Invited in Supabase |
| Good to know | Google's permission lasts about an hour, so after that Classbook asks you to click **Reconnect** to keep syncing | The free project pauses after a week unused |

Setup takes about 15 minutes, once for the whole school. You don't need GitHub, coding tools or a text editor: a setup wizard walks you through it.

## Easiest: Classbook on a Google Site

No website to host and no Google Cloud setup: Classbook runs on Google's servers as an Apps Script web app, and you embed it in a Google Site. Each teacher sets up their own copy in about 10 minutes, and students view it on the site. Follow **apps-script/SETUP-GOOGLE-SITES.md**.

Use one of the setups below instead if you want co-teachers on the same course, offline editing, or students without school Google accounts.

## Quick setup with the wizard (recommended)

1. Go to **app.netlify.com/drop** and drag the whole **`site`** folder onto the page. (Netlify asks you to sign up or claim the site so it stays online; signing in with Google is fine.) In a few seconds you get an address like `https://random-name-123.netlify.app`. To make it nicer, open **Site configuration → Change site name**, for example `my-classbook`.
2. Open that address. Because the site isn't set up yet, the **setup wizard** opens on its own.
3. Pick **Google Drive** or **Supabase** and follow the steps. Each step:
   - opens the right Google Cloud or Supabase page in a new tab,
   - gives you **Copy** buttons for everything you need to paste there (your site's address is filled in for you),
   - checks what you paste back right away, with Google or Supabase, and says in plain words what to fix if something is off.
   Your progress is saved in the browser, so you can stop and come back.
4. At the end, click **Download your site**. You get `classbook-site.zip` with your settings already filled in. In Netlify, open your project → **Deploys** and drag the zip onto the upload box. The wizard notices when your settings are online and shows **Open Classbook**.

Other teachers at your school don't do any of this: they just open the address and sign in.

To check the settings later, or redo setup, open `setup.html` on your site (for example `https://my-classbook.netlify.app/setup.html`). To look around before setting anything up, add `?demo` to the address.

The two sections below are the same setup done by hand, step by step, if you'd rather not use the wizard or need to fix one setting.

- **Google Drive by hand:** **Setup A**.
- **Supabase by hand:** **Setup B**.

## What's in this folder

| Folder or file | What it's for |
| --- | --- |
| `site/` | The website. This is the folder you upload to Netlify. Upload all of it, including its `data` folder (that's where the brand logos are). |
| `apps-script/` | The Google Sites version: `Code.gs`, `appsscript.json`, the app as one file (`Classbook.html`) and its setup guide. |
| `site/setup.html` | The setup wizard. It opens by itself until the site is set up. |
| `site/config.js` | Where your settings go: where courses are kept and your Google or Supabase values. The wizard fills it in for you. |
| `supabase/` | Only for Setup B: sets up the database, its security rules and picture storage. |
| `import/export-deck-to-classbook.gs` | A script that turns another Google Slides agenda deck (such as another class's deck) into a file Classbook can import. |
| `source/` | The app's source code, for later changes. You can ignore it. |

---

## Setup A: Google Drive by hand (about 20 minutes)

Each teacher's courses are saved in their browser first, then synced to a **Classbook** folder in their own Google Drive. Students read a separate student copy of each course that Classbook keeps in that folder. It is shared as "Anyone with the link can view" and never contains drafts or teacher-only sections.

### A1. Make a Google Cloud project (5 minutes)

1. Go to **console.cloud.google.com** and sign in with your **school** Google account. Then only people at your school can sign in to Classbook, and Google doesn't need to review it.
2. Top bar → project picker → **New project**. Name it *Classbook* and click **Create**.
3. On the project's **Dashboard**, copy the **Project number** (digits only). You'll paste it in step A5.
4. **APIs & Services → Library**: enable **Google Drive API**, **Google Picker API**, **Google Slides API** and **Google Calendar API** (search each one and click **Enable**).

### A2. Set up sign-in (5 minutes)

1. Open **Google Auth Platform** (it may be called **OAuth consent screen**) and click **Get started**. App name *Classbook*, your email as support email, Audience **Internal**.
2. **Data access → Add or remove scopes**: add `.../auth/drive.file` (only files this app makes or opens), `.../auth/presentations.readonly` (read Slides decks to import) and `.../auth/calendar.readonly` (read a Google calendar for countdowns and the snow-day shift). Save.
3. **Clients → Create client** → **Web application**. Leave **Authorized JavaScript origins** for now; you'll add the site's address in step A6. Click **Create** and copy the **Client ID** (it ends in `.apps.googleusercontent.com`).

### A3. Make an API key (3 minutes)

Students don't sign in, so their page reads the student copy with an API key. The key is meant to be in a web page; restricting it means it only works for this.

1. **APIs & Services → Credentials → Create credentials → API key**. Copy it.
2. Click the key to edit it. Under **API restrictions**, choose **Restrict key** and tick **Google Drive API** and **Google Picker API**. You'll add the website restriction in step A6. Save.

### A4. Put the site online with Netlify (3 minutes)

1. Go to **app.netlify.com/drop** and sign up (signing in with Google is fine).
2. Drag the whole `site` folder onto the page. In a few seconds you get an address like `https://random-name-123.netlify.app`.
3. **Site configuration → Change site name** to make it nicer, such as `my-classbook`. Your address becomes `https://my-classbook.netlify.app`.

### A5. Fill in config.js (2 minutes)

Open `site/config.js` in a text editor (Notepad or TextEdit) and fill in the three Google values:

```js
  STORAGE: 'drive',
  GOOGLE_CLIENT_ID: '1234567890-abc.apps.googleusercontent.com',
  GOOGLE_API_KEY: 'AIzaSy...',
  GOOGLE_APP_ID: '1234567890',
```

Save, then drag the `site` folder onto Netlify again (your project → **Deploys**).

### A6. Tell Google your site's address (2 minutes)

1. **Google Auth Platform → Clients** → your client → **Authorized JavaScript origins** → add `https://my-classbook.netlify.app` (your address, no slash at the end). Save.
2. **Credentials** → your API key → **Application restrictions → Websites** → add `https://my-classbook.netlify.app/*`. Save.

Changes can take a few minutes to start working.

### A7. Sign in and load your agenda

Open your site, click **Sign in with Google**, then **Load the sample courses**. A **Classbook** folder appears in your Drive with two files for each course: the course (private to you) and its student view. Click **Share** to get the student link and QR code.

### Using Drive storage day to day

- **The sync button** next to "Saved" shows where things stand: **Synced to Drive**, **Saved here · syncing soon**, or **Offline**. Edits go to Drive a few seconds after you stop typing, and right away when you close the tab.
- **Reconnect.** Google's permission lasts about an hour, and a fresh tab starts without it. When the button says **Connect to Google Drive** or **Sync paused · Reconnect**, click it. Your edits are safe on the computer until then. If you edit on more than one computer, connect when you open Classbook so you get the latest copy first.
- **Changed in two places.** If a course was changed on another computer (or by a co-teacher) before this one synced, the button says **Changed in two places · Choose**. Keep this computer's version, use Drive's, or keep both.
- **Version history.** Course menu → **Sync and version history** lists earlier versions; click **Restore** on one (you can undo). Drive keeps recent versions for about 30 days, and Classbook keeps the first version of each day for good.
- **Student link.** It opens the student copy in your Drive. Turning the link off removes "Anyone with the link"; **Make a new link** makes a new student copy and deletes the old one. Scheduled days are in the student copy but stay hidden until their time, so they appear on time even if no one has Classbook open. Someone who digs into the file could see a scheduled day early; drafts and teacher-only sections are never in it.
- **Pictures** you add are saved in your Classbook folder as files anyone with the link can view, so students can see them.
- **Co-teachers.** In **Share**, add their school email. Google emails them. In their Classbook they choose **Open a course shared with me** (in the course menu or the ⋯ menu) and select both files for the course. After that it's in their list and syncs both ways. Only you can delete the course.
- **Signing out** removes the copy saved in that browser (your Drive copy stays). Classbook won't sign out while edits haven't synced.
- **Don't rename or move** the files in the Classbook folder by hand. Renaming the course in Classbook renames them for you.

---

## Setup B: Supabase by hand

### Step 1: Create a Supabase project (5 minutes)

1. Go to **supabase.com** and sign up (signing in with Google is fine).
2. Click **New project**.
   - **Name:** `classbook`
   - **Database password:** click **Generate a password** and save it somewhere safe. You won't need it day to day.
   - **Region:** the region closest to your school.
3. Click **Create new project** and wait about 2 minutes while it sets up.

### Step 2: Set up the database (2 minutes)

1. In the left menu, open **SQL Editor**.
2. Click **New query**.
3. Open `supabase/schema.sql` from this folder in a text editor (Notepad or TextEdit), select everything, copy, and paste it into the query box.
4. Click **Run**. You should see "Success. No rows returned."

This creates the tables, the storage for pictures, and the security rules. Students can only read the student-safe copy of a course, through its link, and only when that link is turned on. Teachers can only see courses they own or were added to.

### Step 3: Set up teacher sign-in (3 minutes)

Teachers sign in with a link sent to their email; there are no passwords to manage.

1. Open **Authentication** in the left menu, then **Sign In / Providers** (on some accounts it's under **Configuration**).
2. Make sure **Email** is turned on.
3. Turn **off** "Allow new users to sign up". Only people you invite can then sign in as teachers. You'll invite yourself in Step 7, once the site has its address.

### Step 4: Connect the site to Supabase (2 minutes)

1. In Supabase, open **Project Settings** (gear icon) → **API** (it may be called **Data API** or **API Keys**).
2. Find two values:
   - **Project URL**, which looks like `https://abcdefgh.supabase.co`
   - The **anon public** key, or **Publishable key** on newer accounts: a long line of text.
3. Open `site/config.js` in a text editor, change `STORAGE` to `'supabase'`, and paste the two values between the quotes:

```js
  STORAGE: 'supabase',
  SUPABASE_URL: 'https://abcdefgh.supabase.co',
  SUPABASE_ANON_KEY: 'paste-the-long-key-here',
```

4. Save the file.

The anon key is designed to be public. The database rules from Step 2 decide what it can do. Never paste the **service_role** or **secret** key here.

### Step 5: Put the site online with Netlify (3 minutes)

1. Go to **app.netlify.com** and sign up (Google sign-in is fine).
2. Click **Add new project** (or **Add new site**) → **Deploy manually**.
3. Drag the **`site` folder** from this package onto the upload area.
4. Netlify gives you an address like `https://cheerful-otter-123.netlify.app`. To change it, open **Project configuration** (or **Site configuration**) → **Change project name**, for example `my-classbook`, which gives `https://my-classbook.netlify.app`.

### Step 6: Tell Supabase your site's address (1 minute)

The sign-in email needs to know where to send you back.

1. In Supabase, open **Authentication → URL Configuration**.
2. Set **Site URL** to your Netlify address, such as `https://my-classbook.netlify.app`.
3. Under **Redirect URLs**, click **Add URL** and add the same address.
4. Save.

### Step 7: Sign in and load your agenda (2 minutes)

1. In Supabase, open **Authentication → Users** and click **Add user → Send invitation**. Enter your own school email.
2. Open the invitation email and click the link. It opens your Classbook site, signed in. You stay signed in on that browser; next time, open the site, enter your email and click **Email me a link**.
3. Click **Load the sample courses**. This adds a sample AP Cybersecurity course and an empty Computer Science course; delete them once you have your own.
4. Click **Share** to get the student link and QR code. Post the link once in Google Classroom; it always opens on today.

---

## Everyday use

- **New day** copies the last day's layout as a draft and carries over the objectives. Change **Draft** to **Published** when it's ready, or choose **Scheduled** to publish at a set time.
- **Copy to next class day** duplicates the day you're on.
- **Present** shows today full screen. **← →** go to the previous or next day, and clicking the date in the bottom bar (or **G**) lists every day to jump to; click the date again to close the list. **↑ ↓** move the "Now" marker, which students also see. **Space** or **Reveal** shows the next section that starts collapsed, and **Backspace** or **Hide** tucks it away again. A presentation clicker's buttons do the same. **T** starts a timer; **Esc** exits.
- **Bell chimes**: course menu → **Bell chimes**, or click the block countdown while presenting. Pick a chime for the end of each block (Westminster, a short Westminster, or one of the timer sounds), the volume, and an optional soft heads-up ding before the end (drag the slider or type minutes:seconds, such as 1:30). If the school's bells run a few seconds off, set **Match the school bell** to how many seconds late (positive) or early (negative) they ring, or press **Sync to the bell now** right when a bell rings; the chimes and the countdown, on the student page too, shift to match. Chimes follow the course's bell schedule and play only on a teacher's computer with Classbook open, never on the student page. Choose **Only while presenting** to keep the editor quiet, and **Mute chimes on this computer** if two computers in one room have Classbook open.
- **School calendars**: course menu → **School calendars**. Add as many calendars as you need, such as your district's, your school's own, and US holidays; their no-school days are combined. Add each one from an .ics address (a "subscribe" or "iCal" link from your district’s website), a downloaded .ics file, or **Add from Google Calendar**. Many district websites don't let other sites read their calendars directly; when that happens, Classbook gives you the link to download the file and add it that way. Each calendar gets its own card: **Refresh** (link) or **Sync now** (Google Calendar) brings in changes and keeps your no-school checkmarks, **Newer file** replaces a file calendar, and ✕ removes it. Open a card's list to check or uncheck the days with no school that Classbook guessed. Below the calendars, add other days off by hand and set the weekdays the course meets. You can use the same calendars for all your courses.
  - **Google Calendar** (needs Google sign-in): pick any calendar in your Google account, including your own, one shared with you, Google's "Holidays in the United States," or a district calendar you've subscribed to. To subscribe to a district .ics link, click **+** next to **Other calendars** in Google Calendar, choose **From URL**, and paste it. Google keeps it up to date, which also gets around district sites that block other websites. Classbook re-syncs Google calendars on its own when you open Day countdowns (if it's been 6 hours and you're signed in to Google). Classbook only reads calendars; it never changes them.
- **Shift days (snow day)**: course menu → **Shift days (snow day)**. Pick the first day to move and how many class days to move it (later or earlier). Every day from there on moves in order, skipping weekends, days the course doesn't meet and no-school days. It shows exactly what will move before you confirm, scheduled publish times move with their days, and you can undo it. It can also mark the lost day as no school. **Copy to next class day** skips no-school days too.
- **Day countdowns**: course menu → **Day countdowns**, or click the countdown in the present-mode toolbar. Add a date of your own, or search all your school calendars (for example "Martin Luther King") and click the event. The same holiday in two calendars is listed once. Each countdown shows school days and calendar days ("Both") unless you pick just one. School days are the days of school after today and before that day, skipping weekends and no-school days. While presenting, the bottom toolbar always has a **🗓 Countdown** button: with no countdowns yet, it opens Day countdowns so you can add one. After that, the button shows the name of the soonest checked countdown (the number of days only appears when you open it). Click it (or press **C**) to show the countdown big in the middle of the screen: a count-up number inside a ring that shrinks as the day gets closer, plus a calendar of the school days left (no-school days striped) or, for days more than about ten weeks away, bars of the school days left in each month. If you have several countdowns, switch between them with the buttons underneath or the ← → keys. Click anywhere or press **Esc** to hide it.
- **Names and groups**: the **Names** button in present mode (or **R**), or course menu → **Names and groups**. Paste each block's roster once. **Pick a name** picks at random, and can go through everyone once before repeating. **Make groups** makes groups of 2 to 6 from the students who are here. Tap names under **Absent today** to skip them for the day. It opens on the block that's in session, based on your bell schedule. Rosters are saved only in that browser on that computer: never in Google Drive, Supabase or the student page, so no student data is stored by Classbook.
- **Timer** (button or **T** in present mode): one-click presets from 1 to 20 minutes, or set minutes and seconds. Add a label like "Do Now", and pick a finishing sound (Chime, Bells, Marimba, Soft gong or none) and its volume. There's an optional soft ping at 1 minute left. While it runs: **P** pauses, **+** and **−** add or remove a minute, and clicking the timer pauses or dismisses it. If you leave present mode, the timer keeps running in a small box at the bottom right.
- **Focus** (button or **F** in present mode) fills the screen with just the "Now" section. The up and down arrows move to the next section and the focus follows.
- **Bell schedule** (course menu): enter each block's start and end times and school days. Present mode then shows "D Block · 12 min left" next to the clock, and it turns yellow at 5 minutes and red at 1. It can show on the student page too.
- **Slides**: Add section → Slide opens a 16:9 editor with text boxes, boxes, circles, lines, arrows, images from your computer, and any icon or logo. Drag to move, drag corners to resize, double-click text to type. Slides show in Edit, Student view and present mode, and Focus shows a slide full screen.
- **Copy a day or unit to another course**: a day's **⋯** menu has **Copy this day to another course**, and each unit in the sidebar has a **⋯** menu with **Copy this unit to another course**. Copies arrive as drafts.
- **Export**: course menu → **Export**. Choose this day, this unit, a date range or the whole course, and whether to include teacher-only sections, standards and drafts. Then pick a format:
  - **Google Doc**: a formatted agenda, good for a substitute
  - **Google Slides**: one slide per day, styled like the agenda. It uses the theme's background, fonts and colors, the date with the accent bar under it, and the unit, course and blocks line. Each section gets a colored bar down its left edge and an icon. Lesson codes like 3.4.1 are highlighted, and the "Agenda - unit, course, date" footer is included. Icons become emoji, because Google Slides can't place icons inside a table; an emoji you picked is used as is. Because the layout matches an agenda deck, you can import it back with Import from Google Slides.
  - **Google Sheet** or **CSV file**: one row per section
  - **Print or PDF**: a clean printable version; choose "Save as PDF" in the print window to make a PDF
  - **Course file**: the full backup format
  Google Doc, Google Slides and Google Sheet need Google sign-in and are saved in your Classbook folder in Drive. They use the same "files this app creates" permission as Drive backup.
- **Text size**: select words in a section and click **Size** on the formatting bar. Choose Small, Normal, Large, Extra large or Huge. With nothing selected, the whole line the cursor is on changes. Sizes scale with the theme's text size and with present mode.
- **Themes**: Clean is the default for new courses. Every theme is checked for readability as it's applied, including a custom accent color you pick. Body text is at least 12:1 against its background, secondary text and links at least 6:1. Decorative fonts are kept to the date heading, and background patterns stay out from behind the text.
- **Icons and logos**: click a section's icon to change it, or use **☺ Icon** in the text toolbar to put one in the text. The picker has education icons, common apps, emoji, and an **All brands** tab with every logo from Simple Icons (3,400+, such as Google Classroom, Kahoot, Python, Wireshark or Kali Linux) in its brand color. Searching from any tab includes the logos. The logos ship with Classbook (the `data` folder), so they work on school networks that block outside sites; the full set loads only when you open the picker. Each logo you use is saved with the course, so students' pages show it without loading the set. Some companies, such as Microsoft and Canva, asked Simple Icons to remove their logos, so those aren't available.
- **Assessment sections**: choose **Assessment** in Add section for quizzes, tests and exams. It has its own color and a clipboard-check icon. Imported sections labeled Assessment, Quiz, Test or Exam become Assessment sections.
- **Pictures**: click in a section and choose **🖼 Picture** on the formatting bar to upload one or add it by link. You can also drag a picture in from another browser tab, or paste a copied picture address. Add a **Credit** (the photographer, license or source page) and it shows in small type under the picture. You can also paste a picture (a screenshot, or one copied from a web page or doc) or drag one from your computer straight into a section. Click a picture to resize it with the slider (10% to 100% of the section's width) or the Small, Medium and Full width buttons. You can also put it on its own line or in line with the text, add a description for screen readers, or remove it. The Add a picture window has the same size and placement choices. Large photos are shrunk automatically before they're saved. When presenting, pictures shrink before text does, so words stay readable from the back row. Google Drive links work if the picture is shared as "Anyone with the link."
- **Standards**: in edit mode, every section has a **+ Standard** button. It opens a quick tagger that suggests standards from the section's own words. You can also type a code or a few words (for example `RST.9-10.3` or `network`) and press Enter to tag the top match. Anything you tag from a library is added to the course list on its own.
  - Built-in libraries:
    - AP Course and Exam Descriptions: AP Cybersecurity (fall 2026, topics, learning objectives and course skills), AP Computer Science Principles, AP Computer Science A (fall 2025), AP U.S. History (topics, historical thinking skills and themes) and AP English Literature and Composition (units, skills and big ideas). CSA, APUSH and Lit codes carry a prefix so they don't clash with AP Cybersecurity's.
    - Massachusetts: Digital Literacy and Computer Science (2016), CVTE Health Assisting (2023, written HA.1.1 and so on) and Science and Technology/Engineering (2016, high school).
    - Common Core: ELA and literacy for grades 9–12 and high school Math, in the official wording with the CCSS copyright notice.
    - ISTE Standards for Students, and TSA high school competitive events (events, not standards, for tagging days that prepare students for a competition).
    - Every library except Common Core uses the official codes with short summaries in our own words. Each one links to its official source; paste the official wording over a summary if you need it word for word.
  - **Show standards to students** (in Standards and coverage): along the bottom of the agenda, which lists each standard tagged that day once with its description in student view and when presenting; under each section; or not at all.
  - Course menu → **Standards and coverage**: the **Add from a library** tab lets you browse a library by strand or domain, filter by grade band, and add a whole group at once. You can also paste your own list on the **Course list** tab. The **Coverage report** is a dashboard. Along the top: the share of standards covered, how many tags and days, and how many aren't taught yet. Filter it to one unit, and choose **Whole plan** or **Taught so far** (days up to today). Cycle through six views with the tabs, the **‹ ›** buttons or the arrow keys:
    - **Overview**: a coverage ring, progress bars for each standard group (such as each AP unit), and the most-taught standards.
    - **By standard**: a bar for every standard, sorted by how often it's tagged or by code. Untaught standards show as striped, "Not yet".
    - **Heatmap**: standards down the side, units across the top, darker for more tagged sections.
    - **Over time**: a line for the share of standards covered so far, week by week, with bars for each week's tags and shaded units.
    - **Gaps**: standards not tagged yet, ones not tagged in the last six weeks, and ones only planned so far, each with a link to its day.
    - **Table**: every standard with its days, units and dates. Copy it into Google Sheets or download it as a .csv file.
- **Student view** shows exactly what the share link shows.
- **Theme** changes a course's colors and look. Each course keeps its own.
- The **⋯** menu next to a day has **Shift days (snow day)** (opens the snow-day shift starting from that day), **Print** and **Delete**.
- **Ctrl+Z** (Cmd+Z on a Mac) undoes the last change when you're not typing in a box.
- In the course menu: **Course settings and units**, **Copy course to next year**, **Download course file** (a backup) and **Import course file**.

## Adding a co-teacher

1. In Supabase: **Authentication → Users → Add user → Send invitation** with their email.
2. In Classbook: open the course, click **Share**, and add their email under **Co-teachers who can edit**.

## Google sign-in with Supabase (optional, about 10 minutes once)

With Setup A this is already done. With Setup B, it's optional:

Google sign-in turns on three things:
- **Import from Google Slides**: paste a deck link and get its agenda slides as days.
- **Google Drive backup**: a copy of each course in your Drive, kept up to date, with earlier versions you can restore.
- **Export to Google Doc and Google Sheet.**

Classbook asks Google for each permission only when a teacher uses the feature. It asks for read-only access to Slides, and for Drive access limited to files Classbook creates itself. It can't see the rest of your Drive.

It needs a Google "client ID", which tells Google which website is asking. You make one once, for your Classbook site.

1. Go to **console.cloud.google.com** and sign in. Use your school Google account if your school allows it, because then only people at your school can use the import, and Google doesn't need to review the app.
2. Create a project (top bar → project picker → **New project**), named something like *Classbook*.
3. **APIs & Services → Library**: search for **Google Slides API** and click **Enable**. Then do the same for **Google Drive API** and **Google Calendar API**.
4. Open **Google Auth Platform** (it may be called **OAuth consent screen**) and click **Get started**:
   - App name: *Classbook*. Support email: yours.
   - Audience: **Internal** if you're using a school account. With a personal account, choose **External**, leave it in **Testing**, and add each teacher's Google address under **Test users**.
5. **Data access → Add or remove scopes**: add `.../auth/presentations.readonly` (Google Slides, view only), `.../auth/drive.file` (only files this app creates) and `.../auth/calendar.readonly` (read a Google calendar). Save.
6. **Clients → Create client**: type **Web application**. Under **Authorized JavaScript origins**, add your site's address, such as `https://your-classbook.netlify.app`, with no slash at the end. Add your custom domain too if you have one. No redirect URI is needed. Click **Create**.
7. Copy the **Client ID**, which ends in `.apps.googleusercontent.com`, into `site/config.js`:

```js
  GOOGLE_CLIENT_ID: '1234567890-abc.apps.googleusercontent.com'
```

8. Upload the site to Netlify again (drag the `site` folder in).

If a teacher sees "This app is blocked" or "access denied," the school's Google admin restricts outside apps. Ask IT to allow the Classbook client ID under **Admin console → Security → API controls → App access control**. Until then, the Apps Script method below still works.

### Import from Google Slides

**What it imports.** Decks laid out like the AP Cybersecurity agenda work best: a two-column table with section names on the left, and a footer like "Agenda - U3 Securing Networks   AP Cybersecurity   12/11/2026   AB". Each of those slides becomes a day, and units come from the footer. Slides without that footer, such as activity instructions, are added to the day before them. For other decks, choose **Import one slide per school day instead** and pick a start date; table rows and text boxes become sections. You can import into a new course, or into the course you're in.

**Re-importing as the deck grows.** Import the same deck into the same course whenever you add slides. Classbook remembers what each imported day looked like, so it can tell your edits apart from the deck's:
- New slides become new days.
- Days you haven't changed in the deck are left alone, so edits you made in Classbook stay.
- Days you changed only in the deck are updated.
- Days that changed in both places are listed. Check each one to take the deck's version, or uncheck it to keep yours.

Updated days keep your standards tags, the pictures you added, and teacher-only notes. The button says exactly what will happen, such as "Add 1 day, update 2", and you can undo the import.

### Google Drive backup

(Setup B only. With Setup A your courses already live in Drive.) Course menu → **Google Drive backup** → check **Back up my courses to Google Drive automatically**. Classbook makes a **Classbook** folder in your Drive with one backup file for each course. About a minute after you stop editing, it updates that file, and Drive keeps the earlier versions.

- **To restore:** in the same window, click **Restore from Drive…**, pick a course and a version, and choose **A new course** or **Replace** the current one. Replacing keeps the course's student link, and you can undo it.
- **Reconnecting:** Google's permission lasts about an hour. When it runs out, the button next to "Saved" says **Drive backup paused · Reconnect**. Click it to sign in again and catch up.
- **What's in a backup:** each teacher's backups go to their own Drive. A backup holds the agenda text, settings and picture addresses. The pictures themselves stay in Supabase storage.

## Bringing in a deck without the Google setup

1. Open the deck in Google Slides.
2. **Extensions → Apps Script**. Delete what's in the editor, paste all of `import/export-deck-to-classbook.gs`, and click **Save**.
3. Choose **exportToClassbook** in the function menu at the top and click **Run**. Approve the permission prompt; the script only reads this deck and saves one file to your Drive.
4. A file named "*deck name* - Classbook.json" appears in your Drive. Download it.
5. In Classbook: course menu → **Import course file** → choose the file. Then pick a theme.

The script expects the same layout as the sample AP Cybersecurity deck: section labels in the left column of a table, and the "Agenda - Unit … Course … date … initials" footer. Slides without that footer, such as activity instructions, are attached to the day before them.

## Updating the site later

If you get a new version of the `site` folder, copy your `config.js` into it, then in Netlify open your project → **Deploys** and drag the folder onto the page. Your agendas live in Google Drive or Supabase, so they aren't affected.

## Good to know

- **Free plan limits (Setup B).** Supabase pauses a free project after about a week with no use, for example over summer break. Open the Supabase dashboard and click **Restore**. Your data is kept.
- **Sign-in emails.** Supabase's built-in email sends only a few messages per hour. You stay signed in, so this rarely matters, but if a link doesn't arrive, wait a bit and try again.
- **Two people editing the same course at the same moment.** With Supabase, the last save wins. With Google Drive, Classbook notices and asks which version to keep. Either way, co-teachers should avoid editing the same day at the same time.
- **Pictures (Setup B).** Uploaded and pasted pictures are stored in your Supabase project, in a folder for each course. Only that course's teachers can add them. Anyone with a picture's address can view it, because students see pictures without signing in. The addresses are random and only appear in your agenda, but don't upload anything private. Removing a picture from a section doesn't delete the stored file. The free Supabase plan includes 1 GB of storage, which holds thousands of classroom pictures at the sizes Classbook saves.
- **Set up before pictures were added?** Run `supabase/images.sql` once: SQL Editor → New query → paste it → Run. Until then, adding a picture shows a message pointing here.
- **School filters.** If students' Chromebooks block the site, ask IT to allow your `netlify.app` address (and, with Setup A, `www.googleapis.com`, which Chromebooks normally allow).
- **Google Drive limits (Setup A).** Google's free API allowance is far more than a school needs. A course file is small (a 60-day agenda is about 100 KB), so Drive space isn't a concern.
- **Icon credits.** Education icons come from Lucide (ISC license) and brand logos from Simple Icons (CC0), bundled with Classbook. The logos belong to their companies and are shown only to label links to their services; see the Simple Icons legal disclaimer at simpleicons.org. To get newer logos, run `tools/update_simple_icons.py` (in the source folder) and rebuild.
- **Student privacy.** Students never sign in, and nothing about them is stored. Display choices like text size are kept only in their own browser.
- **Not built yet** (from the plan): Google Classroom posting and translation/read-aloud.
