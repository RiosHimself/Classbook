/* Classbook: storage.
   The app never talks to a database directly. It calls one "store" object with the same methods whichever backend
   is set up in config.js:
     demoStore   the offline preview: localStorage in this browser
     cloudStore  Supabase (Postgres + magic-link sign-in + a storage bucket for pictures)
     drive       Google Drive, in src/drivestore.js (local-first, synced to the teacher's own Drive)
   Methods: kind, init, listCourses, saveCourse, deleteCourse, getShare, regenerateShare, setShareEnabled,
   loadShared (student page), listEditors, addEditor, removeEditor, signIn, signOut, reset, uploadImage.
   This file also defines publicView() and visibleNow(), the rules for what students may see. */
(function () {
  const cfg = window.CLASSBOOK_CONFIG || {};

  /* What students may see: published or scheduled days, no teacher-only or empty sections. */
  function publicView(course) {
    return {
      id: course.id, title: course.title, subtitle: course.subtitle, initials: course.initials, blocks: course.blocks,
      theme: course.theme, units: course.units, bells: course.bells || [], bellOffset: +course.bellOffset || 0, bellOnStudent: course.bellOnStudent !== false, showStandards: !!course.showStandards, stdPlace: course.stdPlace || 'bottom',
      standards: course.showStandards ? (course.standards || []) : [],
      logos: course.logos || {},  // drawing data for the brand logos the course uses (see usedLogos in app.js)
      days: course.days
        .filter(d => d.status === 'published' || (d.status === 'scheduled' && d.publishAt))
        .map(d => ({
          id: d.id, unitId: d.unitId, date: d.date, now: d.now || null,
          publishAt: d.status === 'scheduled' ? new Date(d.publishAt).toISOString() : null,
          sections: d.sections.filter(s => s.audience !== 'teacher' && ((s.html || '').replace(/<[^>]*>/g, '').trim() || /<img|data-icon/.test(s.html || '') || (s.type === 'slide' && s.slide && s.slide.els && s.slide.els.length)))
            .map(s => course.showStandards ? s : Object.assign({}, s, { standards: undefined }))
        }))
    };
  }

  // Hides scheduled days whose publish time hasn't come yet (runs in the student's browser).
  function visibleNow(pub) {
    const now = Date.now();
    return Object.assign({}, pub, { days: pub.days.filter(d => !d.publishAt || Date.parse(d.publishAt) <= now) });
  }

  /* ---------------- demo store ---------------- */
  function demoStore() {
    const KEY = 'classbook.demo.v1';
    let mem = null;
    // Loads the preview's data from localStorage (or the seed the first time).
    function read() {
      if (mem) return mem;
      try { const raw = localStorage.getItem(KEY); if (raw) mem = JSON.parse(raw); } catch (e) { /* storage unavailable */ }
      if (!mem) mem = { courses: JSON.parse(JSON.stringify((window.CLASSBOOK_SEED || { courses: [] }).courses)), shares: {} };
      return mem;
    }
    // Saves the preview's data to localStorage.
    function write() { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* keep in memory */ } }
    return {
      // The preview has no server, so pictures are kept inside the course as small compressed images.
      async uploadImage(courseId, blob) { return await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('Couldn’t read that image.')); r.readAsDataURL(blob); }); },
      kind: 'demo',
      async init() { read(); return { user: { email: 'demo@classbook', demo: true } }; },
      async listCourses() { return JSON.parse(JSON.stringify(read().courses)); },
      async saveCourse(c) {
        const db = read(); const i = db.courses.findIndex(x => x.id === c.id);
        if (i >= 0) db.courses[i] = JSON.parse(JSON.stringify(c)); else db.courses.push(JSON.parse(JSON.stringify(c)));
        write(); return true;
      },
      async deleteCourse(id) { const db = read(); db.courses = db.courses.filter(c => c.id !== id); write(); },
      async getShare(id) { const db = read(); db.shares[id] = db.shares[id] || { token: Math.random().toString(36).slice(2, 14), enabled: true }; write(); return db.shares[id]; },
      async regenerateShare(id) { const db = read(); db.shares[id] = { token: Math.random().toString(36).slice(2, 14), enabled: true }; write(); return db.shares[id]; },
      async setShareEnabled(id, on) { const s = await this.getShare(id); s.enabled = on; write(); return s; },
      async loadShared() { return null; },
      async listEditors() { return []; }, async addEditor() { }, async removeEditor() { },
      async signIn() { }, async signOut() { },
      reset() { try { localStorage.removeItem(KEY); } catch (e) { } mem = null; }
    };
  }

  /* ---------------- Supabase store ---------------- */
  function cloudStore() {
    const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    let user = null;
    // Unwraps a Supabase result, throwing its error message if it failed.
    const must = (r) => { if (r.error) throw new Error(r.error.message); return r.data; };
    return {
      kind: 'cloud', client: sb,
      async init() {
        const { data } = await sb.auth.getSession();
        user = data.session ? data.session.user : null;
        sb.auth.onAuthStateChange((_e, session) => {
          const was = user && user.id; user = session ? session.user : null;
          if ((user && user.id) !== was && window.Classbook) window.Classbook.onAuthChange(user);
        });
        return { user };
      },
      async listCourses() {
        const rows = must(await sb.from('courses').select('id, data, owner').order('updated_at', { ascending: true }));
        return rows.map(r => Object.assign({}, r.data, { id: r.id, _owner: r.owner === (user && user.id) }));
      },
      async saveCourse(c) {
        const data = JSON.parse(JSON.stringify(c)); delete data._owner;
        const row = { id: c.id, title: c.title, data, public_data: publicView(data), updated_at: new Date().toISOString() };
        const exists = must(await sb.from('courses').select('id').eq('id', c.id));
        if (exists.length) must(await sb.from('courses').update(row).eq('id', c.id));
        else must(await sb.from('courses').insert(row));
        return true;
      },
      async deleteCourse(id) { must(await sb.from('courses').delete().eq('id', id)); },
      // Pictures go to a public storage bucket, in a folder named after the course. Only the course's teachers can add them.
      async uploadImage(courseId, blob, ext) {
        const BUCKET = 'classbook-images';
        const path = `${courseId}/${crypto.randomUUID()}.${ext || 'webp'}`;
        const r = await sb.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || 'image/webp', cacheControl: '31536000', upsert: false });
        if (r.error) {
          const m = r.error.message || '';
          if (/bucket not found|row-level security|violates|unauthori[sz]ed|403/i.test(m)) throw new Error('Classbook couldn’t store the picture. If your Classbook was set up before pictures were added, run supabase/images.sql once in Supabase (see “Pictures” in the setup guide).');
          if (/exceeded|too large|413/i.test(m)) throw new Error('That picture is too large to store. Try a smaller one.');
          throw new Error(m);
        }
        return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
      },
      async getShare(id) { const r = must(await sb.from('courses').select('share_token, share_enabled').eq('id', id).single()); return { token: r.share_token, enabled: r.share_enabled }; },
      async regenerateShare(id) {
        const token = (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, '').slice(0, 24);
        must(await sb.from('courses').update({ share_token: token }).eq('id', id)); return this.getShare(id);
      },
      async setShareEnabled(id, on) { must(await sb.from('courses').update({ share_enabled: on }).eq('id', id)); return this.getShare(id); },
      async loadShared(token) { const r = await sb.rpc('get_shared_course', { token }); if (r.error) throw new Error(r.error.message); return r.data; },
      async listEditors(id) { return must(await sb.from('course_editors').select('email').eq('course_id', id)).map(r => r.email); },
      async addEditor(id, email) { must(await sb.from('course_editors').insert({ course_id: id, email: email.trim().toLowerCase() })); },
      async removeEditor(id, email) { must(await sb.from('course_editors').delete().eq('course_id', id).eq('email', email)); },
      async signIn(email) {
        const r = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: false } });
        if (r.error) throw new Error(r.error.message);
      },
      async signOut() { await sb.auth.signOut(); }
    };
  }

  const useDrive = cfg.STORAGE === 'drive' && !!cfg.GOOGLE_CLIENT_ID && !!window.ClassbookDriveStore;
  const useCloud = !useDrive && !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase);
  const store = useDrive ? window.ClassbookDriveStore(cfg, publicView, visibleNow) : useCloud ? cloudStore() : demoStore();
  window.ClassbookStore = { store, publicView, visibleNow };
})();
