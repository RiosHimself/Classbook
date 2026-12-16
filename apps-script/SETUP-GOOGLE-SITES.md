# Classbook on a Google Site

This version of Classbook runs on Google's own servers as an Apps Script web app, and you put it on a Google Site. There's no website to host, no Google Cloud project and no keys. It takes about 10 minutes, once.

- **You** (the teacher who sets it up) get the full Classbook editor. Your courses are saved in a **Classbook** folder in your Google Drive.
- **Everyone else at your school** sees the view-only student page for the courses you share. Students need to be signed in to their school Google account, which they usually are on school Chromebooks.

Each teacher sets up their own copy, so each teacher's courses stay in their own Drive.

## 1. Make your copy of the script (3 minutes)

**If a colleague shared their Classbook script with you:** open their link, click **Overview** (the ⓘ on the left), then **Make a copy** (the copy icon at the top right). Rename the copy *Classbook* and skip to step 2.

**Otherwise:**

1. Go to **script.google.com** and sign in with your **school** account. Click **New project**.
2. Click **Untitled project** at the top and rename it *Classbook*.
3. Click **Project Settings** (the gear on the left) and check **Show "appsscript.json" manifest file in editor**.
4. Click **Editor** (`< >` on the left).
5. Click **appsscript.json**, select everything in it, and replace it with the contents of `appsscript.json` from this folder.
6. Click **Code.gs**, select everything in it, and replace it with the contents of `Code.gs` from this folder.
7. Click **Save** (the disk icon).
8. **Approve Classbook's permissions.** In the toolbar, pick **authorize** in the function menu next to **Debug**, then click **Run**. When Google asks, choose your school account. If it says **"Google hasn't verified this app"**, click **Advanced → Go to Classbook (unsafe)**. Then click **Allow**. The log under the code should say *Classbook is set up for you@school…*. You're approving a script you made, which is why Google shows that warning.

   If you made a copy of a colleague's script, do this step too.

## 2. Turn it on (3 minutes)

1. Click **Deploy → New deployment**.
2. Next to **Select type**, click the gear and choose **Web app**.
3. Fill in:
   - **Description:** Classbook
   - **Execute as:** Me
   - **Who has access:** Anyone within *your school*
4. Click **Deploy**. If Google asks you to authorize again, do it the same way as in step 1.8.
5. Copy the **Web app URL**. It ends in `/exec`.

Classbook can see only the files it makes (not the rest of your Drive), read Slides decks you import, and read calendars you pick.

## 3. Open Classbook and add your course (2 minutes)

Open the Web app URL. You're signed in already, so there's no sign-in step. If you're signed in to more than one Google account in your browser, open it in a window where only your school account is signed in (an Incognito window works), so Google knows it's you.

- **Bring in your Google Slides agenda:** course menu → **Import from Google Slides**, then paste the deck's link.
- **Or** course menu → **Import course file**, or start with **New course**.

## 4. Put it on your Google Site (2 minutes)

1. Open your site in Google Sites.
2. **Insert → Embed → By URL**, paste the Web app URL, and click **Insert**.
3. Drag the box's corners so it fills the page, then click **Publish**.

On the site, you see the editor and students see the student page. If you share more than one course, students choose their class first.

**Presenting:** you can present from the site, but for a full screen open the Web app URL in its own tab.

## Day to day

- **Sharing.** Click **Share** on a course. **Show this course to students** turns it on or off for your site. The link there opens that course directly, for a Google Classroom post.
- **Changes reach students within about a minute.**
- **Your courses live in Drive.** They sync the same way as the Google Drive version of Classbook, with version history (course menu → **Sync and version history**). Don't rename or move the files in the Classbook folder by hand.
- **Co-teaching** isn't built into this version. Export the course (course menu → **Export → Course file**) and send it to your co-teacher to import into their own copy.

## Updates

Your script loads Classbook itself from the Classbook GitHub repository, so improvements arrive on their own within about 6 hours. You don't need to redeploy.

To stay on one version instead, add the app to your script: in the editor click **+ → HTML**, name the file `Classbook`, and paste in the contents of `Classbook.html` from this folder. Your script then uses that file and nothing from GitHub. To update it later, replace that file's contents.

## If something doesn't work

- **Students see "You need access" or a Google sign-in page.** Check that **Who has access** is set to everyone in your school, and that students are signed in to their school account. To change the setting: **Deploy → Manage deployments → ✏ → Who has access**.
- **"The Google Drive API (or Slides, or Calendar) isn't turned on".** In the editor, click **+** next to **Services** and add **Drive API**, **Google Slides API** and **Google Calendar API**. Save, then try again.
- **"Classbook couldn't open" or "Google Drive error 401".** Run **authorize** from the editor (step 1.8) and click **Allow**, then reload. Do the same after you paste a new version of Code.gs.
- **You see the student page instead of the editor.** Google didn't recognize you as the owner. This usually means you're signed in to several Google accounts; use an Incognito window with only your school account. The bottom of the "couldn't open" page shows which account Google saw.
- **The deploy dialog doesn't offer "Anyone within your school", or students are blocked.** Your district may limit Apps Script web apps. Ask your Google Workspace admin to let staff share Apps Script web apps with everyone in the school.
- **Students see a course you didn't mean to share.** Click **Share** on it and uncheck **Show this course to students**.
