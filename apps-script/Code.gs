/**
 * Classbook for Google Sites: the server side of the Apps Script web app.
 *
 * Deploy as a web app that runs as you (the teacher) with access for everyone at your school, then put its address
 * on a Google Site with Insert → Embed → By URL. See SETUP-GOOGLE-SITES.md.
 *
 *  • You (the account that deployed it) get the full editor. Your courses are saved in a "Classbook" folder in your
 *    Google Drive, exactly like the Google Drive version of Classbook.
 *  • Everyone else at your school gets the view-only student page for the courses you share.
 *
 * The app itself (one HTML file) comes from this project's "Classbook" file if you added one, otherwise from the
 * Classbook repository on GitHub (APP_URL below), cached for 6 hours. Nothing else is fetched from outside Google.
 */
var APP_URL = 'https://raw.githubusercontent.com/RiosHimself/Classbook/main/apps-script/Classbook.html';
var LOGO_URL = 'https://raw.githubusercontent.com/RiosHimself/Classbook/main/data/simple-icons.json.gz';
var DRIVE = 'https://www.googleapis.com/drive/v3';

/** Serves the page: the app plus who's looking (teacher or student) and which course a link points to. */
function doGet(e) {
  try { return page_(e); }
  catch (err) { return problemPage_(err); }
}

function page_(e) {
  var p = (e && e.parameter) || {};
  var me = isTeacher_();
  var info = {
    role: me ? 'teacher' : 'student',
    email: me ? Session.getEffectiveUser().getEmail() : '',
    appUrl: ScriptApp.getService().getUrl(),
    share: /^[\w-]{10,}$/.test(p.s || '') ? p.s : '',
    day: /^[\w-]{1,40}$/.test(p.d || '') ? p.d : '',
    courses: me ? [] : listStudentCourses()
  };
  // (listStudentCourses throws if Drive refuses the teacher's credentials; doGet then shows what to do.)
  var html = appHtml_().replace('/*__CLASSBOOK_GAS__*/', 'window.CLASSBOOK_GAS = ' + JSON.stringify(info).replace(/</g, '\\u003c') + ';');
  return HtmlService.createHtmlOutput(html)
    .setTitle('Classbook')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** For the teacher's own browser only: a Google access token for Drive, Slides and Calendar (lasts about an hour). */
function getToken() {
  if (!isTeacher_()) throw new Error('Only the teacher who set up this Classbook can edit it.');
  return { token: ScriptApp.getOAuthToken(), exp: Date.now() + 50 * 60 * 1000 };
}

/** The courses students can see: student copies made by Classbook that are turned on ("anyone with the link"). */
function listStudentCourses() {
  var cache = CacheService.getScriptCache(), hit = cache.get('courses');
  if (hit) return JSON.parse(hit);
  var q = "appProperties has { key='classbook' and value='public' } and trashed=false";
  var r = drive_('/files?q=' + encodeURIComponent(q) + '&fields=' + encodeURIComponent('files(id,name,permissions(type,role))') + '&pageSize=100&orderBy=name');
  var list = (r.files || []).filter(isOn_).map(function (f) { return { id: f.id, title: String(f.name || 'Course').replace(/\s*\(student view\)\.json$/i, '') }; });
  cache.put('courses', JSON.stringify(list), 60);
  return list;
}

/** One course's student copy, as text. Only files Classbook made as student copies, and only while sharing is on. */
function getStudentCourse(id) {
  if (!/^[\w-]{10,}$/.test(String(id || ''))) return null;
  var cache = CacheService.getScriptCache(), key = 'c:' + id, hit = cache.get(key);
  if (hit) return hit === '-' ? null : hit;
  var meta;
  try { meta = drive_('/files/' + id + '?fields=' + encodeURIComponent('id,trashed,appProperties,permissions(type,role)')); }
  catch (err) { cache.put(key, '-', 30); return null; }
  if (meta.trashed || (meta.appProperties || {}).classbook !== 'public' || !isOn_(meta)) { cache.put(key, '-', 30); return null; }
  var text = drive_('/files/' + id + '?alt=media', true);
  if (text.length < 30000) cache.put(key, text, 45);
  return text;
}

/** The brand-logo set (Simple Icons), gzipped and base64-encoded, for the logo picker. Fetched by Google, not the student's network. */
function getLogoSet() {
  var r = UrlFetchApp.fetch(LOGO_URL, { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('Couldn’t load the logo set (' + r.getResponseCode() + ').');
  return Utilities.base64Encode(r.getContent());
}

/**
 * Run this once from the editor (pick "authorize" next to Debug, then click Run) after pasting or updating the code.
 * It makes Google ask for every permission Classbook needs, then checks that Drive answers. See the log below the code.
 */
function authorize() {
  var about = drive_('/about?fields=user(emailAddress)');
  Logger.log('Classbook is set up for ' + about.user.emailAddress + '. Google Drive answered, so you can open the web app now.');
  UrlFetchApp.fetch(LOGO_URL, { muteHttpExceptions: true });
  return about.user.emailAddress;
}

/* ---------- helpers (names ending in _ can't be called from the page) ---------- */

/** A plain page that says what went wrong and what to do, in place of Google's bare error. */
function problemPage_(err) {
  var msg = String((err && err.message) || err), you = '', owner = '';
  try { you = Session.getActiveUser().getEmail(); } catch (e) { /* not available */ }
  try { owner = Session.getEffectiveUser().getEmail(); } catch (e) { /* not available */ }
  var tips = [];
  if (/\b401\b|invalid authentication|authorization|permission/i.test(msg)) tips.push('The teacher who owns this Classbook needs to approve its permissions once: open the script at script.google.com, choose <b>authorize</b> in the function menu next to <b>Debug</b>, click <b>Run</b>, and click <b>Allow</b>. Then reload this page.');
  if (!you) tips.push('Google didn’t say which account you’re signed in with. If you’re signed in to more than one Google account, open this page in an Incognito window, or a browser profile with only your school account.');
  if (/Couldn’t load Classbook/.test(msg)) tips.push('The script couldn’t download the app from GitHub. Add the app to the script instead: in the editor click <b>+ → HTML</b>, name it <b>Classbook</b>, and paste in Classbook.html.');
  if (!tips.length) tips.push('Reload the page. If it keeps happening, send this message to the teacher who set up Classbook.');
  var esc = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var html = '<div style="font:16px/1.5 system-ui,sans-serif;max-width:640px;margin:48px auto;padding:0 20px;color:#1f2430">' +
    '<h1 style="font-size:24px">Classbook couldn’t open</h1>' + tips.map(function (t) { return '<p>' + t + '</p>'; }).join('') +
    '<p style="color:#5b6372;font-size:14px">Signed in as: ' + esc(you || 'unknown') + '<br>Classbook runs as: ' + esc(owner || 'unknown') + '<br>Details: ' + esc(msg.slice(0, 300)) + '</p></div>';
  return HtmlService.createHtmlOutput(html).setTitle('Classbook').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** True when the visitor is the account the web app runs as. Works for visitors in the same Google Workspace domain. */
function isTeacher_() {
  var a = Session.getActiveUser().getEmail(), b = Session.getEffectiveUser().getEmail();
  return !!a && a.toLowerCase() === String(b).toLowerCase();
}
function isOn_(f) { return (f.permissions || []).some(function (p) { return p.type === 'anyone'; }); }

/** A Drive API call as the teacher (drive.file: only files Classbook made). */
function drive_(path, raw) {
  var r = UrlFetchApp.fetch(DRIVE + path, { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  if (r.getResponseCode() >= 300) throw new Error('Google Drive error ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 200));
  return raw ? r.getContentText() : JSON.parse(r.getContentText());
}

/** The app's HTML: this project's "Classbook" file if there is one, otherwise the copy on GitHub (cached in pieces). */
function appHtml_() {
  try { return HtmlService.createHtmlOutputFromFile('Classbook').getContent(); } catch (e) { /* no local copy */ }
  var cache = CacheService.getScriptCache(), n = +(cache.get('app:n') || 0);
  if (n) {
    var parts = cache.getAll(Array.apply(null, Array(n)).map(function (_, i) { return 'app:' + i; }));
    var out = []; for (var i = 0; i < n; i++) { if (parts['app:' + i] == null) { out = null; break; } out.push(parts['app:' + i]); }
    if (out) return out.join('');
  }
  var r = UrlFetchApp.fetch(APP_URL, { muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('Couldn’t load Classbook from ' + APP_URL + ' (' + r.getResponseCode() + ').');
  var html = r.getContentText(), size = 30000, chunks = {};
  for (var k = 0; k * size < html.length; k++) chunks['app:' + k] = html.slice(k * size, (k + 1) * size);
  try { cache.putAll(chunks, 21600); cache.put('app:n', String(k), 21600); } catch (e) { /* too big to cache: fetch each time */ }
  return html;
}
