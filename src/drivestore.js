/* Classbook: Google Drive storage mode (no database).
   Courses live in this browser first, so the app works offline and opens instantly, and sync to a "Classbook"
   folder in the teacher's Google Drive. Each course has two files there:
     • the course file (private; co-teachers get edit access to it), and
     • a student file: the student-safe copy (no drafts, teacher notes or not-yet-published days), shared as
       "Anyone with the link can view". The student page reads it with the site's Google API key.
   Classbook uses the "drive.file" permission, so it only sees files it created or that a teacher opened with it. */
window.ClassbookDriveStore = function (cfg, publicView, visibleNow) {
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const API = 'https://www.googleapis.com/drive/v3', UP = 'https://www.googleapis.com/upload/drive/v3';
  const G = () => window.ClassbookGoogle;
  const GAS = window.ClassbookGas; // set when Classbook runs as a Google Apps Script web app (see gas.js)
  const LAST = 'classbook.drive.account', cacheKey = email => 'classbook.drive.cache.v1:' + email;
  const clone = o => JSON.parse(JSON.stringify(o));
  const q = s => encodeURIComponent(s);
  let account = null, cache = null, folderId = null;
  let status = 'ok', statusMsg = '', pushTimer = null, pushing = false;
  const listeners = { change: [], status: [] };
  const emit = (k, v) => listeners[k].forEach(f => { try { f(v); } catch (e) { /* listener error */ } });
  const setStatus = (s, msg) => { status = s; statusMsg = msg || ''; emit('status', { status, msg: statusMsg, pending: pendingCount(), conflicts: conflicts() }); };
  const pendingCount = () => cache ? Object.values(cache.courses).filter(x => x.meta.dirty || x.meta.pubDirty).length : 0;
  const conflicts = () => cache ? Object.values(cache.courses).filter(x => x.meta.conflict).map(x => ({ id: x.data.id, title: x.data.title, remoteTime: x.meta.conflict.time })) : [];

  /* ---------- local cache (one per Google account) ---------- */
  function load(email) { try { cache = JSON.parse(localStorage.getItem(cacheKey(email)) || 'null'); } catch (e) { cache = null; } if (!cache) cache = { courses: {}, order: [] }; }
  function persist() { if (!account) return; try { localStorage.setItem(cacheKey(account.email), JSON.stringify(cache)); } catch (e) { setStatus('error', 'This browser’s storage is full. Your latest edits are synced to Drive only while this tab stays open.'); } }

  /* ---------- Drive calls ---------- */
  async function call(url, opts = {}, interactive) {
    if (!navigator.onLine) { const e = new Error('offline'); e.code = 'offline'; throw e; }
    const token = interactive ? await G().getToken(SCOPE) : G().tokenNow(SCOPE);
    if (!token) { const e = new Error('Google Drive needs you to reconnect.'); e.code = 'reconnect'; throw e; }
    let r;
    try { r = await fetch(url, Object.assign({}, opts, { headers: Object.assign({ Authorization: 'Bearer ' + token }, opts.headers || {}) })); }
    catch (err) { const e = new Error('offline'); e.code = 'offline'; throw e; }
    if (r.ok) return r.status === 204 ? null : (opts.raw ? r.text() : r.json());
    let msg = ''; try { msg = ((await r.json()).error || {}).message || ''; } catch (e) { /* not JSON */ }
    const e = new Error(msg || 'Google Drive error ' + r.status); e.status = r.status;
    if (r.status === 401) { G().forget(SCOPE); e.code = 'reconnect'; e.message = 'Google Drive needs you to reconnect.'; }
    if (r.status === 404) e.code = 'missing';
    if (r.status === 403 && /has not been used|is disabled/i.test(msg)) e.message = 'The Google Drive API isn’t turned on for this Classbook’s Google Cloud project (see the setup guide).';
    if (r.status === 403 && /storage quota/i.test(msg)) e.message = 'Your Google Drive is full, so Classbook can’t sync.';
    throw e;
  }
  function multipart(meta, body, type) {
    const b = 'cb' + Math.random().toString(36).slice(2);
    return { headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body: new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${type}\r\n\r\n`, body, `\r\n--${b}--`]) };
  }
  async function folder(interactive) {
    if (folderId) return folderId;
    const found = await call(`${API}/files?q=${q("mimeType='application/vnd.google-apps.folder' and appProperties has { key='classbook' and value='folder' } and trashed=false")}&fields=files(id)&spaces=drive`, {}, interactive);
    if (found.files && found.files.length) return (folderId = found.files[0].id);
    return (folderId = (await call(`${API}/files?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Classbook', mimeType: 'application/vnd.google-apps.folder', appProperties: { classbook: 'folder' } }) }, interactive)).id);
  }
  async function writeFile(fileId, meta, body, interactive, keep) {
    const m = multipart(meta, body, 'application/json');
    if (fileId) return call(`${UP}/files/${fileId}?uploadType=multipart${keep ? '&keepRevisionForever=true' : ''}&fields=id,headRevisionId,modifiedTime`, { method: 'PATCH', headers: m.headers, body: m.body }, interactive);
    const parent = await folder(interactive);
    const m2 = multipart(Object.assign({ parents: [parent], mimeType: 'application/json' }, meta), body, 'application/json');
    return call(`${UP}/files?uploadType=multipart&fields=id,headRevisionId,modifiedTime`, { method: 'POST', headers: m2.headers, body: m2.body }, interactive);
  }
  const makePublic = (id, interactive) => call(`${API}/files/${id}/permissions?sendNotificationEmail=false`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'anyone', role: 'reader', allowFileDiscovery: false }) }, interactive);
  const makePrivate = (id, interactive) => call(`${API}/files/${id}/permissions/anyoneWithLink`, { method: 'DELETE' }, interactive).catch(e => { if (e.code !== 'missing') throw e; });

  /* ---------- what students get ----------
     The same student-safe copy the Supabase mode publishes: no drafts, no teacher-only sections. Scheduled days
     are included with their time and the student page keeps them hidden until then, so they appear on time even
     when no teacher has Classbook open. */
  const studentCopy = c => JSON.stringify(publicView(c));
  const sigOf = t => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return h.toString(36) + t.length.toString(36); };

  /* ---------- sync ---------- */
  function schedulePush(ms) { clearTimeout(pushTimer); pushTimer = setTimeout(() => push(false), ms == null ? 2000 : ms); }
  async function push(interactive) {
    if (pushing) { schedulePush(1500); return; }
    if (!pendingCount()) { if (status !== 'conflict' && status !== 'error') setStatus(conflicts().length ? 'conflict' : 'ok'); return; }
    if (!navigator.onLine) { setStatus('offline'); return; }
    if (!interactive && !G().tokenNow(SCOPE)) { setStatus(status === 'connect' ? 'connect' : 'paused'); return; }
    pushing = true; setStatus('syncing');
    try {
      for (const x of Object.values(cache.courses)) {
        if (x.meta.conflict) continue;
        const c = x.data, m = x.meta;
        if (m.dirty) {
          if (m.fileId) { // someone (another device or a co-teacher) saved since we last synced?
            const head = await call(`${API}/files/${m.fileId}?fields=headRevisionId,modifiedTime,trashed`, {}, interactive);
            if (head.trashed) { const e = new Error('missing'); e.code = 'missing'; throw e; }
            if (m.baseRev && head.headRevisionId !== m.baseRev) { m.conflict = { time: head.modifiedTime }; persist(); continue; }
          }
          const body = JSON.stringify(Object.assign({ classbookCourse: 1 }, c));
          const meta = { name: `${c.title || 'Course'} (Classbook course).json`, appProperties: { classbook: 'course', classbookCourse: String(c.id), classbookPublic: m.pubFileId || '' } };
          // Drive drops old versions after 30 days or 100 versions, so the first save of each day is kept for good.
          const today = new Date().toISOString().slice(0, 10), keep = !!m.fileId && m.keptDay !== today;
          const r = await writeFile(m.fileId, meta, body, interactive, keep);
          if (keep) m.keptDay = today;
          m.fileId = r.id; m.baseRev = r.headRevisionId; m.dirty = false; m.owned = m.owned !== false; m.syncedAt = new Date().toISOString();
          if (m.pubSig !== sigOf(studentCopy(c))) m.pubDirty = true;
          persist();
        }
        if (m.pubDirty && m.owned === false && !m.pubFileId) { m.pubDirty = false; persist(); } // the course's owner makes the student file
        if (m.pubDirty) {
          const text = studentCopy(c), firstTime = !m.pubFileId;
          let r;
          try { r = await writeFile(m.pubFileId, { name: `${c.title || 'Course'} (student view).json`, appProperties: { classbook: 'public', classbookCourse: String(c.id) } }, text, interactive); }
          catch (e) {
            // A co-teacher who opened only the course file can't write the student file; the owner's Classbook
            // updates it the next time it opens. Anything else is a real error.
            if (m.owned === false && (e.code === 'missing' || e.status === 403)) { m.pubDirty = false; m.pubLater = true; persist(); continue; }
            throw e;
          }
          m.pubFileId = r.id; m.pubLater = false; m.pubSig = sigOf(text); m.pubDirty = false;
          if (firstTime) {
            if (m.shareEnabled !== false) await makePublic(m.pubFileId, interactive);
            // remember the student file on the course file, so a co-teacher's Classbook updates the same one
            await call(`${API}/files/${m.fileId}?fields=id`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ appProperties: { classbookPublic: m.pubFileId } }) }, interactive);
          }
          persist();
        }
      }
      setStatus(conflicts().length ? 'conflict' : 'ok');
    } catch (e) {
      if (e.code === 'reconnect') setStatus('paused');
      else if (e.code === 'offline') setStatus('offline');
      else setStatus('error', e.message);
    } finally { pushing = false; }
  }
  // Brings in courses from Drive: new ones (another device, or shared with you and opened once) and newer versions.
  async function pull(interactive) {
    if (!navigator.onLine || (!interactive && !G().tokenNow(SCOPE))) return;
    const r = await call(`${API}/files?q=${q("appProperties has { key='classbook' and value='course' } and trashed=false")}&fields=files(id,headRevisionId,modifiedTime,ownedByMe,appProperties)&pageSize=200&spaces=drive`, {}, interactive);
    for (const f of r.files || []) {
      const id = (f.appProperties || {}).classbookCourse; if (!id) continue;
      const x = cache.courses[id];
      if (x && x.meta.baseRev === f.headRevisionId) continue;
      if (x && x.meta.dirty) { if (x.meta.fileId === f.id) { x.meta.conflict = { time: f.modifiedTime }; } continue; }
      const data = JSON.parse(await call(`${API}/files/${f.id}?alt=media`, { raw: true }, interactive)); delete data.classbookCourse;
      const meta = Object.assign(x ? x.meta : { shareEnabled: true }, { fileId: f.id, baseRev: f.headRevisionId, owned: !!f.ownedByMe, pubFileId: (f.appProperties || {}).classbookPublic || (x && x.meta.pubFileId) || null, dirty: false, conflict: null });
      if (meta.owned && meta.pubFileId && meta.pubSig !== sigOf(studentCopy(data))) meta.pubDirty = true; // a co-teacher's edit
      cache.courses[id] = { data, meta }; if (!cache.order.includes(id)) cache.order.push(id);
      persist(); emit('change', clone(Object.assign({}, data, { _owner: meta.owned })));
    }
    if (status === 'conflict' && !conflicts().length) setStatus('ok'); else if (conflicts().length) setStatus('conflict');
  }
  window.addEventListener('online', () => push(false));
  window.addEventListener('offline', () => setStatus('offline'));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && account) pull(false).then(() => push(false)).catch(() => {}); else if (pendingCount()) push(false); });
  window.addEventListener('pagehide', () => { if (pendingCount()) push(false); });

  const entry = id => { const x = cache && cache.courses[id]; if (!x) throw new Error('That course isn’t on this computer.'); return x; };
  const asCourse = x => clone(Object.assign({}, x.data, { _owner: x.meta.owned !== false }));

  return {
    kind: 'drive',
    on(event, fn) { listeners[event].push(fn); },
    status: () => ({ status, msg: statusMsg, pending: pendingCount(), conflicts: conflicts() }),
    account: () => account,
    async init() {
      try { account = JSON.parse(localStorage.getItem(LAST) || 'null'); } catch (e) { account = null; }
      if (account && GAS && account.email !== GAS.info.email) account = null; // a different teacher on this computer
      if (account) { load(account.email); G().setHint(account.email); setStatus(!navigator.onLine ? 'offline' : G().tokenNow(SCOPE) ? 'ok' : 'connect'); }
      // In the Apps Script version Google already knows the teacher, so there's no sign-in step.
      if (!account && GAS && GAS.info.role === 'teacher') { try { await this.signIn(); } catch (e) { /* shown as "Connect" */ } }
      return { user: account };
    },
    // Called from the sign-in button: opens Google's sign-in window.
    async signIn() {
      await G().getToken(SCOPE);
      const about = await call(`${API}/about?fields=user(emailAddress,displayName)`, {}, true);
      account = { email: about.user.emailAddress, name: about.user.displayName || '' };
      localStorage.setItem(LAST, JSON.stringify(account)); G().setHint(account.email); load(account.email);
      await pull(true); await push(true);
      return account;
    },
    async connect() { await G().getToken(SCOPE); await pull(true); await push(true); },
    async listCourses() {
      if (G().tokenNow(SCOPE)) pull(false).then(() => push(false)).catch(() => {});
      return cache.order.filter(id => cache.courses[id]).map(id => asCourse(cache.courses[id]));
    },
    async saveCourse(c) {
      const data = clone(c); delete data._owner;
      const x = cache.courses[c.id] || (cache.courses[c.id] = { data, meta: { shareEnabled: true, owned: true } });
      x.data = data; x.meta.dirty = true; if (!cache.order.includes(c.id)) cache.order.push(c.id);
      persist(); schedulePush(15000); if (!pushing && status !== 'conflict') setStatus(!navigator.onLine ? 'offline' : !G().tokenNow(SCOPE) ? (status === 'connect' ? 'connect' : 'paused') : 'waiting');
      return true;
    },
    async deleteCourse(id) {
      const x = entry(id);
      if (x.meta.owned === false) throw new Error('Only the teacher who made this course can delete it.');
      for (const f of [x.meta.fileId, x.meta.pubFileId]) if (f) await call(`${API}/files/${f}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) }, true).catch(e => { if (e.code !== 'missing') throw e; });
      delete cache.courses[id]; cache.order = cache.order.filter(i => i !== id); persist();
    },
    async getShare(id) {
      const x = entry(id);
      if (!x.meta.pubFileId) { x.meta.pubDirty = true; x.meta.dirty = x.meta.dirty || !x.meta.fileId; await push(true); }
      if (!x.meta.pubFileId) throw new Error(statusMsg || 'Classbook couldn’t reach Google Drive to make the link.');
      return { token: x.meta.pubFileId, enabled: x.meta.shareEnabled !== false };
    },
    async setShareEnabled(id, on) {
      const x = entry(id); if (!x.meta.pubFileId) await this.getShare(id);
      if (on) await makePublic(x.meta.pubFileId, true); else await makePrivate(x.meta.pubFileId, true);
      x.meta.shareEnabled = !!on; persist(); return this.getShare(id);
    },
    // A new student file with a new address; the old one is deleted so its link stops working.
    async regenerateShare(id) {
      const x = entry(id); const old = x.meta.pubFileId;
      x.meta.pubFileId = null; x.meta.pubDirty = true; x.meta.pubSig = null; persist();
      await push(true);
      if (old) await call(`${API}/files/${old}`, { method: 'DELETE' }, true).catch(e => { if (e.code !== 'missing') throw e; });
      return this.getShare(id);
    },
    async loadShared(token) {
      if (GAS) { const text = await GAS.run('getStudentCourse', String(token || '')); return text ? visibleNow(JSON.parse(text)) : null; }
      if (!cfg.GOOGLE_API_KEY) throw new Error('This Classbook is missing its Google API key (see the setup guide).');
      if (!/^[\w-]{10,}$/.test(token || '')) return null;
      const r = await fetch(`${API}/files/${encodeURIComponent(token)}?alt=media&key=${encodeURIComponent(cfg.GOOGLE_API_KEY)}`);
      if (r.status === 404 || r.status === 403 || r.status === 401) return null;
      if (!r.ok) throw new Error('Google Drive returned an error (' + r.status + ').');
      return visibleNow(await r.json());
    },
    // Co-teachers: edit access to the course file and the student file, through Google sharing.
    async listEditors(id) {
      const x = entry(id); if (!x.meta.fileId) return [];
      const r = await call(`${API}/files/${x.meta.fileId}/permissions?fields=permissions(id,emailAddress,role,type)`, {}, true).catch(e => { if (e.status === 403) return { permissions: [] }; throw e; });
      return (r.permissions || []).filter(p => p.type === 'user' && p.role === 'writer').map(p => p.emailAddress).filter(Boolean);
    },
    async addEditor(id, email) {
      const x = entry(id); if (!x.meta.fileId || !x.meta.pubFileId) await this.getShare(id);
      const msg = 'You’ve been added as a co-teacher on this Classbook course. Open Classbook, choose the course menu, then “Open a course shared with me”, and select both files for this course.';
      for (const f of [x.meta.fileId, x.meta.pubFileId]) await call(`${API}/files/${f}/permissions?sendNotificationEmail=${f === x.meta.fileId}&emailMessage=${q(msg)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'user', role: 'writer', emailAddress: email.trim().toLowerCase() }) }, true);
    },
    async removeEditor(id, email) {
      const x = entry(id);
      for (const f of [x.meta.fileId, x.meta.pubFileId]) {
        if (!f) continue;
        const r = await call(`${API}/files/${f}/permissions?fields=permissions(id,emailAddress)`, {}, true);
        const p = (r.permissions || []).find(p => (p.emailAddress || '').toLowerCase() === email.toLowerCase());
        if (p) await call(`${API}/files/${f}/permissions/${p.id}`, { method: 'DELETE' }, true);
      }
    },
    // A co-teacher opens a course shared with them, once, with Google's file picker (this is what lets Classbook read it).
    async openShared() {
      if (GAS) throw new Error('In the Google Sites version, each teacher keeps their own copy of Classbook. To co-teach, export the course (course menu → Export → Course file) and send it to your co-teacher to import.');
      if (!cfg.GOOGLE_API_KEY || !cfg.GOOGLE_APP_ID) throw new Error('Opening shared courses needs the Google API key and project number in config.js (see the setup guide).');
      const token = await G().getToken(SCOPE);
      await new Promise((res, rej) => { if (window.google && google.picker) return res(); const s = document.createElement('script'); s.src = 'https://apis.google.com/js/api.js'; s.onload = () => window.gapi.load('picker', { callback: res, onerror: () => rej(new Error('Couldn’t load Google’s file picker.')) }); s.onerror = () => rej(new Error('Couldn’t load Google’s file picker.')); document.head.appendChild(s); });
      const picked = await new Promise(res => {
        const view = new google.picker.DocsView(google.picker.ViewId.DOCS).setMimeTypes('application/json').setIncludeFolders(false).setOwnedByMe(false).setQuery('Classbook');
        new google.picker.PickerBuilder().setAppId(cfg.GOOGLE_APP_ID).setOAuthToken(token).setDeveloperKey(cfg.GOOGLE_API_KEY).addView(view).enableFeature(google.picker.Feature.MULTISELECT_ENABLED)
          .setTitle('Select both files for the course: “(Classbook course)” and “(student view)”').setCallback(d => { if (d.action === google.picker.Action.PICKED) res(d.docs.map(x => x.id)); else if (d.action === google.picker.Action.CANCEL) res(null); }).build().setVisible(true);
      });
      if (!picked || !picked.length) return null;
      const files = await Promise.all(picked.map(id => call(`${API}/files/${id}?fields=id,headRevisionId,ownedByMe,appProperties`, {}, true)));
      const f = files.find(x => (x.appProperties || {}).classbook === 'course');
      if (!f) throw new Error('None of those is a Classbook course. Pick the file named “… (Classbook course).json”.');
      const data = JSON.parse(await call(`${API}/files/${f.id}?alt=media`, { raw: true }, true)); delete data.classbookCourse;
      const pub = files.find(x => (x.appProperties || {}).classbook === 'public' && (x.appProperties || {}).classbookCourse === String(data.id));
      cache.courses[data.id] = { data, meta: { fileId: f.id, baseRev: f.headRevisionId, owned: !!f.ownedByMe, pubFileId: f.appProperties.classbookPublic || null, shareEnabled: true, pubWritable: !!pub } };
      if (!cache.order.includes(data.id)) cache.order.push(data.id); persist();
      return asCourse(cache.courses[data.id]);
    },
    // Edited on two devices (or by a co-teacher) before syncing: keep one version.
    async resolveConflict(id, keep) {
      const x = entry(id); const fileId = x.meta.fileId;
      if (keep === 'drive') {
        const f = await call(`${API}/files/${fileId}?fields=headRevisionId`, {}, true);
        const data = JSON.parse(await call(`${API}/files/${fileId}?alt=media`, { raw: true }, true)); delete data.classbookCourse;
        x.data = data; x.meta.baseRev = f.headRevisionId; x.meta.dirty = false; x.meta.conflict = null; x.meta.pubDirty = true;
      } else {
        const f = await call(`${API}/files/${fileId}?fields=headRevisionId`, {}, true);
        x.meta.baseRev = f.headRevisionId; x.meta.conflict = null; x.meta.dirty = true; // next push overwrites Drive with this copy
      }
      persist(); await push(true); return asCourse(x);
    },
    // Pictures: a file in the Classbook folder that anyone with the link can view, shown through the Drive API.
    async uploadImage(courseId, blob, ext) {
      if (!GAS && !cfg.GOOGLE_API_KEY) throw new Error('Pictures need the Google API key in config.js (see the setup guide).');
      const parent = await folder(true);
      const meta = { name: `Classbook picture ${new Date().toISOString().slice(0, 10)}.${ext || 'webp'}`, parents: [parent], appProperties: { classbook: 'picture', classbookCourse: String(courseId) } };
      const b = 'cb' + Math.random().toString(36).slice(2);
      const body = new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${blob.type || 'image/webp'}\r\n\r\n`, blob, `\r\n--${b}--`]);
      const r = await call(`${UP}/files?uploadType=multipart&fields=id`, { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body }, true);
      await makePublic(r.id, true);
      if (GAS) return `https://lh3.googleusercontent.com/d/${r.id}=w2000`; // a public Drive picture, no API key needed
      return `${API}/files/${r.id}?alt=media&key=${encodeURIComponent(cfg.GOOGLE_API_KEY)}`;
    },
    // Version history of a course: Drive keeps earlier versions of the course file.
    async listVersions(id) {
      const x = entry(id); if (!x.meta.fileId) return [];
      const r = await call(`${API}/files/${x.meta.fileId}/revisions?fields=revisions(id,modifiedTime,size,lastModifyingUser(displayName,emailAddress))&pageSize=200`, {}, true);
      return (r.revisions || []).map(v => ({ id: v.id, modified: v.modifiedTime, size: +v.size || 0, by: (v.lastModifyingUser || {}).displayName || (v.lastModifyingUser || {}).emailAddress || '' })).reverse();
    },
    async readVersion(id, revId) {
      const x = entry(id);
      const data = JSON.parse(await call(`${API}/files/${x.meta.fileId}/revisions/${revId}?alt=media`, { raw: true }, true)); delete data.classbookCourse; return data;
    },
    async folderUrl() { return 'https://drive.google.com/drive/folders/' + await folder(true); },
    async signOut() {
      if (pendingCount()) throw new Error('Some changes haven’t synced to Google Drive yet. Reconnect first, so they aren’t lost.');
      try { const t = G().tokenNow(SCOPE); if (t && window.google && google.accounts) google.accounts.oauth2.revoke(t, () => {}); } catch (e) { /* ignore */ }
      G().forget(SCOPE); if (account) localStorage.removeItem(cacheKey(account.email)); localStorage.removeItem(LAST); account = null; cache = null;
    },
    push, pull
  };
};
