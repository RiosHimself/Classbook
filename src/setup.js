/* Classbook: setup wizard (setup.html).
   Walks one person through connecting a new Classbook site to Google Drive or Supabase, once for the whole school.
   It opens the right Google Cloud or Supabase page at each step, shows the values to paste there with Copy buttons,
   checks each value as soon as it's entered (format, then a live test against Google or Supabase), and finally hands
   back the whole site as a zip with config.js filled in, ready to drag onto Netlify.
   Nothing here is secret: config.js holds public IDs. Progress is kept in this browser (localStorage) so the person
   can leave for the Google or Supabase tab and come back. */
(function () {
  const KEY = 'classbook.setup.v1';
  const root = document.getElementById('setup');
  const ORIGIN = location.origin;
  const ONLINE = /^https?:$/.test(location.protocol) && ORIGIN !== 'null';
  const LOCAL = /^(localhost|127\.|\[::1\])/.test(location.hostname);
  const live = window.CLASSBOOK_CONFIG || {};

  let s = load();
  // Saved progress, or a fresh start.
  function load() { try { return Object.assign({ path: '', i: 0, done: {} }, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return { path: '', i: 0, done: {} }; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }

  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const proj = () => (s.projectId ? `?project=${encodeURIComponent(s.projectId)}` : '');
  const projAnd = () => (s.projectId ? `&project=${encodeURIComponent(s.projectId)}` : '');
  const sbRef = () => { const m = /^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/i.exec(s.sbUrl || ''); return m ? m[1] : '_'; };
  const sbPage = p => `https://supabase.com/dashboard/project/${sbRef()}/${p}`;

  /* ---------- small building blocks ---------- */
  const open = (href, label) => `<a class="go" href="${esc(href)}" target="_blank" rel="noopener">${esc(label)} <span aria-hidden="true">↗</span></a>`;
  const copy = (value, label) => `<div class="copy"><span class="copy-label">${esc(label)}</span><code>${esc(value)}</code><button type="button" data-copy="${esc(value)}">Copy</button></div>`;
  const field = (id, label, hint, ph) => `<label class="fld" for="f-${id}"><span>${label}</span>${hint ? `<small>${hint}</small>` : ''}<input id="f-${id}" data-f="${id}" value="${esc(s[id] || '')}" placeholder="${esc(ph || '')}" autocomplete="off" spellcheck="false"></label><div class="check" data-check="${id}" aria-live="polite"></div>`;
  const tick = (id, label) => `<label class="tick"><input type="checkbox" data-done="${id}" ${s.done[id] ? 'checked' : ''}><span>${label}</span></label>`;
  const steps = list => `<ol class="todo">${list.map(t => `<li>${t}</li>`).join('')}</ol>`;
  const note = (t, kind) => `<p class="note ${kind || ''}">${t}</p>`;

  /* ---------- checks: each returns { ok, msg } (ok: true, false, or null for "not yet") ---------- */
  const fmt = {
    projectId: v => !v ? { ok: null, msg: '' } : /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(v) ? { ok: true, msg: 'Looks right.' } : { ok: false, msg: 'A project ID is lowercase letters, numbers and dashes, like classbook-482913. It’s under the project name, not the name itself.' },
    clientId: v => !v ? { ok: null, msg: '' } : /^\d{6,}-[a-z0-9]+\.apps\.googleusercontent\.com$/.test(v) ? { ok: true, msg: `Looks right. Your project number (${v.split('-')[0]}) comes from this, so you don’t need to look it up.` } : { ok: false, msg: 'The Client ID starts with numbers and ends in .apps.googleusercontent.com. Copy it again from the client you just made (not the Client secret).' },
    apiKey: v => !v ? { ok: null, msg: '' } : /^AIza[0-9A-Za-z_-]{35}$/.test(v) ? { ok: true, msg: 'Checking it with Google…' } : { ok: false, msg: 'An API key starts with AIza and is 39 characters long. Copy it again with the copy button next to the key.' },
    sbUrl: v => !v ? { ok: null, msg: '' } : /^https:\/\/[a-z0-9]+\.supabase\.co\/?$/i.test(v) ? { ok: true, msg: 'Looks right.' } : { ok: false, msg: 'The Project URL looks like https://abcdefgh.supabase.co' },
    sbKey: v => !v ? { ok: null, msg: '' } : /^(eyJ[\w-]+\.[\w-]+\.[\w-]+|sb_publishable_[\w-]+)$/.test(v) ? { ok: true, msg: 'Checking it with Supabase…' } : /^sb_secret_|service_role/.test(v) ? { ok: false, msg: 'That’s the secret key. Use the anon public key (or Publishable key) instead, and keep the secret one private.' } : { ok: false, msg: 'Copy the anon public key (a long line starting with eyJ) or the Publishable key (starting with sb_publishable_).' }
  };
  const tidy = (id, v) => { v = (v || '').trim().replace(/^['"]|['"]$/g, ''); if (id === 'sbUrl') v = v.replace(/\/+$/, ''); return v; };

  // Asks Google whether the API key works from this site, with the Drive API turned on.
  async function testKey(k) {
    if (!ONLINE) return { ok: null, msg: 'This key will be checked once the site is online.' };
    try {
      const r = await fetch(`https://www.googleapis.com/drive/v3/files/classbook-setup-check?fields=id&key=${encodeURIComponent(k)}`);
      if (r.status === 404) return { ok: true, msg: 'Google accepted this key from this site.' };
      const j = await r.json().catch(() => ({})); const e = j.error || {};
      const why = JSON.stringify(e);
      if (/API_KEY_INVALID|API key not valid/i.test(why)) return { ok: false, msg: 'Google says this key isn’t valid. Copy it again from Credentials.' };
      if (/REFERRER|referer/i.test(why)) return { ok: false, msg: `The key’s website list doesn’t include this site yet. Add ${ORIGIN}/* under Website restrictions and save. Changes can take up to 5 minutes; then check again.` };
      if (/SERVICE_DISABLED|has not been used|is disabled/i.test(why)) return { ok: false, msg: 'The Google Drive API isn’t turned on in this project yet. Go back to “Turn on Google services”, then check again in a minute.' };
      if (/SERVICE_BLOCKED|blocked/i.test(why)) return { ok: false, msg: 'This key isn’t allowed to use the Google Drive API. Under API restrictions, tick Google Drive API and Google Picker API, then save.' };
      return { ok: false, msg: 'Google said: ' + (e.message || r.status) };
    } catch (err) { return { ok: false, msg: 'Couldn’t reach Google. Check your connection, or whether the school network blocks googleapis.com.' }; }
  }

  // Asks Supabase whether the URL and key work, sign-in settings are right, and the database code has been run.
  async function testSupabase() {
    const url = s.sbUrl, key = s.sbKey; if (!url || !key) return { ok: null, msg: '' };
    const h = { apikey: key, Authorization: 'Bearer ' + key };
    try {
      const a = await fetch(url + '/auth/v1/settings', { headers: h });
      if (a.status === 401 || a.status === 403) return { ok: false, msg: 'Supabase didn’t accept this key. Copy the anon public key again.' };
      const st = await a.json().catch(() => ({}));
      const r = await fetch(url + '/rest/v1/rpc/get_shared_course', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, h), body: JSON.stringify({ token: 'classbook-setup-check' }) });
      const out = { auth: st, db: r.ok };
      s.sbCheck = out; save();
      return { ok: true, msg: 'Supabase accepted these values.' };
    } catch (e) { return { ok: false, msg: 'Couldn’t reach that address. Check the Project URL, and that the project has finished setting up.' }; }
  }

  /* ---------- the steps ---------- */
  const DRIVE = [
    { id: 'project', title: 'Make a Google Cloud project', body: () => `
      ${note('Sign in with your <b>school</b> Google account. Then only people at your school can sign in to Classbook, and Google doesn’t need to review it.')}
      ${steps([`${open('https://console.cloud.google.com/projectcreate', 'Open “New project”')}`, 'Name it <b>Classbook</b> and click <b>Create</b>.', 'Under the name box Google shows a <b>Project ID</b>, like <code>classbook-482913</code>. Copy it here so the next buttons open the right project.'])}
      ${field('projectId', 'Project ID', 'Optional, but it saves you picking the project on every page.', 'classbook-482913')}`,
      ready: () => fmt.projectId(s.projectId).ok !== false },
    { id: 'apis', title: 'Turn on Google services', body: () => `
      ${steps([`${open(`https://console.cloud.google.com/flows/enableapi?apiid=drive.googleapis.com,picker.googleapis.com,slides.googleapis.com,calendar-json.googleapis.com${projAnd()}`, 'Turn on the four services')}`, 'Check that the project at the top is <b>Classbook</b>, then click <b>Next</b> and <b>Enable</b>.'])}
      ${note('This turns on Google Drive (where courses are kept), Google Picker (opening shared courses), Google Slides (importing and exporting decks) and Google Calendar (countdowns and snow days).', 'quiet')}
      ${tick('apis', 'Google says the four APIs are enabled')}`,
      ready: () => !!s.done.apis },
    { id: 'consent', title: 'Set up the sign-in screen', body: () => `
      ${steps([`${open(`https://console.cloud.google.com/auth/overview${proj()}`, 'Open Google Auth Platform')}` + ' and click <b>Get started</b>.',
        `App name <b>Classbook</b>, your email as the support email, Audience <b>Internal</b>. Click through to <b>Create</b>.`,
        `${open(`https://console.cloud.google.com/auth/scopes${proj()}`, 'Open Data access')}` + ' → <b>Add or remove scopes</b>. At the bottom, under <b>Manually add scopes</b>, paste these and click <b>Add to table</b>, then <b>Update</b> and <b>Save</b>:' + copy('https://www.googleapis.com/auth/drive.file\nhttps://www.googleapis.com/auth/presentations.readonly\nhttps://www.googleapis.com/auth/calendar.readonly', 'Scopes')])}
      ${note('These let Classbook use only the files it makes or you open, read Slides decks you import, and read a calendar you pick. It can’t see the rest of anyone’s Drive.', 'quiet')}
      ${tick('consent', 'The sign-in screen is saved with the three scopes')}`,
      ready: () => !!s.done.consent },
    { id: 'client', title: 'Make the sign-in client', body: () => `
      ${steps([`${open(`https://console.cloud.google.com/auth/clients/create${proj()}`, 'Open “Create client”')}`,
        'Application type <b>Web application</b>, name <b>Classbook</b>.',
        'Under <b>Authorized JavaScript origins</b>, click <b>Add URI</b> and paste your site’s address:' + copy(ORIGIN, 'Your site'),
        'Click <b>Create</b>, then copy the <b>Client ID</b> and paste it below.'])}
      ${field('clientId', 'Client ID', '', '1234567890-abc123.apps.googleusercontent.com')}`,
      ready: () => fmt.clientId(s.clientId).ok === true },
    { id: 'key', title: 'Make the student key', body: () => `
      ${note('Students don’t sign in, so their page reads the student copy of each course with an API key. The key is meant to be in a web page; limiting it to your site means it only works for Classbook.', 'quiet')}
      ${steps([`${open(`https://console.cloud.google.com/apis/credentials${proj()}`, 'Open Credentials')}` + ' → <b>Create credentials</b> → <b>API key</b>.',
        'Click <b>Edit API key</b> (or the key’s name). Under <b>Application restrictions</b> choose <b>Websites</b> and add:' + copy(ORIGIN + '/*', 'Website'),
        'Under <b>API restrictions</b> choose <b>Restrict key</b> and tick <b>Google Drive API</b> and <b>Google Picker API</b>. Click <b>Save</b>.',
        'Copy the key and paste it below. Classbook checks it with Google right away.'])}
      ${field('apiKey', 'API key', '', 'AIzaSy…')}
      <button type="button" class="ghost" data-recheck="apiKey">Check again</button>`,
      ready: () => fmt.apiKey(s.apiKey).ok === true },
    { id: 'signin', title: 'Try signing in', body: () => `
      <p>Sign in once here to make sure Google lets your site in. A Google window opens; choose your school account.</p>
      <button type="button" class="primary" data-act="trysignin">Sign in with Google</button>
      <div class="check" data-check="signin" aria-live="polite">${s.signedIn ? `<span class="ok">Signed in as ${esc(s.signedIn)}. Google sign-in works.</span>` : ''}</div>
      ${note('If Google shows <b>Error 400: origin_mismatch</b>, the address in the sign-in client doesn’t match this site exactly. Go back a step and check it (no slash at the end). New addresses can take up to 5 minutes to start working.', 'quiet')}`,
      ready: () => !!s.signedIn, skippable: true },
    { id: 'finish', title: 'Put your settings online', body: finish }
  ];

  const SUPA = [
    { id: 'sbproject', title: 'Make a Supabase project', body: () => `
      ${steps([`${open('https://supabase.com/dashboard/new', 'Open “New project”')}` + ' (sign up first if you need to; signing in with Google is fine).',
        'Name <b>classbook</b>. For the database password click <b>Generate a password</b> and save it somewhere safe; you won’t need it day to day.',
        'Pick the region closest to your school and click <b>Create new project</b>. Setting up takes about 2 minutes.',
        'Open <b>Project Settings → API Keys</b> (or <b>API</b>) and copy the <b>Project URL</b> and the <b>anon public</b> key (or <b>Publishable</b> key).'])}
      ${field('sbUrl', 'Project URL', '', 'https://abcdefgh.supabase.co')}
      ${field('sbKey', 'anon public key', 'Never the service_role or secret key.', 'eyJhbGciOi…')}`,
      ready: () => fmt.sbUrl(s.sbUrl).ok && fmt.sbKey(s.sbKey).ok && !(s.sbFail) },
    { id: 'sbsql', title: 'Set up the database', body: () => `
      ${steps([`Copy the setup code:<div class="copy"><span class="copy-label">Setup code</span><code>${SQL ? `${SQL.split('\n').length} lines, starting “${esc(SQL.split('\n').find(l => l.trim()).slice(0, 60))}”` : 'supabase/schema.sql'}</code><button type="button" data-copysql ${SQL ? '' : 'disabled'}>Copy</button></div>`, `${open(sbPage('sql/new'), 'Open the SQL Editor')}` + ', paste it, and click <b>Run</b>. You should see “Success. No rows returned.”'])}
      ${note('It makes the tables, the picture storage and the security rules. Students can only read the student copy of a course, through its link.', 'quiet')}
      <button type="button" class="ghost" data-act="sbtest">Check the database</button>
      <div class="check" data-check="sbdb" aria-live="polite">${s.sbCheck ? (s.sbCheck.db ? '<span class="ok">The database is set up.</span>' : '<span class="bad">The database isn’t set up yet. Run the code, then check again.</span>') : ''}</div>`,
      ready: () => !!(s.sbCheck && s.sbCheck.db) },
    { id: 'sbauth', title: 'Set up teacher sign-in', body: () => {
      const a = (s.sbCheck || {}).auth || {}; const email = (a.external || {}).email;
      return `
      ${steps([`${open(sbPage('auth/providers'), 'Open Sign In / Providers')}`, 'Make sure <b>Email</b> is on.', 'Turn <b>off</b> “Allow new users to sign up”, so only teachers you invite can sign in.',
        `${open(sbPage('auth/url-configuration'), 'Open URL Configuration')}` + '. Set <b>Site URL</b> to your site, add the same address under <b>Redirect URLs</b>, and save:' + copy(ORIGIN, 'Your site')])}
      <button type="button" class="ghost" data-act="sbtest">Check sign-in settings</button>
      <div class="check" data-check="sbauth" aria-live="polite">${s.sbCheck ? `${email === false ? '<span class="bad">Email sign-in is off. Turn it on.</span>' : '<span class="ok">Email sign-in is on.</span>'}<br>${a.disable_signup ? '<span class="ok">Only invited teachers can sign in.</span>' : '<span class="warn">Anyone with the address can still make a teacher account. Turn off “Allow new users to sign up”.</span>'}` : ''}</div>
      ${tick('sburl', 'I saved the Site URL and Redirect URL')}`; },
      ready: () => !!s.done.sburl },
    { id: 'sbinvite', title: 'Invite yourself', body: () => `
      ${steps([`${open(sbPage('auth/users'), 'Open Users')}` + ' → <b>Add user</b> → <b>Send invitation</b>, and enter your school email.', 'Don’t click the email yet. It works once your settings are online, in the next step.'])}
      ${tick('sbinvite', 'Invitation sent')}`,
      ready: () => !!s.done.sbinvite },
    { id: 'finish', title: 'Put your settings online', body: finish }
  ];

  let SQL = '';
  const flow = () => (s.path === 'supabase' ? SUPA : DRIVE);

  /* ---------- the last step: config.js and the ready-to-upload site ---------- */
  function configText() {
    const q = v => `'${String(v || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
    const drive = s.path !== 'supabase';
    return `/* Classbook settings, made by the setup wizard on ${new Date().toLocaleDateString()}.
   Nothing here is a secret: these values are meant to be in a web page. To change them, open setup.html on your site. */
window.CLASSBOOK_CONFIG = {
  // 'drive' = each teacher's own Google Drive; 'supabase' = a shared Supabase database.
  STORAGE: ${q(drive ? 'drive' : 'supabase')},

  // Google (Drive storage, Slides import and export, Drive backup)
  GOOGLE_CLIENT_ID: ${q(drive ? s.clientId : live.GOOGLE_CLIENT_ID)},
  GOOGLE_API_KEY: ${q(drive ? s.apiKey : live.GOOGLE_API_KEY)},
  GOOGLE_APP_ID: ${q(drive ? (s.clientId || '').split('-')[0] : live.GOOGLE_APP_ID)},

  // Supabase (only when STORAGE is 'supabase')
  SUPABASE_URL: ${q(drive ? live.SUPABASE_URL : s.sbUrl)},
  SUPABASE_ANON_KEY: ${q(drive ? live.SUPABASE_ANON_KEY : s.sbKey)}
};
`;
  }
  function finish() {
    return `
      <p>Your site is online, but it doesn’t know your settings yet. Download it with the settings filled in and upload it over the old one.</p>
      ${steps([`<button type="button" class="primary" data-act="zip">Download your site (classbook-site.zip)</button>`,
        `${open('https://app.netlify.com/', 'Open Netlify')}` + ' → your Classbook project → <b>Deploys</b>.',
        'Drag <b>classbook-site.zip</b> onto the box that says <b>Drag and drop your project output folder here</b>.'])}
      <div class="check" data-check="zip" aria-live="polite"></div>
      <div class="waiting" data-live>${liveMsg()}</div>
      <details class="alt"><summary>If Netlify won’t take the zip</summary>
        <p>Double-click the zip to unzip it, then drag the folder it makes onto the same box. Or download only the settings file and put it in your <code>site</code> folder in place of the old <code>config.js</code>, then drag the <code>site</code> folder:</p>
        <button type="button" class="ghost" data-act="config">Download config.js</button></details>
      ${s.path === 'supabase' ? note('Then open the invitation email and click its link. It signs you in to Classbook.') : ''}
      ${note('You only do this once. Other teachers at your school just open the site and sign in.', 'quiet')}`;
  }
  // Whether the settings on the live site match the ones entered here.
  const matches = c => (s.path === 'supabase' ? c.SUPABASE_URL === s.sbUrl && c.SUPABASE_ANON_KEY === s.sbKey && c.STORAGE === 'supabase' : c.GOOGLE_CLIENT_ID === s.clientId && c.GOOGLE_API_KEY === s.apiKey && c.STORAGE === 'drive');
  let liveOK = matches(live);
  const liveMsg = () => liveOK ? `<p class="ok big">Your settings are online.</p><a class="primary" href="./">Open Classbook</a>` : '<p class="quiet"><span class="spin" aria-hidden="true"></span> Waiting for the upload. This page notices on its own when your settings are online.</p>';
  // Checks every few seconds, on the finish step, whether the new config.js is live yet.
  async function pollLive() {
    if (liveOK || flow()[s.i].id !== 'finish' || !ONLINE) return;
    try {
      const t = await (await fetch('config.js?check=' + Date.now(), { cache: 'no-store' })).text();
      const w = {}; new Function('window', t)(w);
      if (matches(w.CLASSBOOK_CONFIG || {})) { liveOK = true; const el = root.querySelector('[data-live]'); if (el) el.innerHTML = liveMsg(); }
    } catch (e) {}
  }
  setInterval(pollLive, 5000);

  // Builds classbook-site.zip: every file of this site (from files.json), with the new config.js.
  async function buildZip() {
    const box = root.querySelector('[data-check=zip]'); box.innerHTML = '<span class="quiet"><span class="spin" aria-hidden="true"></span> Gathering the site’s files…</span>';
    try {
      const list = await (await fetch('files.json', { cache: 'no-store' })).json();
      const files = [];
      for (const name of list) {
        const data = name === 'config.js' ? new TextEncoder().encode(configText()) : new Uint8Array(await (await fetch(name, { cache: 'no-store' })).arrayBuffer());
        files.push({ name, data });
      }
      if (!list.includes('config.js')) files.push({ name: 'config.js', data: new TextEncoder().encode(configText()) });
      download(new Blob([zip(files)], { type: 'application/zip' }), 'classbook-site.zip');
      box.innerHTML = '<span class="ok">Downloaded classbook-site.zip. Now drag it onto Netlify.</span>';
    } catch (e) { box.innerHTML = `<span class="bad">Couldn’t gather the site’s files (${esc(e.message)}). Use “Download config.js” below instead.</span>`; }
  }
  function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }

  // A minimal zip writer (files stored without compression), enough for Netlify and every unzip tool.
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = d => { let c = 0xffffffff; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  function zip(files) {
    const parts = [], central = []; let off = 0;
    const now = new Date(), dt = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)), dd = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate());
    for (const f of files) {
      const name = new TextEncoder().encode(f.name), crc = crc32(f.data), n = f.data.length;
      const h = new DataView(new ArrayBuffer(30));
      [[0, 0x04034b50, 4], [4, 20, 2], [6, 0x0800, 2], [8, 0, 2], [10, dt, 2], [12, dd, 2], [14, crc, 4], [18, n, 4], [22, n, 4], [26, name.length, 2], [28, 0, 2]].forEach(([o, v, z]) => z === 4 ? h.setUint32(o, v, true) : h.setUint16(o, v, true));
      const c = new DataView(new ArrayBuffer(46));
      [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [8, 0x0800, 2], [10, 0, 2], [12, dt, 2], [14, dd, 2], [16, crc, 4], [20, n, 4], [24, n, 4], [28, name.length, 2], [30, 0, 2], [32, 0, 2], [34, 0, 2], [36, 0, 2], [38, 0, 4], [42, off, 4]].forEach(([o, v, z]) => z === 4 ? c.setUint32(o, v, true) : c.setUint16(o, v, true));
      parts.push(new Uint8Array(h.buffer), name, f.data); central.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + n;
    }
    const size = central.reduce((a, b) => a + b.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    [[0, 0x06054b50, 4], [4, 0, 2], [6, 0, 2], [8, files.length, 2], [10, files.length, 2], [12, size, 4], [16, off, 4], [20, 0, 2]].forEach(([o, v, z]) => z === 4 ? e.setUint32(o, v, true) : e.setUint16(o, v, true));
    return new Blob([...parts, ...central, new Uint8Array(e.buffer)]);
  }

  // Opens Google's sign-in window with the Client ID entered here, then reads the account's name.
  function trySignIn() {
    const box = root.querySelector('[data-check=signin]');
    const show = (cls, t) => { box.innerHTML = `<span class="${cls}">${t}</span>`; };
    show('quiet', 'Opening Google…');
    const go = () => {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: s.clientId, scope: 'https://www.googleapis.com/auth/drive.file',
        callback: async r => {
          if (r.error) { show('bad', r.error === 'access_denied' ? 'Google sign-in was cancelled or not allowed. If you used a personal account, try your school account.' : 'Google said: ' + esc(r.error_description || r.error)); return; }
          try {
            const u = await (await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', { headers: { Authorization: 'Bearer ' + r.access_token } })).json();
            s.signedIn = (u.user || {}).emailAddress || 'your account'; save(); render();
          } catch (e) { s.signedIn = 'your account'; save(); render(); }
        },
        error_callback: e => show('bad', e.type === 'popup_failed_to_open' ? 'The browser blocked Google’s window. Allow pop-ups for this site, then try again.' : 'The Google window closed before sign-in finished. If it showed an error, read the tip below.')
      });
      client.requestAccessToken({ prompt: '' });
    };
    if (window.google && google.accounts && google.accounts.oauth2) return go();
    const sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client';
    sc.onload = go; sc.onerror = () => show('bad', 'Couldn’t load Google sign-in. Check whether the school network blocks accounts.google.com.');
    document.head.appendChild(sc);
  }

  /* ---------- drawing ---------- */
  function welcome() {
    const configured = (live.STORAGE === 'supabase' ? live.SUPABASE_URL && live.SUPABASE_ANON_KEY : live.GOOGLE_CLIENT_ID);
    return `<section class="card welcome">
      <h1>Set up Classbook</h1>
      ${configured ? note(`This site is already set up (${live.STORAGE === 'supabase' ? 'Supabase' : 'Google Drive'}). Going through setup again replaces its settings. <a href="./">Open Classbook</a>`, 'warn') : ''}
      ${!ONLINE ? note('Put the site online first: go to <a href="https://app.netlify.com/drop" target="_blank" rel="noopener">app.netlify.com/drop</a>, drag the <b>site</b> folder onto the page, then open the address it gives you and add <b>/setup.html</b> to the end.', 'warn') : `<p class="where">Your site: <b>${esc(ORIGIN)}</b>${LOCAL ? ' <span class="quiet">(this computer only; put it on Netlify for a real address)</span>' : ''}</p>`}
      <p>You do this once for your whole school. It takes about 15 minutes. Each step opens the right page for you and checks what you paste. Your progress is saved, so you can come back.</p>
      <h2>Where should courses be kept?</h2>
      <div class="paths">
        <button type="button" class="path" data-path="drive" ${ONLINE ? '' : 'disabled'}><b>Google Drive</b><span>Recommended. Each teacher’s courses live in their own Drive. Teachers sign in with Google. Nothing to keep running.</span><small>Needs: a school Google account</small></button>
        <button type="button" class="path" data-path="supabase" ${ONLINE ? '' : 'disabled'}><b>Supabase</b><span>A free shared database. Teachers sign in with a link sent to their email.</span><small>Needs: a free Supabase account. The free project pauses after a week unused.</small></button>
      </div>
      <p class="quiet">Just looking? <a href="./?demo">Try Classbook without setting it up</a>; nothing is saved online.</p>
    </section>`;
  }

  function render() {
    if (!s.path) { root.innerHTML = welcome(); return; }
    const F = flow(); s.i = Math.max(0, Math.min(s.i, F.length - 1)); const st = F[s.i];
    const doneUpTo = i => F.slice(0, i).every(x => !x.ready || x.ready() || x.skippable);
    root.innerHTML = `
      <nav class="rail" aria-label="Setup steps">
        <p class="rail-head">${s.path === 'supabase' ? 'Supabase' : 'Google Drive'} setup</p>
        <ol>${F.map((x, i) => `<li><button type="button" data-goto="${i}" class="${i === s.i ? 'here' : ''} ${x.ready && x.ready() ? 'ok' : ''}" ${i === s.i ? 'aria-current="step"' : ''}><span class="dot" aria-hidden="true">${x.ready && x.ready() ? '✓' : i + 1}</span>${esc(x.title)}</button></li>`).join('')}</ol>
        <button type="button" class="link" data-act="restart">Start over or switch</button>
      </nav>
      <section class="card step">
        <p class="count">Step ${s.i + 1} of ${F.length}</p>
        <h1>${esc(st.title)}</h1>
        ${st.body()}
        <div class="nav">
          ${s.i ? '<button type="button" class="ghost" data-act="back">Back</button>' : '<span></span>'}
          ${st.id === 'finish' ? '' : `<button type="button" class="primary" data-act="next" ${st.ready && !st.ready() && !st.skippable ? 'aria-disabled="true"' : ''}>${st.ready && !st.ready() && st.skippable ? 'Skip for now' : 'Next'}</button>`}
        </div>
        ${!doneUpTo(s.i) && st.id === 'finish' ? note('Some earlier steps aren’t finished. You can still download, but Classbook may not work until they are.', 'warn') : ''}
      </section>`;
    // Re-show the result of each filled-in field.
    Object.keys(fmt).forEach(id => { if (root.querySelector(`[data-f=${id}]`) && s[id]) showCheck(id, s['chk_' + id] || fmt[id](s[id])); });
    const h = root.querySelector('.step h1'); if (h && render.focus) { h.setAttribute('tabindex', '-1'); h.focus(); render.focus = false; }
  }
  function showCheck(id, r) {
    const el = root.querySelector(`[data-check=${id}]`); if (!el) return;
    el.innerHTML = r.msg ? `<span class="${r.ok === true ? 'ok' : r.ok === false ? 'bad' : 'quiet'}">${esc(r.msg)}</span>` : '';
  }
  // Runs the format check, then the live check, for a field; then refreshes the Next button and step list.
  async function check(id) {
    const r = fmt[id](s[id]); delete s['chk_' + id]; showCheck(id, r);
    if (r.ok && id === 'apiKey') { const t = await testKey(s.apiKey); s.chk_apiKey = t; showCheck(id, t); }
    if (r.ok && (id === 'sbKey' || id === 'sbUrl') && fmt.sbUrl(s.sbUrl).ok && fmt.sbKey(s.sbKey).ok) {
      const t = await testSupabase(); s.sbFail = t.ok === false; s.chk_sbKey = t; showCheck('sbKey', t);
    }
    save(); refreshNav();
  }
  function refreshNav() {
    const F = flow(), st = F[s.i], b = root.querySelector('[data-act=next]');
    if (b) { const ready = !st.ready || st.ready(); b.setAttribute('aria-disabled', String(!ready && !st.skippable)); b.textContent = !ready && st.skippable ? 'Skip for now' : 'Next'; }
    root.querySelectorAll('[data-goto]').forEach(btn => { const x = F[+btn.dataset.goto]; const ok = x.ready && x.ready(); btn.classList.toggle('ok', !!ok); btn.querySelector('.dot').textContent = ok ? '✓' : +btn.dataset.goto + 1; });
  }

  /* ---------- events ---------- */
  let timer = 0;
  root.addEventListener('input', e => {
    const id = e.target.dataset.f; if (!id) return;
    s[id] = tidy(id, e.target.value); save();
    clearTimeout(timer); timer = setTimeout(() => check(id), 400);
  });
  root.addEventListener('change', e => { const d = e.target.dataset.done; if (d) { s.done[d] = e.target.checked; save(); refreshNav(); } });
  root.addEventListener('click', async e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.copy != null || t.hasAttribute('data-copysql')) {
      const v = t.hasAttribute('data-copysql') ? SQL : t.dataset.copy;
      try { await navigator.clipboard.writeText(v); } catch (err) { const ta = document.createElement('textarea'); ta.value = v; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
      t.textContent = 'Copied'; setTimeout(() => { t.textContent = 'Copy'; }, 1500); return;
    }
    if (t.dataset.path) { s.path = t.dataset.path; s.i = 0; save(); render.focus = true; render(); return; }
    if (t.dataset.goto) { s.i = +t.dataset.goto; save(); render.focus = true; render(); pollLive(); return; }
    if (t.dataset.recheck) { check(t.dataset.recheck); return; }
    const act = t.dataset.act;
    if (act === 'next') { const st = flow()[s.i]; if (st.ready && !st.ready() && !st.skippable) { const first = root.querySelector('.step input:not([type=checkbox])') || root.querySelector('.step [data-done]'); if (first) first.focus(); flash(); return; } s.i++; save(); render.focus = true; render(); pollLive(); }
    else if (act === 'back') { s.i--; save(); render.focus = true; render(); }
    else if (act === 'restart') { if (confirmRestart()) { s = { path: '', i: 0, done: {} }; save(); render(); } }
    else if (act === 'trysignin') trySignIn();
    else if (act === 'zip') buildZip();
    else if (act === 'config') download(new Blob([configText()], { type: 'text/javascript' }), 'config.js');
    else if (act === 'sbtest') { const r = await testSupabase(); if (r.ok === false) { s.sbCheck = null; save(); } render(); if (r.ok === false) { const el = root.querySelector('[data-check=sbdb],[data-check=sbauth]'); if (el) el.innerHTML = `<span class="bad">${esc(r.msg)}</span>`; } }
  });
  // Points at what's missing when Next is pressed too early.
  function flash() { const el = root.querySelector('.step .nav'); const m = document.createElement('p'); m.className = 'note warn'; m.textContent = 'Finish this step first: fill in the box or tick the checkbox when you’re done.'; const old = root.querySelector('.step .need'); if (old) old.remove(); m.classList.add('need'); el.before(m); }
  // Starting over keeps nothing; this asks inline instead of with a browser dialog.
  function confirmRestart() { return !s.path || confirmRestart.armed ? (confirmRestart.armed = false, true) : (confirmRestart.armed = true, (root.querySelector('[data-act=restart]').textContent = 'Click again to clear what you entered'), false); }

  // The Supabase setup code ships with the site as data/setup.sql.
  fetch('data/setup.sql').then(r => (r.ok ? r.text() : '')).then(t => { SQL = t || (window.CLASSBOOK_SETUP_SQL || ''); if (s.path === 'supabase') render(); }).catch(() => { SQL = window.CLASSBOOK_SETUP_SQL || ''; });
  render();
})();
