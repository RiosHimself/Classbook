/* Classbook: the app.
   One IIFE holding the whole single-page app: the teacher editor, present mode, the student page and every dialog.
   It talks to storage only through window.ClassbookStore (src/store.js), so the same code runs on the offline
   preview (localStorage), Supabase, or Google Drive.

   How it's organized (search for the "----" section headers):
     helpers · state · persistence (commit/undo/save) · sanitizing · icons · fonts · slides · agenda rendering ·
     teacher app · student page · present mode · timer and sounds · popovers/dialogs/toasts · theme panel ·
     Google Slides import · Drive backup · Drive sync · export · bell schedule · school calendar · snow-day shift ·
     countdowns · names and groups · bell chimes · copy day/unit · standards · actions · course menu · events ·
     pictures · formatting bar · sign-in · render and boot.

   Conventions:
     - Every edit goes through commit(fn) so it can be undone and is saved (debounced) through the store.
     - Clicks are handled by one delegated listener: elements say what they do with data-act="name", and ACTIONS[name] runs.
     - HTML is built with template strings; anything from the user goes through esc() or sanitize().
     - Dates are 'YYYY-MM-DD' strings in local time. */
(function () {
  const { THEMES, ACCENTS, SECTION_TYPES, FONTS, themeStyle } = window.ClassbookThemes;
  const { store, publicView, visibleNow } = window.ClassbookStore;
  const root = document.getElementById('app');

  /* ---------------- helpers ---------------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Short random id with a prefix, e.g. uid('d') → 'dk3j…'. Used for days, sections, units, etc.
  const uid = p => p + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);
  // Deep copy of plain JSON data (courses, days). Never used on DOM nodes or class instances.
  const clone = o => JSON.parse(JSON.stringify(o));
  // Two-digit zero padding: 7 → '07'.
  const pad = n => String(n).padStart(2, '0');
  // Date object → 'YYYY-MM-DD' in local time (never UTC, so dates don't slip a day in the evening).
  const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  // 'YYYY-MM-DD' → local-midnight Date. The inverse of isoOf.
  const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  // Today's date as 'YYYY-MM-DD' in the teacher's time zone.
  const todayISO = () => isoOf(new Date());
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // '2026-12-11' → 'Fri, Dec 11' (the day heading format).
  const fmtLong = s => { const d = parseISO(s); return `${DOW[d.getDay()]}, ${MON[d.getMonth()]} ${d.getDate()}`; };
  // '2026-12-11' → 'Dec 11' (sidebar and lists).
  const fmtShort = s => { const d = parseISO(s); return `${MON[d.getMonth()]} ${d.getDate()}`; };
  // '2026-12-11' → '12/11/2026' (the Slides footer format).
  const fmtSlash = s => { const d = parseISO(s); return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`; };
  // The next day this course meets, skipping weekends and the no-school days on its school calendar.
  function nextSchoolDay(s, n = 1) {
    const c = typeof course === 'function' ? course() : null; const off = c ? offDates(c) : new Set(); const md = c ? meetDays(c) : [1, 2, 3, 4, 5];
    const d = parseISO(s); let k = n, guard = 0;
    while (k > 0 && guard++ < 400) { d.setDate(d.getDate() + 1); if (isSchoolDay(isoOf(d), off, md)) k--; }
    return isoOf(d);
  }
  // Moves a weekend date forward to the next Monday.
  function toWeekday(s) { const d = parseISO(s); while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1); return isoOf(d); }
  // Rich-text HTML → plain text with whitespace collapsed (search, exports, previews).
  const plain = html => { const t = document.createElement('template'); t.innerHTML = html || ''; return (t.content.textContent || '').replace(/\s+/g, ' ').trim(); };
  // First non-empty paragraph/list item of rich-text HTML (sidebar previews, Do Now titles).
  const firstLine = html => { const t = document.createElement('template'); t.innerHTML = html || ''; const el = [...t.content.querySelectorAll('p,li,h3,pre')].find(e => e.textContent.trim()); return (el ? el.textContent : t.content.textContent || '').trim(); };
  const ICON = {
    chev: '<svg class="chev" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3.5 10.5 8 6 12.5"/></svg>',
    search: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3 3"/></svg>',
    more: '<svg viewBox="0 0 16 16" fill="currentColor"><circle cx="3.5" cy="8" r="1.4"/><circle cx="8" cy="8" r="1.4"/><circle cx="12.5" cy="8" r="1.4"/></svg>',
    plus: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 3v10M3 8h10"/></svg>',
    play: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M4.5 2.8v10.4L13 8z"/></svg>',
    share: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 9.5 9.5 6.5"/><path d="M7.5 4.5l1-1a2.8 2.8 0 0 1 4 4l-1 1M8.5 11.5l-1 1a2.8 2.8 0 0 1-4-4l1-1"/></svg>',
    palette: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M8 1.8a6.2 6.2 0 1 0 0 12.4c1 0 1.4-.8 1-1.6-.5-.9 0-2 1.1-2h1.6a2.5 2.5 0 0 0 2.5-2.5C14.2 4.6 11.4 1.8 8 1.8Z"/><circle cx="5" cy="7" r=".9" fill="currentColor"/><circle cx="7.5" cy="4.6" r=".9" fill="currentColor"/><circle cx="10.6" cy="5.4" r=".9" fill="currentColor"/></svg>',
    menu: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2.5 4h11M2.5 8h11M2.5 12h11"/></svg>',
    up: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m4 10 4-4 4 4"/></svg>',
    down: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m4 6 4 4 4-4"/></svg>',
    mark: '<svg viewBox="0 0 16 16" fill="none"><path d="M3 3.5h10v9H3z" fill="#fff" opacity=".0"/><path d="M4 12V4.6L8 2.5l4 2.1V12" stroke="#fff" stroke-width="1.7" stroke-linejoin="round"/><path d="M6.2 7h3.6M6.2 9.5h3.6" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/></svg>'
  };

  /* ---------------- state ---------------- */
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  };
  const params = new URLSearchParams(location.search);
  const state = {
    user: null, courses: [], courseId: null, dayId: null,
    mode: 'edit', search: '', unitOpen: {}, editCollapsed: {},
    viewer: LS.get('classbook.viewer', { size: 0, easy: false }),
    open: LS.get('classbook.open', {}),
    sDayOpen: {}, sUnitOpen: {},
    present: null, history: {}, saveState: 'Saved', shared: null, sharedError: null,
    shareToken: params.get('s') || (window.CLASSBOOK_GAS || {}).share || null, shareDay: params.get('d') || (window.CLASSBOOK_GAS || {}).day || null, sidebarOpen: false
  };
  // The course being edited, or undefined.
  const course = () => state.courses.find(c => c.id === state.courseId);
  // The day being edited in the current course, or undefined.
  const day = () => { const c = course(); return c && c.days.find(d => d.id === state.dayId); };
  // Keeps a course's days in date order (called after any date change).
  const sortDays = c => c.days.sort((a, b) => a.date.localeCompare(b.date));
  // The day to open by default: the latest day on or before today, else the first day.
  function currentDayOf(days) {
    const t = todayISO(); const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
    const past = sorted.filter(d => d.date <= t);
    return past.length ? past[past.length - 1] : sorted[0];
  }

  /* ---------------- persistence ---------------- */
  let saveTimer = null; const dirty = new Set();
  // Marks a course dirty and saves it ~0.7 s after the last edit (debounced).
  function scheduleSave(id) {
    dirty.add(id); state.saveState = 'Saving…'; paintSaveState();
    clearTimeout(saveTimer); saveTimer = setTimeout(flush, 700);
  }
  // Saves every dirty course through the storage adapter, then queues a Drive backup if that's on.
  async function flush() {
    const ids = [...dirty]; dirty.clear();
    try {
      for (const id of ids) { const c = state.courses.find(x => x.id === id); if (c) { syncLogos(c); await store.saveCourse(c); } }
      state.saveState = 'Saved'; queueBackup(ids);
    } catch (e) { state.saveState = 'Not saved'; toast('Couldn’t save: ' + e.message + '. Your changes are kept on this page; try again.', 'Retry', () => { ids.forEach(i => dirty.add(i)); flush(); }); }
    paintSaveState();
  }
  // Updates the 'Saving… / Saved' text in the top bar without a full re-render.
  function paintSaveState() { const el = document.querySelector('.save-state'); if (el) el.textContent = state.saveState; }

  // Pushes the course's current state onto its undo stack (capped).
  function snapshot(c) {
    const h = state.history[c.id] = state.history[c.id] || [];
    h.push(JSON.stringify(c)); if (h.length > 80) h.shift();
  }
  /* Every edit goes through commit so it can be undone and saved. */
  function commit(fn, opts = {}) {
    const c = course(); if (!c) return;
    if (opts.history !== false) snapshot(c);
    fn(c);
    scheduleSave(c.id);
    if (opts.render !== false) render();
  }
  // Restores the last snapshot of the current course (Ctrl/Cmd+Z and every 'Undo' toast).
  function undo() {
    const c = course(); const h = c && state.history[c.id];
    if (!h || !h.length) { toast('Nothing to undo'); return; }
    const prev = JSON.parse(h.pop()); Object.assign(c, prev);
    if (!c.days.find(d => d.id === state.dayId)) state.dayId = (currentDayOf(c.days) || {}).id;
    scheduleSave(c.id); render(); toast('Undone');
  }

  /* ---------------- sanitizing rich text ---------------- */
  /* ---------------- icons ---------------- */
  const IC = window.ClassbookIcons || { lucide: {}, groups: {}, brands: {}, emoji: {} };
  const DEFAULT_ICON = { donow: 'l:pencil', today: 'l:list-checks', readings: 'l:book-open', nb: 'l:notebook-pen', exit: 'l:door-open',
    content_obj: 'l:target', lang_obj: 'l:message-circle', reminder: 'l:bell', forward: 'l:telescope', vocab: 'l:book-marked',
    activity: 'l:puzzle', custom: 'l:star', note: 'l:eye-off', slide: 'l:presentation', assessment: 'l:clipboard-check' };
  const ICON_ALIASES = {
    health: 'Health careers', medical: 'Health careers', medicine: 'Health careers', nurse: 'Health careers', nursing: 'Health careers', cna: 'Health careers',
    doctor: 'Health careers', hospital: 'Health careers', patient: 'Health careers', clinical: 'Health careers', dental: 'Health careers', pharmacy: 'Health careers',
    emt: 'Health careers', ems: 'Health careers', phlebotomy: 'Health careers', anatomy: 'Health careers', vitals: 'Health careers', lab: 'Health careers',
    carpentry: 'Construction and electrical', construction: 'Construction and electrical', electrician: 'Construction and electrical', electrical: 'Construction and electrical',
    plumbing: 'Construction and electrical', hvac: 'Construction and electrical', tools: 'Construction and electrical',
    auto: 'Automotive and transportation', automotive: 'Automotive and transportation', mechanic: 'Automotive and transportation', transportation: 'Automotive and transportation',
    culinary: 'Culinary and hospitality', cooking: 'Culinary and hospitality', chef: 'Culinary and hospitality', food: 'Culinary and hospitality', hospitality: 'Culinary and hospitality',
    cosmetology: 'Cosmetology and design', hair: 'Cosmetology and design', barber: 'Cosmetology and design', nails: 'Cosmetology and design', fashion: 'Cosmetology and design',
    agriculture: 'Agriculture and animals', farm: 'Agriculture and animals', vet: 'Agriculture and animals', animal: 'Agriculture and animals',
    police: 'Public safety', fire: 'Public safety', safety: 'Public safety', security: 'Security',
    office: 'Business and office', accounting: 'Business and office', business: 'Business and office', finance: 'Business and economics'
  };
  const ICON_RE = /^(l:[a-z0-9-]+|b:[a-z0-9]+|c:[a-z0-9_]+)$/;
  // Markup for a section icon reference: 'l:name' (Lucide), 's:name' (Simple Icons logo) or 'e:😀' (emoji).
  function iconHTML(ref, label) {
    if (!ref) return '';
    const t = ref.slice(2), k = ref[0];
    const aria = label ? ` role="img" aria-label="${esc(label)}"` : ' aria-hidden="true"';
    if (k === 'l' && IC.lucide[t]) return `<svg class="ic"${aria} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${IC.lucide[t]}</svg>`;
    if (k === 'b' && IC.brands[t]) { const b = IC.brands[t]; return `<span class="ic ic-brand"${label ? ` role="img" aria-label="${esc(label || b.t)}"` : ` title="${esc(b.t)}"`}><svg viewBox="0 0 24 24" fill="${b.c}"><path d="${b.p}"/></svg></span>`; }
    if (k === 'e') return `<span class="ic emoji"${aria}>${esc(t)}</span>`;
    // c:slug = any of the 3,400+ Simple Icons logos, drawn from Classbook's own bundled copy (no outside requests),
    // in its brand color on the same white tile as the built-in logos. Until the logo's data is here, a placeholder is filled in later.
    if (k === 'c' && /^[a-z0-9_]+$/.test(t)) {
      const L = LOGOS[t];
      if (!L) { needLogos(); return `<span class="ic ic-brand ic-cdn" data-sipend="${t}" title="${esc(t)}"></span>`; }
      return `<span class="ic ic-brand ic-cdn"${label ? ` role="img" aria-label="${esc(label || L[0])}"` : ` title="${esc(L[0])}"`}><svg viewBox="0 0 24 24" fill="#${/^[0-9a-f]{6}$/i.test(L[1]) ? L[1] : '000000'}"><path d="${esc(L[2])}"/></svg></span>`;
    }
    return '';
  }
  /* ---- Simple Icons, bundled ----
     Every Simple Icons logo (CC0, github.com/simple-icons/simple-icons) ships with Classbook in data/simple-icons.json.gz,
     so logos work on networks that block outside sites. The full set (about 2 MB) loads only when the picker needs it.
     A logo that's used is saved in the course itself (course.logos: slug → [title, color, path]), so the agenda, the
     student page and present mode draw it without ever loading the full set. Refresh the set with tools/update_simple_icons.py. */
  const LOGOS = {};       // slug → [title, hex, path]: logos known on this page (from courses, or the full set once loaded)
  let SI_INDEX = null, siLoading = null;
  try { localStorage.removeItem('classbook.simpleicons.v16'); } catch (e) { /* the old CDN version cached the name list here */ }
  // Popular in classrooms, shown before anything is typed.
  const SI_POPULAR = ['googleclassroom', 'gmail', 'googledrive', 'googledocs', 'googlesheets', 'googleslides', 'googleforms', 'googlemeet', 'googlecalendar', 'youtube', 'kahoot', 'quizlet', 'padlet', 'khanacademy', 'duolingo', 'scratch', 'python', 'javascript', 'html5', 'css', 'github', 'replit', 'wikipedia', 'zoom', 'googlechrome', 'claude', 'grammarly', 'canvas', 'tinkercad', 'arduino', 'raspberrypi', 'linux', 'wireshark', 'kalilinux', 'tryhackme', 'hackthebox', 'cisco', 'owasp', 'virustotal', 'codecademy', 'w3schools', 'stackoverflow', 'notion', 'trello', 'discord', 'spotify'];
  const siTitle = slug => (LOGOS[slug] && LOGOS[slug][0]) || slug;
  // Makes a course's saved logos drawable.
  const registerLogos = map => { if (map) Object.entries(map).forEach(([k, v]) => { if (!LOGOS[k] && Array.isArray(v) && v.length === 3) LOGOS[k] = v; }); };
  // Remembers a picked logo in the course, so it shows anywhere the course does (student page included).
  function rememberLogo(c, ref) {
    if (!c || !ref || ref[0] !== 'c') return; const slug = ref.slice(2), L = LOGOS[slug]; if (!L) return;
    c.logos = c.logos || {}; if (!c.logos[slug]) { c.logos[slug] = L.slice(); scheduleSave(c.id); }
  }
  // Logos a course uses: section icons, logos in section text, and icons on slides.
  function usedLogos(c) {
    const out = new Set(); const add = ref => { if (typeof ref === 'string' && ref.startsWith('c:')) out.add(ref.slice(2)); };
    (c.days || []).forEach(d => (d.sections || []).forEach(sec => {
      add(sec.icon); (sec.html || '').replace(/data-icon="c:([a-z0-9_]+)"/g, (m, sl) => { out.add(sl); return m; });
      ((sec.slide && sec.slide.els) || []).forEach(el => add(el.icon));
    }));
    return out;
  }
  // Before saving, keeps course.logos to exactly the logos in use (adding any copied in from another course).
  function syncLogos(c) {
    const used = usedLogos(c); if (!used.size && !c.logos) return;
    const next = {}; used.forEach(sl => { const L = (c.logos && c.logos[sl]) || LOGOS[sl]; if (L) next[sl] = L; });
    c.logos = next;
  }
  // Reads the bundled set: inlined in the single-file preview, a file next to the page on the real site.
  async function readLogoSet() {
    const inl = document.getElementById('cb-simpleicons');
    const gz = async bytes => {
      if (!('DecompressionStream' in window)) throw new Error('old browser');
      return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    };
    if (!inl && window.ClassbookGas) { const b64 = await window.ClassbookGas.run('getLogoSet'); const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return JSON.parse(await gz(u)); }
    if (inl) { const bin = atob(inl.textContent.trim()); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return JSON.parse(await gz(u)); }
    try { const r = await fetch('data/simple-icons.bin'); if (!r.ok) throw new Error(r.status); return JSON.parse(await gz(await r.arrayBuffer())); }
    catch (e) { const r = await fetch('data/simple-icons.json'); if (!r.ok) throw new Error(r.status); return r.json(); } // older browsers: the uncompressed copy
  }
  function loadSimpleIcons() {
    if (SI_INDEX) return Promise.resolve(SI_INDEX);
    return siLoading || (siLoading = readLogoSet().then(data => {
      const list = (data.icons || []).map(([s, t, h, p, a]) => ({ s, t, h, p, a }));
      list.forEach(x => { LOGOS[x.s] = [x.t, x.h, x.p]; });
      SI_INDEX = { list, version: data.version, bySlug: Object.fromEntries(list.map(x => [x.s, x])) };
      document.querySelectorAll('[data-sipend]').forEach(el => { const ref = 'c:' + el.dataset.sipend; if (LOGOS[el.dataset.sipend]) el.outerHTML = iconHTML(ref); });
      return SI_INDEX;
    }).catch(e => { siLoading = null; throw new Error(window.ClassbookGas ? 'Couldn’t load the logo set (' + e.message + '). The logos you already use still show.' : 'Couldn’t load the logo set. Make sure the data folder was uploaded with the site.'); }));
  }
  // A logo that isn't saved in the course yet (pasted from another course, say): load the set in the background to draw it.
  let siNeedTimer = null;
  const needLogos = () => { if (SI_INDEX || siNeedTimer) return; siNeedTimer = setTimeout(() => { loadSimpleIcons().catch(() => {}); }, 50); };
  // Ranked search: exact name, then starts-with, then contains (title, slug or other names).
  function siSearch(q, n = 120) {
    if (!SI_INDEX) return [];
    const qq = q.trim().toLowerCase(); if (!qq) return SI_POPULAR.map(sl => SI_INDEX.bySlug[sl]).filter(Boolean);
    const flat = qq.replace(/[^a-z0-9]/g, '');
    const scored = [];
    SI_INDEX.list.forEach(x => {
      const t = x.t.toLowerCase(); let sc = 0;
      if (t === qq || x.s === flat) sc = 4; else if (t.startsWith(qq) || x.s.startsWith(flat)) sc = 3; else if (t.includes(qq) || (flat && x.s.includes(flat))) sc = 2; else if (x.a && x.a.toLowerCase().includes(qq)) sc = 1;
      if (sc) scored.push([sc, x]);
    });
    return scored.sort((a, b) => b[0] - a[0] || a[1].t.length - b[1].t.length).slice(0, n).map(x => x[1]);
  }
  // The icon a section shows: its own choice, else its section type's default.
  const secIconRef = (s, c) => (c && c.theme && c.theme.icons === false) || s.icon === 'none' ? null : (s.icon || DEFAULT_ICON[s.type] || DEFAULT_ICON.custom);
  // Fills <i data-icon> placeholders inside a rendered element with SVG.
  function fillIcons(scope) {
    scope.querySelectorAll('i[data-icon]').forEach(el => {
      if (el.firstChild) return;
      el.innerHTML = iconHTML(el.dataset.icon); el.setAttribute('contenteditable', 'false');
    });
  }
  // Readable name for an icon reference (used in labels and search).
  const iconName = ref => ref[0] === 'b' ? (IC.brands[ref.slice(2)] || {}).t || '' : ref[0] === 'c' ? siTitle(ref.slice(2)) : ref.slice(2).replace(/-/g, ' ');
  // Dialog to search and pick an education icon, app logo or emoji. Calls onPick(ref).
  function iconPicker({ title, allowDefault, current, onPick }) {
    let tab = (current && current[0] === 'b') ? 'apps' : (current && current[0] === 'c') ? 'brands' : (current && current[0] === 'e') ? 'emoji' : 'edu';
    let q = '';
    const grid = () => {
      const qq = q.trim().toLowerCase(); let html = '';
      const btn = (ref, inner, name) => `<button data-ref="${esc(ref)}" title="${esc(name)}" aria-label="${esc(name)}" aria-pressed="${ref === current}">${inner}</button>`;
      if (tab === 'edu' && !qq) html += `<div class="ig-jump">${Object.keys(IC.groups).map(g => `<button data-jump="${esc(g)}">${esc(g)}</button>`).join('')}</div>`;
      if (tab === 'edu' || qq) {
        Object.entries(IC.groups).forEach(([g, names]) => {
          const aliasHit = qq && Object.entries(ICON_ALIASES).some(([w, grp]) => grp === g && (w.startsWith(qq) || qq.startsWith(w)));
          const list = names.filter(n => !qq || aliasHit || n.includes(qq) || g.toLowerCase().includes(qq));
          if (list.length) html += `<div class="ig-head" data-group="${esc(g)}">${esc(g)}</div><div class="icon-grid">${list.map(n => btn('l:' + n, iconHTML('l:' + n), n.replace(/-/g, ' '))).join('')}</div>`;
        });
      }
      if (tab === 'apps' || qq) {
        const list = Object.entries(IC.brands).filter(([k, b]) => !qq || k.includes(qq) || b.t.toLowerCase().includes(qq));
        if (list.length) html += `<div class="ig-head">Apps and logos</div><div class="icon-grid">${list.map(([k, b]) => btn('b:' + k, iconHTML('b:' + k), b.t)).join('')}</div>`;
      }
      // All 3,400+ Simple Icons logos (from the CDN). Searching from any tab includes them once the list has loaded.
      if (tab === 'brands' || (qq && SI_INDEX)) {
        if (!SI_INDEX) html += `<div class="ig-head">All brand logos</div><p class="look-help" data-siload>Loading the logos…</p>`;
        else {
          const list = siSearch(q, tab === 'brands' ? 150 : 48);
          if (list.length) html += `<div class="ig-head">${qq ? 'Brand logos' : 'Popular in classrooms'}<span class="ig-sub">${qq ? '' : `Search all ${SI_INDEX.list.length.toLocaleString()} logos from Simple Icons${SI_INDEX.version ? ' ' + esc(SI_INDEX.version) : ''}`}</span></div><div class="icon-grid">${list.map(x => btn('c:' + x.s, iconHTML('c:' + x.s), x.t)).join('')}</div>`;
          else if (tab === 'brands') html += `<p class="look-help">No logos match “${esc(q)}”. Some companies, such as Microsoft and Canva, asked Simple Icons to remove their logos.</p>`;
        }
      }
      if (tab === 'emoji' && !qq) {
        Object.entries(IC.emoji).forEach(([g, list]) => { html += `<div class="ig-head">${esc(g)}</div><div class="icon-grid emoji">${list.map(e => btn('e:' + e, `<span class="ic emoji">${e}</span>`, e)).join('')}</div>`; });
      }
      return html || `<p class="look-help">No icons match “${esc(q)}”. Try a word like book, lock, google or code.</p>`;
    };
    const tabs = () => [['edu', 'Education'], ['apps', 'Apps'], ['brands', 'All brands'], ['emoji', 'Emoji']].map(([k, l]) => `<button role="tab" data-tab="${k}" aria-selected="${tab === k && !q}">${l}</button>`).join('');
    openDialog(title, `<label class="search" style="margin-bottom:10px">${ICON.search}<input type="search" data-q placeholder="Search icons and logos, e.g. math, lock, gmail, python" aria-label="Search icons"></label>
      <div class="look-tabs ip-tabs" role="tablist">${tabs()}</div>
      ${allowDefault ? `<div class="ip-opts"><button class="btn small" data-ref="">Use the default icon</button><button class="btn small" data-ref="none">No icon</button></div>` : ''}
      <div class="ip-body">${grid()}</div>`, null, null, {
      wide: true, onMount(box, close) {
        const body = box.querySelector('.ip-body'), tb = box.querySelector('.ip-tabs');
        const needList = () => { if (SI_INDEX) return; loadSimpleIcons().then(() => { if (box.isConnected) body.innerHTML = grid(); }).catch(err => { const el = body.querySelector('[data-siload]'); if (el) el.textContent = err.message; }); };
        if (tab === 'brands') needList(); else setTimeout(needList, 300); // fetch quietly so searching can include brands
        box.querySelector('[data-q]').addEventListener('input', e => { q = e.target.value; body.innerHTML = grid(); tb.innerHTML = tabs(); });
        box.addEventListener('click', e => {
          const j = e.target.closest('[data-jump]'); if (j) { const h = body.querySelector(`[data-group="${j.dataset.jump}"]`); if (h) body.scrollTo({ top: h.offsetTop - body.offsetTop - 4, behavior: 'smooth' }); return; }
          const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; q = ''; box.querySelector('[data-q]').value = ''; body.innerHTML = grid(); tb.innerHTML = tabs(); if (tab === 'brands') needList(); return; }
          const b = e.target.closest('[data-ref]'); if (b) { close(); rememberLogo(course(), b.dataset.ref); onPick(b.dataset.ref); }
        });
      }
    });
  }

  const ALLOWED = new Set(['P', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'UL', 'OL', 'LI', 'A', 'H3', 'PRE', 'CODE', 'MARK', 'BLOCKQUOTE', 'IMG', 'DIV', 'SPAN']);
  // Allow-list HTML cleaner for everything typed or pasted into sections: keeps basic formatting, links, pictures and Classbook's own data- attributes; drops scripts, styles and event handlers.
  function sanitize(html) {
    const t = document.createElement('template'); t.innerHTML = html || '';
    (function walk(node) {
      [...node.childNodes].forEach(n => {
        if (n.nodeType === 8) { n.remove(); return; }
        if (n.nodeType !== 1) return;
        if (!ALLOWED.has(n.tagName)) {
          if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED'].includes(n.tagName)) { n.remove(); return; }
          walk(n); n.replaceWith(...n.childNodes); return;
        }
        if (n.tagName === 'I' && n.hasAttribute('data-icon')) {
          const ref = n.getAttribute('data-icon');
          if (!ICON_RE.test(ref)) { n.remove(); return; }
          [...n.attributes].forEach(a => { if (a.name !== 'data-icon') n.removeAttribute(a.name); }); n.textContent = ''; return;
        }
        [...n.attributes].forEach(a => {
          const keep = (n.tagName === 'A' && a.name === 'href' && /^(https?:|mailto:)/i.test(a.value)) ||
            (n.tagName === 'IMG' && a.name === 'src' && /^(https:|data:image\/)/i.test(a.value)) ||
            (n.tagName === 'IMG' && a.name === 'alt') ||
            (n.tagName === 'IMG' && a.name === 'data-size' && /^(s|m|l)$/.test(a.value)) ||
            (n.tagName === 'IMG' && a.name === 'data-w' && /^(100|[1-9][05])$/.test(a.value)) ||
            (n.tagName === 'IMG' && a.name === 'data-inline' && a.value === '1') ||
            (n.tagName === 'SPAN' && a.name === 'data-fs' && /^(sm|lg|xl|xxl)$/.test(a.value)) ||
            (n.tagName === 'CODE' && a.name === 'class' && /^language-[\w-]+$/.test(a.value));
          if (!keep) n.removeAttribute(a.name);
        });
        if (n.tagName === 'A') { n.setAttribute('target', '_blank'); n.setAttribute('rel', 'noopener'); }
        if (n.tagName === 'IMG' && !n.hasAttribute('src')) { n.remove(); return; }
        if (n.tagName === 'IMG' && !n.hasAttribute('alt')) n.setAttribute('alt', '');
        if (n.tagName === 'SPAN' && /^(sm|lg|xl|xxl)$/.test(n.getAttribute('data-fs') || '')) { const fs = n.getAttribute('data-fs'); [...n.attributes].forEach(a => n.removeAttribute(a.name)); n.setAttribute('data-fs', fs); walk(n); return; }
        if (n.tagName === 'SPAN' || n.tagName === 'DIV') { walk(n); if (n.tagName === 'SPAN') n.replaceWith(...n.childNodes); else { const p = document.createElement('p'); p.append(...n.childNodes); n.replaceWith(p); } return; }
        walk(n);
      });
    })(t.content);
    return t.innerHTML;
  }
  const KIND = [[/kahoot\./i, 'Kahoot'], [/juicemind\./i, 'Juicemind'], [/classroom\.google\./i, 'Classroom'], [/docs\.google\.com\/forms|forms\.gle/i, 'Form'],
    [/docs\.google\.com\/presentation/i, 'Slides'], [/docs\.google\.com\/document/i, 'Doc'], [/youtube\.|youtu\.be/i, 'Video'], [/github\.com/i, 'GitHub']];
  const LESSON = /\b(\d{1,2}\.\d{1,2}(?:\.\d{1,2})?)(?=[:\s)]|$)/g;
  /* Display-only touches: link badges, lesson-code color, code highlighting. */
  function decorate(scope) {
    fillIcons(scope);
    scope.querySelectorAll('.rich:not([contenteditable="true"])').forEach(el => {
      el.querySelectorAll('a[href]').forEach(a => { const k = KIND.find(([re]) => re.test(a.href)); if (k) a.dataset.kind = k[1]; });
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement.closest('a,pre,code,.lesson') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
      const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach(n => {
        if (!LESSON.test(n.nodeValue)) return; LESSON.lastIndex = 0;
        const frag = document.createDocumentFragment(); let last = 0; let m;
        while ((m = LESSON.exec(n.nodeValue))) {
          frag.append(n.nodeValue.slice(last, m.index));
          const s = document.createElement('span'); s.className = 'lesson'; s.textContent = m[1]; frag.append(s); last = m.index + m[1].length;
        }
        frag.append(n.nodeValue.slice(last)); n.replaceWith(frag);
      });
      if (window.hljs) el.querySelectorAll('pre code').forEach(c => { try { window.hljs.highlightElement(c); } catch (e) { } });
    });
  }

  /* ---------------- font picker: each font name shown in its own font ---------------- */
  const FONT_GROUPS = [
    ['Easy to read', ['Atkinson Hyperlegible', 'Lexend', 'Inter', 'Nunito', 'Poppins', 'Outfit', 'Montserrat', 'Space Grotesk', 'IBM Plex Sans']],
    ['Handwritten and playful', ['Comic Neue', 'Kalam', 'Patrick Hand']],
    ['Serif', ['Merriweather', 'Source Serif 4', 'Roboto Slab', 'DM Serif Display']],
    ['Code and display', ['JetBrains Mono', 'Fira Code', 'Orbitron', 'Press Start 2P']]
  ];
  // First family name in a CSS font stack ('"Lexend", sans-serif' → 'Lexend').
  const firstFamily = css => ((/"([^"]+)"/.exec(css || '') || [])[1]) || '';
  // A custom select that shows each font's name in that font (theme and slide editors).
  function fontPicker(attr, current, specials = []) {
    const opts = specials.map(([v, l, css]) => ({ v, l, css, g: 'Theme' }))
      .concat(FONT_GROUPS.flatMap(([g, list]) => list.filter(f => FONTS[f]).map(f => ({ v: f, l: f, css: FONTS[f], g }))));
    const cur = opts.find(o => o.v === (current || '')) || opts[0];
    return `<div class="font-picker"><select ${attr} hidden aria-hidden="true" tabindex="-1">${opts.map(o => `<option value="${esc(o.v)}" data-css="${esc(o.css)}" data-g="${esc(o.g)}" ${o.v === cur.v ? 'selected' : ''}>${esc(o.l)}</option>`).join('')}</select>
      <button type="button" class="fp-btn" aria-haspopup="listbox" aria-expanded="false"><span class="fp-cur" style="font-family:${esc(cur.css)}">${esc(cur.l)}</span>${ICON.down.replace('<svg', '<svg width="16" height="16"')}</button></div>`;
  }
  let fpList = null;
  // Closes an open font list, optionally returning focus to its button.
  function closeFontList(focusBtn) {
    if (!fpList) return; const btn = fpList._btn; fpList.remove(); fpList = null;
    if (btn && document.body.contains(btn)) { btn.setAttribute('aria-expanded', 'false'); if (focusBtn) btn.focus(); }
  }
  // Opens a font list with keyboard support (arrows, Home/End, type-ahead, Enter, Esc).
  function openFontList(picker) {
    closeFontList();
    const sel = picker.querySelector('select'), btn = picker.querySelector('.fp-btn');
    const resolve = css => css.replace(/var\((--[\w-]+)\)/g, (m, v) => getComputedStyle(picker).getPropertyValue(v).trim() || 'inherit');
    let html = '', lastG = null;
    [...sel.options].forEach((o, i) => {
      if (o.dataset.g !== lastG) { lastG = o.dataset.g; html += `<div class="fp-group" role="presentation">${esc(lastG)}</div>`; }
      html += `<div class="fp-opt" role="option" id="fp-o${i}" data-i="${i}" aria-selected="${o.selected}" style="font-family:${esc(resolve(o.dataset.css))}">${esc(o.textContent)}</div>`;
    });
    fpList = document.createElement('div'); fpList.className = 'fp-list'; fpList.setAttribute('role', 'listbox'); fpList.tabIndex = -1;
    fpList.setAttribute('aria-label', 'Fonts'); fpList.innerHTML = html; fpList._btn = btn; fpList._sel = sel;
    document.body.appendChild(fpList);
    const r = btn.getBoundingClientRect(); const h = Math.min(380, innerHeight - 24);
    fpList.style.width = Math.max(240, r.width) + 'px'; fpList.style.maxHeight = h + 'px';
    fpList.style.left = Math.max(8, Math.min(r.left, innerWidth - fpList.offsetWidth - 8)) + 'px';
    const below = innerHeight - r.bottom - 12;
    fpList.style.top = (below >= Math.min(h, fpList.scrollHeight) || below > r.top ? r.bottom + 4 : Math.max(8, r.top - Math.min(h, fpList.scrollHeight) - 4)) + 'px';
    btn.setAttribute('aria-expanded', 'true');
    setActive(sel.selectedIndex); fpList.focus();
  }
  // Highlights the i-th option in the open font list.
  function setActive(i) {
    if (!fpList) return; const opts = fpList.querySelectorAll('.fp-opt'); i = Math.max(0, Math.min(opts.length - 1, i));
    opts.forEach(o => o.classList.toggle('active', +o.dataset.i === i)); fpList._active = i;
    const a = opts[i]; if (a) { fpList.setAttribute('aria-activedescendant', a.id); a.scrollIntoView({ block: 'nearest' }); }
  }
  // Picks the i-th font, updates the button, and fires the picker's change event.
  function chooseFont(i) {
    const sel = fpList._sel; closeFontList(true);
    if (sel.selectedIndex === i) return;
    sel.selectedIndex = i; sel.dispatchEvent(new Event('change', { bubbles: true }));
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('.fp-btn');
    if (b) { e.stopPropagation(); if (fpList && fpList._btn === b) closeFontList(); else openFontList(b.closest('.font-picker')); return; }
    const o = e.target.closest('.fp-opt'); if (o && fpList) { chooseFont(+o.dataset.i); return; }
    if (fpList && !e.target.closest('.fp-list')) closeFontList();
  }, true);
  document.addEventListener('keydown', e => {
    if (!fpList) {
      if (e.target.closest && e.target.closest('.fp-btn') && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); openFontList(e.target.closest('.font-picker')); }
      return;
    }
    const n = fpList.querySelectorAll('.fp-opt').length;
    if (e.key === 'ArrowDown') setActive(fpList._active + 1);
    else if (e.key === 'ArrowUp') setActive(fpList._active - 1);
    else if (e.key === 'Home') setActive(0);
    else if (e.key === 'End') setActive(n - 1);
    else if (e.key === 'Enter' || e.key === ' ') chooseFont(fpList._active);
    else if (e.key === 'Escape' || e.key === 'Tab') closeFontList(e.key === 'Escape');
    else if (e.key.length === 1) { const k = e.key.toLowerCase(); const opts = [...fpList.querySelectorAll('.fp-opt')]; const start = (fpList._active + 1) % n; for (let j = 0; j < n; j++) { const o = opts[(start + j) % n]; if (o.textContent.toLowerCase().startsWith(k)) { setActive(+o.dataset.i); break; } } }
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }, true);
  window.addEventListener('resize', () => closeFontList());

  /* ---------------- slides ---------------- */
  let SL = null;
  // The slide editor/renderer module (src/slides.js).
  const slides = () => SL || (SL = window.ClassbookSlides({ esc, sanitize, iconHTML, iconPicker, FONTS, uid, toast, fontPicker }));
  window.ClassbookSlidesDecorate = el => fillIcons(el);
  // True if a section has something to show (text, a picture or slide content).
  const hasContent = s => !!(plain(s.html) || /<img|data-icon/.test(s.html || '') || (s.type === 'slide' && slides().hasContent(s.slide)));
  // Short text preview of a section for menus and lists.
  const previewOf = s => s.type === 'slide' ? (slides().textOf(s.slide) || 'Slide') : (firstLine(s.html) || (/<img/i.test(s.html || '') ? 'Picture' : ''));
  // Opens the 16:9 slide editor for a 'slide' section.
  function editSlide(sec) {
    const c = course();
    slides().openEditor(sec.slide, { title: sec.label, themeStyle: themeStyle(c.theme), lookClass: lookClass(c.theme), onSave: sl => commit(() => { sec.slide = sl; }) });
  }

  /* ---------------- section helpers ---------------- */
  const typeOf = s => SECTION_TYPES[s.type] || SECTION_TYPES.custom;
  // CSS color for a section's left bar, from its type (theme variable --sec-<type>).
  const secColor = s => `var(--sec-${typeOf(s).color})`;
  // Creates an empty section of a type, with that type's default label, icon and visibility.
  function newSection(type, c, d) {
    const t = SECTION_TYPES[type] || SECTION_TYPES.custom;
    let label = t.label;
    if (type === 'nb' && c && d) {
      const unit = c.units.find(u => u.id === d.unitId); const num = unit ? (unit.code.match(/\d+/) || [''])[0] : '';
      const used = new Set();
      c.days.filter(x => x.unitId === d.unitId).forEach(x => x.sections.forEach(s => { const m = /NB(?: Entry)?\s*(\d)([A-Z])/i.exec(s.label + ' ' + plain(s.html)); if (m && m[1] === num) used.add(m[2].toUpperCase()); }));
      let letter = 'A'; while (used.has(letter)) letter = String.fromCharCode(letter.charCodeAt(0) + 1);
      if (num) label = `NB Entry ${num}${letter}`;
    }
    return { id: uid('s'), type, label, html: '', open: t.open, audience: t.teacher ? 'teacher' : 'all', carry: !!t.carry };
  }
  // Whether a collapsible section starts open in a given view (editor, student, present).
  function isOpenFor(s, ctx) {
    if (ctx === 'edit') return !state.editCollapsed[s.id];
    if (ctx === 'student') return state.open[s.id] != null ? state.open[s.id] : s.open;
    return true;
  }

  /* ---------------- agenda (Classic layout) ---------------- */
  function agendaHTML(c, d, ctx, opts = {}) {
    const unit = c.units.find(u => u.id === d.unitId) || { code: '', title: '' };
    const isToday = d.date === todayISO();
    const secs = ctx === 'edit' ? d.sections : d.sections.filter(s => s.audience !== 'teacher' && hasContent(s));
    const rows = secs.map((s, i) => {
      const open = isOpenFor(s, ctx);
      const now = d.now === s.id;
      const cls = ['row', open ? 'is-open' : '', now ? 'is-now' : '', s.audience === 'teacher' ? 'teacher-only' : ''].join(' ');
      let label; const ir = secIconRef(s, c);
      const ico = ir ? `<span class="sec-ic">${iconHTML(ir)}</span>` : '';
      if (ctx === 'edit') {
        label = `<button class="icon-btn" data-act="toggle-sec" data-id="${s.id}" aria-expanded="${open}" aria-label="${open ? 'Collapse' : 'Expand'} ${esc(s.label)}">${ICON.chev}</button>
          ${c.theme && c.theme.icons === false ? '' : `<button class="sec-ic pick" data-act="icon-pick" data-id="${s.id}" title="Change icon" aria-label="Change icon for ${esc(s.label)}">${ir ? iconHTML(ir) : '<span class="ic-empty">+</span>'}</button>`}
          <div style="flex:1;min-width:0"><div class="label-edit" contenteditable="plaintext-only" role="textbox" aria-label="Section name" data-label="${s.id}">${esc(s.label)}</div>
          ${s.audience === 'teacher' ? '<div class="teacher-tag">Teacher only</div>' : [!s.open ? 'Starts collapsed for students' : '', s.presentHide ? 'Hidden until revealed when presenting' : ''].filter(Boolean).map(t => `<div class="teacher-tag">${t}</div>`).join('')}</div>
          ${now ? '<span class="now-tag">Now</span>' : ''}`;
      } else if (ctx === 'present') {
        label = `${ico}<span class="label-text">${esc(s.label)}</span>${now ? '<span class="now-tag">Now</span>' : ''}`;
      } else {
        label = `<button class="label-btn" data-act="toggle-sec" data-id="${s.id}" data-ctx="${ctx}" aria-expanded="${open}">${ICON.chev}${ico}<span class="label-text">${esc(s.label)}</span></button>${now ? '<span class="now-tag">Now</span>' : ''}`;
      }
      let content;
      if (s.type === 'slide') {
        content = open
          ? `<div class="slide-wrap"${ctx === 'edit' ? ` data-act="slide-edit" data-id="${s.id}" title="Click to edit the slide"` : ''}>${slides().render(s.slide)}</div>${ctx === 'edit' ? `<div class="slide-actions"><button class="btn small" data-act="slide-edit" data-id="${s.id}">Edit slide</button></div>` : ''}`
          : `<div class="preview" data-act="toggle-sec" data-id="${s.id}"${ctx === 'edit' ? '' : ` data-ctx="${ctx}"`}>${esc(previewOf(s))}</div>`;
      } else if (ctx === 'edit') {
        content = open
          ? `<div class="rich" contenteditable="true" data-sec="${s.id}" data-placeholder="Add ${esc(s.label.toLowerCase())}…">${sanitize(s.html)}</div>`
          : `<div class="preview" data-act="toggle-sec" data-id="${s.id}">${esc(firstLine(s.html)) || '<i>Empty</i>'}</div>`;
      } else {
        content = open ? `<div class="rich">${sanitize(s.html)}</div>`
          : `<div class="preview" data-act="toggle-sec" data-id="${s.id}" data-ctx="${ctx}">${esc(firstLine(s.html))}</div><div class="rich" data-collapsed hidden>${sanitize(s.html)}</div>`;
      }
      const stds = (s.standards || []).map(id => (c.standards || []).find(x => x.id === id)).filter(Boolean);
      if (ctx === 'edit') content += `<div class="std-chips">${stds.map(x => `<button class="std-chip" data-act="std-quick" data-id="${s.id}" title="${esc(x.code + ': ' + (x.text || ''))}">${esc(x.code)}</button>`).join('')}<button class="std-add" data-act="std-quick" data-id="${s.id}" title="Tag standards for ${esc(s.label)}">+ Standard</button></div>`;
      else if (stds.length && c.showStandards && (c.stdPlace || 'bottom') === 'sections' && ctx !== 'present') content += `<div class="std-chips">${stds.map(x => `<span class="std-chip" title="${esc(x.text || '')}">${esc(x.code)}</span>`).join('')}</div>`;
      const tools = ctx === 'edit' ? `<div class="row-tools">
          <button class="icon-btn" data-act="move-sec" data-dir="-1" data-id="${s.id}" aria-label="Move up" ${i === 0 ? 'disabled' : ''}>${ICON.up}</button>
          <button class="icon-btn" data-act="move-sec" data-dir="1" data-id="${s.id}" aria-label="Move down" ${i === secs.length - 1 ? 'disabled' : ''}>${ICON.down}</button>
          <button class="icon-btn" data-act="sec-menu" data-id="${s.id}" aria-label="Section options">${ICON.more}</button></div>` : '';
      return `<div class="${cls}" data-row="${s.id}" style="--sec:${secColor(s)}"><div class="label">${label}</div><div class="content">${content}</div>${tools}</div>`;
    }).join('');
    const blocks = (c.blocks || '').trim();
    const where = [`${unit.code} ${unit.title}`.trim(), ctx === 'student' ? '' : c.title, ctx === 'student' ? '' : blocks ? (/[,&\s]/.test(blocks) ? `Blocks ${blocks}` : `Block ${blocks}`) : ''].filter(Boolean).map(esc).join(' · ');
    const pill = isToday ? '<span class="pill">Today</span>' : (opts.badge ? `<span class="pill quiet">${esc(opts.badge)}</span>` : '');
    const head = `<div class="agenda-head"><div class="head-title"><h2>${esc(fmtLong(d.date))}</h2><span class="when">${where}</span></div>
      <span class="head-end">${pill}${opts.extra || ''}</span></div>`;
    let foot = '';
    if (c.showStandards && (c.stdPlace || 'bottom') === 'bottom') {
      const seen = new Set(), all = [];
      secs.forEach(s => (s.standards || []).forEach(id => { if (seen.has(id)) return; const x = (c.standards || []).find(y => y.id === id); if (x) { seen.add(id); all.push(x); } }));
      if (all.length) foot = `<div class="std-strip" aria-label="Standards for this day"><span class="std-strip-h">Standards</span>${all.map(x => `<span class="std-strip-item" title="${esc(x.code + ': ' + (x.text || ''))}"><b>${esc(x.code)}</b>${x.text ? `<span>${esc(x.text)}</span>` : ''}</span>`).join('')}</div>`;
    }
    const add = ctx === 'edit' ? `<div class="add-row"><button class="btn small" data-act="add-sec">${ICON.plus} Add section</button></div>` : '';
    return `<article class="agenda" data-day="${d.id}">${head}<div class="rows">${rows || (ctx === 'edit' ? '' : '<div class="row"><div class="label"></div><div class="content" style="color:var(--muted)">Nothing posted for this day yet.</div></div>')}</div>${add}${foot}</article>`;
  }

  // CSS classes for a course's look settings (density, layout style, corners, icon style…).
  const lookClass = t => `style-${(t && t.style) || 'table'} corners-${(t && t.corners) || 'round'} icons-${(t && t.iconStyle) || 'tile'}`;

  /* ---------------- teacher app ---------------- */
  function topbarHTML() {
    const c = course();
    const sw = c ? (THEMES[c.theme.preset] || THEMES.clean).vars : THEMES.clean.vars;
    const swStyle = `background:${(c && c.theme.accent) || sw.accent};box-shadow:inset 0 -9px 0 ${sw.bg}`;
    return `<header class="topbar">
      <button class="icon-btn menu-toggle" data-act="toggle-sidebar" aria-label="Show days">${ICON.menu}</button>
      <div class="brand"><span class="brand-mark">${ICON.mark}</span><span class="hide-sm">Classbook</span></div>
      <button class="course-btn" data-act="course-menu" aria-haspopup="menu"><span class="swatch" style="${swStyle}"></span><span class="name">${esc(c ? c.title : 'No course')}</span>${ICON.down.replace('<svg', '<svg width="14" height="14"')}</button>
      <div class="seg" role="group" aria-label="View">
        <button data-act="mode" data-mode="edit" aria-pressed="${state.mode === 'edit'}">Edit</button>
        <button data-act="mode" data-mode="student" aria-pressed="${state.mode === 'student'}">Student view</button>
      </div>
      <div class="spacer"></div>
      <span class="save-state hide-sm" aria-live="polite">${state.saveState}</span><button class="drive-chip" data-act="drive" hidden></button>
      <button class="btn" data-act="theme" aria-label="Theme">${ICON.palette} <span class="hide-sm">Theme</span></button>
      <button class="btn" data-act="present" ${c ? '' : 'disabled'}>${ICON.play} <span class="hide-sm">Present</span></button>
      <button class="btn primary" data-act="share" ${c ? '' : 'disabled'}>${ICON.share} <span class="hide-sm">Share</span></button>
      ${store.kind !== 'demo' ? '<button class="icon-btn" data-act="account" aria-label="Account">' + ICON.more + '</button>' : ''}
    </header>`;
  }

  // Left sidebar: search box and units with their days and notebook entries.
  function sidebarHTML(c) {
    const q = state.search.trim().toLowerCase();
    let body;
    if (q) {
      const hits = c.days.filter(d => (fmtLong(d.date) + ' ' + d.sections.map(s => s.label + ' ' + plain(s.html)).join(' ')).toLowerCase().includes(q));
      body = `<div class="hint" style="padding:6px 8px;color:var(--ui-muted);font-size:13px">${hits.length} day${hits.length === 1 ? '' : 's'} match “${esc(state.search)}”</div><ul class="day-list" style="padding-left:0">${hits.map(dayItem).join('')}</ul>`;
    } else {
      body = c.units.map(u => {
        const ds = c.days.filter(d => d.unitId === u.id);
        const open = state.unitOpen[u.id] != null ? state.unitOpen[u.id] : ds.some(d => d.id === state.dayId);
        const nbs = []; ds.forEach(d => d.sections.forEach(s => { if (s.type === 'nb' || /^NB Entry/i.test(s.label)) nbs.push({ d, s }); }));
        return `<div class="unit"><div class="unit-row"><button class="unit-head" data-act="toggle-unit" data-id="${u.id}" aria-expanded="${open}">${ICON.chev}<span class="code">${esc(u.code)}</span><span class="t">${esc(u.title)}</span><span class="n">${ds.length}</span></button><button class="icon-btn unit-more" data-act="unit-menu" data-id="${u.id}" aria-label="Options for ${esc(u.code)} ${esc(u.title)}">${ICON.more}</button></div>
          ${open ? `<ul class="day-list">${ds.map(dayItem).join('') || '<li class="hint" style="padding:6px 8px;color:var(--ui-muted);font-size:13px">No days yet</li>'}</ul>
          ${nbs.length ? `<details class="nb-list"><summary>Notebook entries (${nbs.length})</summary><ul>${nbs.map(({ d, s }) => `<li><a href="#" data-act="go-day" data-id="${d.id}">${esc(s.label === 'NB Entry' ? (firstLine(s.html) || s.label) : s.label)}</a> <span style="color:var(--ui-muted)">${fmtShort(d.date)}</span></li>`).join('')}</ul></details>` : ''}` : ''}</div>`;
      }).join('');
    }
    return `<aside class="sidebar ${state.sidebarOpen ? 'open' : ''}" aria-label="Days">
      <div class="side-head">
        <button class="btn ghost small side-close" data-act="toggle-sidebar">Close</button>
        <button class="btn primary" data-act="new-day">${ICON.plus} New day</button>
        <label class="search">${ICON.search}<input type="search" data-input="search" placeholder="Search days, e.g. 3.4.2" value="${esc(state.search)}" aria-label="Search days"></label>
      </div>
      <nav class="side-scroll">${body}</nav></aside>`;
  }
  // One sidebar row: date, a preview of the day, and Today/Draft/Scheduled badges.
  function dayItem(d) {
    const dn = d.sections.find(s => s.type === 'donow');
    const pv = firstLine(dn ? dn.html : (d.sections[0] || {}).html) || '—';
    const badge = d.date === todayISO() ? '<span class="badge today">Today</span>' : d.status === 'draft' ? '<span class="badge draft">Draft</span>' : d.status === 'scheduled' ? '<span class="badge draft">Scheduled</span>' : '';
    return `<li><button class="day-item" data-act="go-day" data-id="${d.id}" aria-current="${d.id === state.dayId}"><span class="d">${fmtShort(d.date)}</span><span class="p">${esc(pv)}${badge}</span></button></li>`;
  }

  // The row above the agenda in the editor: date, unit, publish status and day actions.
  function dayToolsHTML(c, d) {
    return `<div class="day-tools">
      <span class="title">${esc(fmtLong(d.date))}</span>
      <input type="date" data-input="day-date" value="${d.date}" aria-label="Date">
      <select data-input="day-unit" aria-label="Unit">${c.units.map(u => `<option value="${u.id}" ${u.id === d.unitId ? 'selected' : ''}>${esc(u.code)} ${esc(u.title)}</option>`).join('')}</select>
      <select data-input="day-status" aria-label="Who can see this day">
        <option value="published" ${d.status === 'published' ? 'selected' : ''}>Published</option>
        <option value="draft" ${d.status === 'draft' ? 'selected' : ''}>Draft (hidden from students)</option>
        <option value="scheduled" ${d.status === 'scheduled' ? 'selected' : ''}>Scheduled</option>
      </select>
      ${d.status === 'scheduled' ? `<input type="datetime-local" data-input="day-publish" value="${esc(d.publishAt || (d.date + 'T07:00'))}" aria-label="Publish at">` : ''}
      <span class="spacer"></span>
      <button class="btn" data-act="dup-day">Copy to next class day</button>
      <button class="icon-btn" data-act="day-menu" aria-label="More day options">${ICON.more}</button>
    </div>`;
  }

  // Renders the teacher editor (top bar, sidebar, agenda, side panels).
  function renderTeacher() {
    const c = course();
    if (!c) {
      root.innerHTML = topbarHTML() + `<div class="empty"><h2>Create your first course</h2><p>Each course has its own agenda, theme and student link.</p>
        <p><button class="btn primary" data-act="new-course">${ICON.plus} New course</button> ${window.CLASSBOOK_SEED ? `<button class="btn" data-act="load-seed">Load ${esc(window.CLASSBOOK_SEED.label || 'the sample courses')}</button>` : ''}</p></div>`;
      return;
    }
    if (state.mode === 'student') { renderStudentPage(publicView(c), { preview: true }); return; }
    const d = day();
    root.innerHTML = `<div class="app">${topbarHTML()}<div class="workspace ${state.panel ? 'with-panel' : ''}">${sidebarHTML(c)}
      <main class="main themed ${lookClass(c.theme)}" style="${esc(themeStyle(c.theme))}">
        ${d ? dayToolsHTML(c, d).replace('class="day-tools"', 'class="day-tools" style="color:var(--ink)"') + agendaHTML(c, d, 'edit')
          : `<div class="empty" style="color:var(--muted)"><h2 style="color:var(--ink)">No days yet</h2><p>Start the first class day for ${esc(c.title)}.</p><button class="btn primary" data-act="new-day">${ICON.plus} New day</button></div>`}
      </main></div></div>`;
    decorate(root);
    const cur = root.querySelector('.day-item[aria-current="true"]'); if (cur) cur.scrollIntoView({ block: 'nearest' });
  }

  /* ---------------- student page ---------------- */
  function renderStudentPage(pub, { preview }) {
    pub = visibleNow(pub); registerLogos(pub.logos); state.studentBells = pub.bells || []; state.studentBellOffset = +pub.bellOffset || 0;
    const days = [...pub.days].sort((a, b) => a.date.localeCompare(b.date));
    const focus = state.shareDay ? days.find(d => d.id === state.shareDay) : null;
    const today = focus || currentDayOf(days);
    const q = state.search.trim().toLowerCase();
    const sizeCls = 'viewer-size-' + (state.viewer.size || 0);
    let list = '';
    if (q) {
      const hits = days.filter(d => (fmtLong(d.date) + ' ' + d.sections.map(s => s.label + ' ' + plain(s.html)).join(' ')).toLowerCase().includes(q)).reverse();
      list = `<div class="s-label">${hits.length} matching day${hits.length === 1 ? '' : 's'}</div><div class="s-days">${hits.map(d => sDay(pub, d)).join('')}</div>`;
    } else if (!focus) {
      const units = [...pub.units].reverse();
      list = units.map(u => {
        const ds = days.filter(d => d.unitId === u.id && (!today || d.id !== today.id)).reverse();
        if (!ds.length) return '';
        const open = state.sUnitOpen[u.id] != null ? state.sUnitOpen[u.id] : (today && today.unitId === u.id);
        return `<section class="s-unit"><button data-act="s-unit" data-id="${u.id}" aria-expanded="${open}">${ICON.chev}${esc(u.code)} ${esc(u.title)}<span class="n">${ds.length} day${ds.length === 1 ? '' : 's'}</span></button>
          ${open ? `<div class="s-days">${ds.map(d => sDay(pub, d)).join('')}</div>` : ''}</section>`;
      }).join('');
      list = `<label class="search">${ICON.search}<input type="search" data-input="s-search" placeholder="Search, e.g. 3.4.2 or NB Entry" value="${esc(state.search)}" aria-label="Search agendas"></label>` + list;
    }
    const banner = preview ? `<div class="student-banner"><span>Student view: this is what your share link shows. Drafts, scheduled days and teacher notes are hidden.</span><span class="spacer"></span><button class="btn small" data-act="mode" data-mode="edit">Back to editing</button></div>` : '';
    const html = `${banner}<div class="student themed ${lookClass(pub.theme)} ${sizeCls} ${state.viewer.easy ? 'viewer-easy' : ''} ${state.panel && preview ? 'with-panel' : ''}" style="${esc(themeStyle(pub.theme))};${state.viewer.easy ? '--body-font:Lexend,sans-serif;--head-font:Lexend,sans-serif' : ''}">
      <div class="student-wrap">
        <div class="student-head"><div><h1>${esc(pub.title)}</h1><div class="sub">${esc(pub.subtitle || '')}${pub.blocks ? ' · ' + esc(pub.blocks) + ' Block' : ''}</div></div>
          <div class="tools">${(pub.bells || []).length && pub.bellOnStudent !== false ? '<span class="bell-chip" data-bell hidden></span>' : ''}<button class="btn" data-act="viewer-menu">Display</button>${!preview ? '<button class="btn" data-act="print">Print</button>' : ''}</div></div>
        ${focus && !q ? `<p><a href="${esc(window.ClassbookGas ? window.ClassbookGas.studentLink(state.shareToken) : location.pathname + '?s=' + encodeURIComponent(state.shareToken || ''))}"${window.ClassbookGas ? ' target="_top"' : ''} style="color:var(--link)">See all days</a></p>` : ''}
        ${today && !q ? agendaHTML(pub, today, 'student', { badge: focus ? null : 'Latest class' }) : (!today ? '<div class="empty" style="color:var(--muted)"><h2 style="color:var(--ink)">No agendas posted yet</h2><p>Check back before class.</p></div>' : '')}
        ${list}
      </div></div>`;
    if (preview) root.innerHTML = `<div class="app" style="display:block;height:auto">${topbarHTML()}${html}</div>`;
    else root.innerHTML = html;
    document.body.style.background = 'var(--bg)';
    document.body.setAttribute('style', themeStyle(pub.theme) + ';background:var(--bg)');
    decorate(root);
  }
  // One day on the student page.
  function sDay(pub, d) {
    const open = !!state.sDayOpen[d.id];
    const dn = d.sections.find(s => s.type === 'donow') || d.sections[0];
    return `<div class="s-day"><button data-act="s-day" data-id="${d.id}" aria-expanded="${open}"><span class="dt">${esc(fmtLong(d.date))}</span><span class="pv">${esc(dn ? firstLine(dn.html) : '')}</span>${ICON.chev}</button>
      ${open ? agendaHTML(pub, d, 'student') : ''}</div>`;
  }

  /* ---------------- present mode ---------------- */
  function startPresent() {
    const c = course(); const d = day(); if (!c || !d) return;
    state.present = { revealed: new Set(), clock: setInterval(paintClock, 1000) };
    renderPresent();
    try { document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => { }); } catch (e) { }
  }
  // Section ids that start hidden in present mode and are revealed one at a time.
  function presentSteps(d) { return d.sections.filter(s => s.audience !== 'teacher' && hasContent(s) && s.presentHide).map(s => s.id); }
  // Draws present mode: the day scaled to fill the screen, plus the bottom toolbar. Re-run after any change while presenting.
  function renderPresent() {
    const c = course(); const d = day(); const p = state.present; if (!p || !d) return;
    let el = document.querySelector('.present');
    if (!el) { el = document.createElement('div'); el.className = 'present'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Presenting'); document.body.appendChild(el); }
    const pub = publicView(c); const pd = pub.days.find(x => x.id === d.id) || Object.assign({}, d, { sections: d.sections.filter(s => s.audience !== 'teacher' && hasContent(s)) });
    let html = agendaHTML(pub, pd, 'present', { extra: '<span class="timer" hidden></span><span class="bell" hidden></span><span class="clock"></span>' });
    const t = document.createElement('template'); t.innerHTML = html;
    t.content.querySelectorAll('.row').forEach(r => {
      const s = d.sections.find(x => x.id === r.dataset.row);
      if (s && s.presentHide && !p.revealed.has(s.id)) r.classList.add('is-hidden');
    });
    const art = t.content.querySelector('.agenda');
    let inner = art.innerHTML;
    if (p.focus) {
      const vis = pd.sections; const fs = vis.find(x => x.id === d.now) || vis[0];
      const head = t.content.querySelector('.agenda-head').outerHTML;
      if (fs) {
        const ir = secIconRef(fs, c);
        const body = fs.type === 'slide' ? `<div class="focus-slide">${slides().render(fs.slide)}</div>` : `<div class="focus-content rich">${sanitize(fs.html)}</div>`;
        inner = `${head}<div class="focus-body" style="--sec:${secColor(fs)}"><div class="focus-label">${ir ? `<span class="sec-ic">${iconHTML(ir)}</span>` : ''}<span>${esc(fs.label)}</span></div>${body}</div>`;
      } else inner = head;
    }
    el.innerHTML = `<div class="stage themed ${lookClass(c.theme)} ${p.focus ? 'is-focus' : ''}" style="${esc(themeStyle(c.theme))}">${inner}</div>
      <div class="present-hud" role="toolbar" aria-label="Presenting controls">${dayNavHUD(c, d)}${presentSteps(d).length ? '<button data-act="p-prev" title="Backspace or Page Up">Hide</button><button data-act="p-next" title="Space or Page Down">Reveal</button><span class="hud-sep"></span>' : ''}<button data-act="p-now-prev" title="Up arrow">▲ Now</button><button data-act="p-now-next" title="Down arrow">▼ Now</button><button data-act="p-focus" aria-pressed="${!!p.focus}" title="F key">${p.focus ? 'All sections' : 'Focus'} <kbd>F</kbd></button><span class="hud-sep"></span><span data-hudtimer>${timerHUD()}</span><button data-act="p-names" title="Pick a name or make groups (R key)">👥 Names <kbd>R</kbd></button><span class="hud-sep"></span>${countdownHUD(c)}<button data-act="p-exit" title="Esc key">Exit <kbd style="color:#b9c2d6;border-color:#4a5163">Esc</kbd></button></div>`;
    decorate(el); fitStage(); paintTimer(); paintClock(); fitRows(el);
    const tm = el.querySelector('.stage .timer'); if (tm) { tm.setAttribute('role', 'timer'); tm.addEventListener('click', () => timerAct('pause')); }
    const fsl = el.querySelector('.focus-slide');
    if (fsl) { const r = fsl.getBoundingClientRect(); const sc = r.width / fsl.offsetWidth || 1; const hh = r.height / sc; fsl.querySelector('.slide-frame').style.width = Math.min(fsl.offsetWidth, hh * 16 / 9) + 'px'; }
  }
  /* Moving between days (each day is one "slide") while presenting. */
  function dayNavHUD(c, d) {
    const i = c.days.findIndex(x => x.id === d.id), first = i <= 0, last = i >= c.days.length - 1;
    return `<span class="hud-days"><button data-act="p-day-prev" aria-label="Previous day" title="Previous day (← key)" aria-disabled="${first}">◀</button><button data-act="p-day-pick" aria-haspopup="menu" aria-expanded="false" title="Pick a day (G key)">${esc(fmtLong(d.date))} <span class="hud-caret">▾</span></button><button data-act="p-day-next" aria-label="Next day" title="Next day (→ key)" aria-disabled="${last}">▶</button></span><span class="hud-sep"></span>`;
  }
  // Jumps present mode to another day and resets that day's hidden sections.
  function presentGoDay(id) {
    const c = course(); const d = c && c.days.find(x => x.id === id); if (!d || !state.present) return;
    closePop(); state.dayId = d.id; state.present.revealed = new Set(); renderPresent();
    const pick = document.querySelector('.present-hud [data-act="p-day-pick"]'); if (pick) pick.focus();
  }
  // Previous/next day in present mode (← → keys and the toolbar arrows).
  function presentStepDay(dir) {
    const c = course(); const i = c.days.findIndex(x => x.id === state.dayId); const t = c.days[i + dir];
    if (t) presentGoDay(t.id); else toast(dir < 0 ? 'This is the first day in the course.' : 'This is the last day in the course.');
  }
  // The 'pick a day' list above the toolbar date, grouped by unit.
  function presentDayMenu(anchor) {
    const c = course(); const today = c.days.find(x => x.date === todayISO());
    const units = c.units.map(u => ({ u, ds: c.days.filter(x => x.unitId === u.id) })).filter(g => g.ds.length);
    const loose = c.days.filter(x => !c.units.some(u => u.id === x.unitId)); if (loose.length) units.push({ u: { title: 'Other days' }, ds: loose });
    const item = x => {
      const dn = x.sections.find(sc => sc.type === 'donow'); const pv = firstLine(dn ? dn.html : (x.sections[0] || {}).html) || '';
      const tag = x.date === todayISO() ? '<span class="dp-tag today">Today</span>' : x.status === 'draft' ? '<span class="dp-tag">Draft</span>' : x.status === 'scheduled' ? '<span class="dp-tag">Scheduled</span>' : '';
      return `<button class="item dp-item" role="menuitem" data-pop="${esc(x.id)}" aria-current="${x.id === state.dayId}"><span class="dp-date">${esc(fmtLong(x.date))}</span><span class="dp-prev">${esc(pv)}</span>${tag}</button>`;
    };
    const html = `${today && today.id !== state.dayId ? `<button class="item dp-today" data-pop="${esc(today.id)}">Jump to today</button><hr>` : ''}<div class="dp-scroll">${units.map(g => `<div class="dp-unit">${esc([g.u.code, g.u.title].filter(Boolean).join(' '))}</div>${g.ds.map(item).join('')}`).join('')}</div>`;
    openPop(anchor, html, id => { presentGoDay(id); });
    if (popEl) {
      popEl.classList.add('day-pop'); anchor.setAttribute('aria-expanded', 'true');
      const r = anchor.getBoundingClientRect(); popEl.style.top = Math.max(8, r.top - popEl.offsetHeight - 8) + 'px';
      popEl.style.left = Math.max(8, Math.min(innerWidth - popEl.offsetWidth - 8, r.left + r.width / 2 - popEl.offsetWidth / 2)) + 'px';
      const cur = popEl.querySelector('[aria-current="true"]'); if (cur) { cur.scrollIntoView({ block: 'center' }); cur.focus(); }
    }
  }
  /* If a day has more text than fits on the projector, shrink the sections a little at a time instead of cutting text off. */
  document.addEventListener('load', e => { if (e.target.tagName === 'IMG' && e.target.closest('.stage')) { const st = e.target.closest('.present') || document.querySelector('.present'); if (st) fitRows(st); } }, true);
  // Shrinks pictures, spacing, then text, a little at a time, until the day fits the projector without scrolling.
  function fitRows(el) {
    const rows = el.querySelector('.stage .rows'); if (!rows) return;
    const stage = el.querySelector('.stage');
    rows.style.fontSize = ''; stage.style.removeProperty('--space'); rows.style.removeProperty('--imgmax');
    const over = () => rows.scrollHeight > rows.clientHeight + 1;
    // Pictures give up room first, so the text stays readable from the back row.
    if (rows.querySelector('img')) { let im = 16; while (over() && im > 3) { im -= 0.5; rows.style.setProperty('--imgmax', im + 'em'); } }
    let sp = parseFloat(getComputedStyle(stage).getPropertyValue('--space')) || 1;
    while (over() && sp > 0.5) { sp = Math.round((sp - 0.1) * 100) / 100; stage.style.setProperty('--space', sp); }
    let f = 1;
    while (over() && f > 0.45) { f = Math.round((f - 0.03) * 100) / 100; rows.style.fontSize = f + 'em'; }
  }
  // Scales the 1600×900 stage to the window, leaving room for the toolbar.
  function fitStage() {
    const st = document.querySelector('.stage'); if (!st) return;
    const hud = document.querySelector('.present-hud'); const room = hud ? hud.offsetHeight + 20 : 0;
    const s = Math.min(innerWidth / 1600, (innerHeight - room) / 900);
    st.style.top = `calc(50% - ${room / 2}px)`; st.style.transform = `translate(-50%, -50%) scale(${s})`;
  }
  let hudTimer = null;
  document.addEventListener('mousemove', () => {
    const hud = document.querySelector('.present-hud'); if (!hud) return;
    hud.classList.remove('sleep'); clearTimeout(hudTimer); hudTimer = setTimeout(() => { const h = document.querySelector('.present-hud'); if (h) h.classList.add('sleep'); }, 5000);
  });
  // Keyboard shortcuts while presenting. Returns true if it handled the key. Ignores keys while a dialog is open or a text box has focus.
  function presentKey(e) {
    const p = state.present; if (!p) return false;
    // Typing in a box, or any open window (countdowns, timer, names, chimes…), keeps its keys: Space types a space, arrows move the cursor.
    if (document.querySelector('.scrim')) return false;
    if (e.target && e.target.closest && e.target.closest('input,textarea,select,[contenteditable="true"]')) return false;
    const d = day(); const steps = presentSteps(d);
    if (document.querySelector('.cd-spot')) {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { closeSpotlight(); e.preventDefault(); return true; }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { const list = shownCountdowns(course()); const cur = document.querySelector('.cd-spot [data-csgo][aria-current="true"]'); const k = cur ? list.findIndex(x => x.id === cur.dataset.csgo) : 0; const nx = list[(k + (e.key === 'ArrowRight' ? 1 : list.length - 1)) % list.length]; if (nx && list.length > 1) showSpotlight(nx.id); e.preventDefault(); return true; }
      closeSpotlight();
    }
    if (popEl && popEl.classList.contains('day-pop')) {
      if (e.key === 'Escape') { closePop(); e.preventDefault(); return true; }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const its = [...popEl.querySelectorAll('[data-pop]')]; const k = its.indexOf(document.activeElement); const n = its[Math.max(0, Math.min(its.length - 1, k + (e.key === 'ArrowDown' ? 1 : -1)))]; if (n) n.focus(); e.preventDefault(); return true; }
      if (e.key === 'Enter' || e.key === ' ') return false; // let the focused day button handle it
    }
    // ← → move between days; ↑ ↓ move "Now"; Space / Page Down reveal and Backspace / Page Up hide (presentation clickers send Page keys).
    if (['ArrowLeft', 'ArrowRight', '[', ']'].includes(e.key) && !e.altKey && !e.ctrlKey && !e.metaKey) { presentStepDay(e.key === 'ArrowLeft' || e.key === '[' ? -1 : 1); e.preventDefault(); return true; }
    if (e.key.toLowerCase() === 'g' && !e.ctrlKey && !e.metaKey) { const b = document.querySelector('.present-hud [data-act="p-day-pick"]'); if (b) presentDayMenu(b); e.preventDefault(); return true; }
    if (!steps.length && [' ', 'PageDown', 'PageUp'].includes(e.key)) { moveNow(e.key === 'PageUp' ? -1 : 1); e.preventDefault(); return true; }
    if ([' ', 'PageDown', 'Enter', 'Reveal'].includes(e.key)) { const next = steps.find(id => !p.revealed.has(id)); if (next) p.revealed.add(next); renderPresent(); }
    else if (['PageUp', 'Backspace', 'Hide'].includes(e.key)) { const shown = steps.filter(id => p.revealed.has(id)); if (shown.length) p.revealed.delete(shown[shown.length - 1]); renderPresent(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key.toLowerCase() === 'n') moveNow(e.key === 'ArrowUp' ? -1 : 1);
    else if (e.key.toLowerCase() === 't') toggleTimer();
    else if (e.key.toLowerCase() === 'p' && state.timer) timerAct('pause');
    else if ((e.key === '+' || e.key === '=') && state.timer) timerAct('plus');
    else if ((e.key === '-' || e.key === '_') && state.timer) timerAct('minus');
    else if (e.key.toLowerCase() === 'f') toggleFocus();
    else if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey) namesDialog();
    else if (e.key.toLowerCase() === 'c' && !e.ctrlKey && !e.metaKey) { const list = shownCountdowns(course()); if (list.length) showSpotlight(list[0].id); else countdownDialog(); }
    else if (e.key === 'Escape') stopPresent();
    else return false;
    e.preventDefault(); return true;
  }
  // Moves the 'Now' marker to the previous/next visible section (↑ ↓ keys).
  function moveNow(dir) {
    const d = day(); const vis = d.sections.filter(s => s.audience !== 'teacher' && hasContent(s));
    let i = vis.findIndex(s => s.id === d.now); i = i < 0 ? (dir > 0 ? 0 : vis.length - 1) : Math.max(0, Math.min(vis.length - 1, i + dir));
    const target = vis[i]; if (!target) return;
    commit(() => { d.now = target.id; }, { render: false, history: false });
    if (target.presentHide) state.present && state.present.revealed.add(target.id);
    renderPresent();
  }
  // Focus mode: only the 'Now' section, filling the screen (F key).
  function toggleFocus() {
    const p = state.present; const d = day(); p.focus = !p.focus;
    if (p.focus && !d.now) { const first = d.sections.find(s => s.audience !== 'teacher' && hasContent(s)); if (first) commit(() => { d.now = first.id; }, { render: false, history: false }); }
    renderPresent();
  }
  /* ---------------- timer ---------------- */
  const TIMER_PREFS = Object.assign({ sound: 'chime', volume: 0.7, warn: true, last: 300000 }, LS.get('classbook.timer', {}));
  if (TIMER_PREFS.last < 1000) TIMER_PREFS.last = 300000;
  const SOUNDS = [['chime', 'Chime'], ['bells', 'Bells'], ['marimba', 'Marimba'], ['gong', 'Soft gong'], ['none', 'No sound']];
  let audioCtx = null;
  // Shared Web Audio context, created/resumed on a user gesture (browsers block sound before one).
  function audio() {
    try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); if (audioCtx.state === 'suspended') audioCtx.resume(); } catch (e) { audioCtx = null; }
    return audioCtx;
  }
  /* Notes are made in the browser, so there are no sound files to load. */
  function tone(ctx, freq, start, dur, vol, type = 'sine', partials = [[1, 1]]) {
    const out = ctx.createGain(); out.connect(ctx.destination);
    out.gain.setValueAtTime(0.0001, start); out.gain.exponentialRampToValueAtTime(vol, start + 0.012); out.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    partials.forEach(([ratio, amp]) => { const o = ctx.createOscillator(); const g = ctx.createGain(); o.type = type; o.frequency.value = freq * ratio; g.gain.value = amp; o.connect(g); g.connect(out); o.start(start); o.stop(start + dur + 0.05); });
  }
  // Plays a synthesized sound by name (chime, bells, marimba, gong, westminster…); short=true plays a soft ding.
  function playSound(kind, volume, short) {
    const ctx = audio(); if (!ctx || kind === 'none') return;
    const v = Math.max(0.02, Math.min(1, volume)) * 0.35, t = ctx.currentTime + 0.03;
    const bell = [[1, 1], [2.01, 0.35], [3.98, 0.12]];
    if (short) { tone(ctx, 1046.5, t, 0.9, v * 0.7, 'sine', bell); return; }
    if (kind === 'chime') [659.25, 783.99, 1046.5].forEach((f, k) => tone(ctx, f, t + k * 0.22, 1.8, v, 'sine', bell));
    if (kind === 'bells') [0, 1].forEach(r => [1046.5, 783.99].forEach((f, k) => tone(ctx, f, t + r * 0.9 + k * 0.32, 1.6, v, 'sine', [[1, 1], [2.76, 0.3], [5.4, 0.1]])));
    if (kind === 'marimba') [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((f, k) => tone(ctx, f, t + k * 0.13, 0.45, v * 1.1, 'sine', [[1, 1], [4, 0.2]]));
    if (kind === 'westminster' || kind === 'westminster-short') westminster(ctx, t, v, kind === 'westminster-short' ? 2 : 4);
    if (kind === 'gong') { tone(ctx, 196, t, 3.6, v * 1.2, 'sine', [[1, 1], [2.4, 0.4], [3.9, 0.2], [5.1, 0.1]]); tone(ctx, 392, t + 0.05, 2.4, v * 0.4, 'sine'); }
  }
  /* The Westminster Quarters, as tower clocks play them before the hour: four phrases of four notes (E major).
     The short version is the first two phrases. Bell-like tone: a strong fundamental with quickly fading overtones. */
  function westminster(ctx, t, v, phrases) {
    const G = 830.61, F = 739.99, E = 659.25, B = 493.88;
    const tune = [[E, G, F, B], [E, F, G, E], [G, E, F, B], [B, F, G, E]].slice(0, phrases);
    const tubular = [[1, 1], [2.0, 0.42], [3.0, 0.2], [4.16, 0.1], [5.43, 0.05]];
    let at = t;
    tune.forEach(ph => { ph.forEach((f, k) => { const long = k === 3; tone(ctx, f, at, long ? 3.2 : 2.2, v * (long ? 1 : 0.9), 'sine', tubular); at += long ? 1.3 : 0.62; }); at += 0.35; });
  }
  state.timer = null;
  // Milliseconds left on the classroom timer (0 if none).
  const timerLeft = () => { const t = state.timer; if (!t) return 0; return Math.max(0, t.paused ? t.remaining : t.endAt - Date.now()); };
  // Milliseconds → 'm:ss' for the timer.
  const fmtClock = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };
  // Starts the classroom timer and remembers the length for next time.
  function startTimer(ms, label) {
    audio(); // unlock sound while we still have the click
    state.timer = { total: ms, endAt: Date.now() + ms, remaining: ms, paused: false, label: label || '', done: false, warned: ms <= 61000 };
    TIMER_PREFS.last = ms; LS.set('classbook.timer', TIMER_PREFS); refreshTimerUI();
  }
  // Timer controls: pause/resume, ±1 minute, stop.
  function timerAct(kind) {
    const t = state.timer; if (!t) return;
    if (kind === 'pause') { if (t.done) { state.timer = null; } else if (t.paused) { t.endAt = Date.now() + t.remaining; t.paused = false; } else { t.remaining = timerLeft(); t.paused = true; } }
    if (kind === 'plus' || kind === 'minus') {
      const d = kind === 'plus' ? 60000 : -60000; const left = Math.max(1000, timerLeft() + d);
      t.done = false; t.total = Math.max(t.total, left); t.warned = left <= 61000;
      if (t.paused) t.remaining = left; else t.endAt = Date.now() + left;
    }
    if (kind === 'stop') state.timer = null;
    refreshTimerUI();
  }
  // Timer buttons for the present-mode toolbar.
  function timerHUD() {
    const t = state.timer; if (!t) return '<button data-act="p-timer" title="T key">⏱ Timer <kbd>T</kbd></button>';
    return `<button data-act="t-pause" title="P key">${t.done ? '✓ Dismiss' : t.paused ? '▶ Resume' : '❚❚ Pause'} <kbd>P</kbd></button><button data-act="t-minus" title="− key">−1 min</button><button data-act="t-plus" title="+ key">+1 min</button><button data-act="p-timer" title="T key">⏱ New</button>`;
  }
  // Redraws the timer controls (toolbar while presenting, floating pill otherwise).
  function refreshTimerUI() {
    const hud = document.querySelector('.present-hud [data-hudtimer]'); if (hud) hud.innerHTML = timerHUD();
    let fl = document.querySelector('.timer-float');
    if (state.timer && !state.present) {
      if (!fl) { fl = document.createElement('div'); fl.className = 'timer-float'; fl.setAttribute('role', 'timer'); document.body.appendChild(fl); }
      const t = state.timer;
      fl.innerHTML = `<button class="tf-time" data-act="t-pause" title="${t.done ? 'Dismiss' : t.paused ? 'Resume' : 'Pause'}"><span data-timer-text></span><small>${esc(t.label || 'Timer')}</small></button>
        <button class="icon-btn" data-act="t-minus" aria-label="One minute less">−1</button><button class="icon-btn" data-act="t-plus" aria-label="One minute more">+1</button><button class="icon-btn" data-act="t-stop" aria-label="Stop timer">✕</button><i class="tf-bar" data-timer-bar></i>`;
    } else if (fl) fl.remove();
    paintTimer();
  }
  // Updates the timer text and bar every 250 ms; plays the warning and end sounds.
  function paintTimer() {
    const t = state.timer; const left = timerLeft();
    if (t && !t.paused && !t.done) {
      if (left <= 0) { t.done = true; t.remaining = 0; playSound(TIMER_PREFS.sound, TIMER_PREFS.volume); refreshTimerUI(); return; }
      if (TIMER_PREFS.warn && !t.warned && left <= 60000) { t.warned = true; playSound(TIMER_PREFS.sound, TIMER_PREFS.volume, true); }
    }
    document.querySelectorAll('.present .timer').forEach(el => {
      el.hidden = !t; if (!t) return;
      if (!el.firstChild || !el.querySelector('.t-time')) el.innerHTML = '<span class="t-label"></span><span class="t-time"></span><span class="t-bar"><i></i></span>';
      el.querySelector('.t-label').textContent = t.done ? '' : (t.label || '');
      el.querySelector('.t-time').textContent = t.done ? 'Time’s up' : fmtClock(left);
      el.querySelector('.t-bar i').style.width = (t.total ? (1 - left / t.total) * 100 : 0) + '%';
      el.classList.toggle('paused', !!t.paused); el.classList.toggle('warn', !t.done && left <= 60000); el.classList.toggle('done', !!t.done);
      el.title = t.done ? 'Click to dismiss' : t.paused ? 'Paused. Click to resume' : 'Click to pause';
    });
    const txt = document.querySelector('.timer-float [data-timer-text]');
    if (txt) {
      txt.textContent = t.done ? 'Time’s up' : (t.paused ? 'Paused ' : '') + fmtClock(left);
      const fl = txt.closest('.timer-float'); fl.classList.toggle('warn', !t.done && left <= 60000); fl.classList.toggle('done', !!t.done);
      const bar = fl.querySelector('[data-timer-bar]'); if (bar) bar.style.width = (t.total ? (1 - left / t.total) * 100 : 0) + '%';
    }
  }
  setInterval(() => { if (state.timer) paintTimer(); }, 250);
  // Opens the timer dialog (presets, custom time, label, sound, volume).
  function toggleTimer() {
    const d = day();
    const labels = [...new Set([...(d ? d.sections.filter(s => s.audience !== 'teacher').map(s => s.label) : []), 'Partner work', 'Break', 'Clean up'])].slice(0, 9);
    const last = TIMER_PREFS.last || 300000;
    openDialog('Timer', `
      <div class="look-label">Start now</div>
      <div class="t-presets">${[1, 2, 3, 5, 7, 10, 15, 20].map(m => `<button class="btn" data-tq="${m * 60}">${m} min</button>`).join('')}</div>
      <div class="grid2" style="margin-top:16px">
        <div class="field"><span>Or set your own</span><div class="t-custom"><input type="number" min="0" max="180" value="${Math.floor(last / 60000)}" data-f="m" aria-label="Minutes"><b>min</b><input type="number" min="0" max="59" value="${Math.round(last / 1000) % 60}" data-f="s" aria-label="Seconds"><b>sec</b></div></div>
        <label class="field"><span>Label (optional)</span><input type="text" data-f="label" placeholder="Do Now" list="t-labels"><datalist id="t-labels">${labels.map(l => `<option value="${esc(l)}">`).join('')}</datalist></label>
      </div>
      <div class="t-chips">${labels.map(l => `<button type="button" class="std-day" data-tl="${esc(l)}">${esc(l)}</button>`).join('')}</div>
      <div class="look-label" style="margin-top:18px">Sound when time is up</div>
      <div class="seg wide t-sounds">${SOUNDS.map(([k, l]) => `<button type="button" data-ts="${k}" aria-pressed="${TIMER_PREFS.sound === k}">${l}</button>`).join('')}</div>
      <div class="range-row"><span>Volume</span><input type="range" min="5" max="100" value="${Math.round(TIMER_PREFS.volume * 100)}" data-f="vol" aria-label="Volume"><button type="button" class="btn small" data-ttest>▶ Play</button></div>
      <label class="check"><input type="checkbox" data-f="warn" ${TIMER_PREFS.warn ? 'checked' : ''}><span>Soft ping when 1 minute is left</span></label>`, 'Start timer', box => {
      const ms = ((+box.querySelector('[data-f=m]').value || 0) * 60 + (+box.querySelector('[data-f=s]').value || 0)) * 1000;
      if (ms < 1000) { toast('Set at least a few seconds'); return false; }
      startTimer(ms, box.querySelector('[data-f=label]').value.trim());
    }, {
      wide: true, onMount(box, close) {
        box.addEventListener('click', e => {
          const q = e.target.closest('[data-tq]'); if (q) { close(); startTimer(+q.dataset.tq * 1000, box.querySelector('[data-f=label]').value.trim()); return; }
          const l = e.target.closest('[data-tl]'); if (l) { box.querySelector('[data-f=label]').value = l.dataset.tl; return; }
          const sd = e.target.closest('[data-ts]'); if (sd) { TIMER_PREFS.sound = sd.dataset.ts; LS.set('classbook.timer', TIMER_PREFS); box.querySelectorAll('[data-ts]').forEach(b => b.setAttribute('aria-pressed', b.dataset.ts === TIMER_PREFS.sound)); playSound(TIMER_PREFS.sound, TIMER_PREFS.volume); return; }
          if (e.target.closest('[data-ttest]')) playSound(TIMER_PREFS.sound === 'none' ? 'chime' : TIMER_PREFS.sound, TIMER_PREFS.volume);
        });
        box.querySelector('[data-f=vol]').addEventListener('change', e => { TIMER_PREFS.volume = e.target.value / 100; LS.set('classbook.timer', TIMER_PREFS); playSound(TIMER_PREFS.sound === 'none' ? 'chime' : TIMER_PREFS.sound, TIMER_PREFS.volume, true); });
        box.querySelector('[data-f=warn]').addEventListener('change', e => { TIMER_PREFS.warn = e.target.checked; LS.set('classbook.timer', TIMER_PREFS); });
      }
    });
  }
  // Updates the clock in present mode (and the bell countdown) once a second.
  function paintClock() {
    const el = document.querySelector('.present .clock'); if (!el) return;
    const t = new Date(); const h = t.getHours() % 12 || 12;
    const txt = `${h}:${pad(t.getMinutes())} ${t.getHours() < 12 ? 'AM' : 'PM'}`;
    if (el.textContent !== txt) el.textContent = txt;
    paintBells();
  }
  // Leaves present mode and fullscreen.
  function stopPresent() {
    if (!state.present) return; clearInterval(state.present.clock); state.present = null;
    const el = document.querySelector('.present'); if (el) el.remove();
    try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) { }
    render();
  }

  /* ---------------- popovers, dialogs, toasts ---------------- */
  let popEl = null;
  // Closes the open popover menu, if any.
  function closePop() { if (popEl) { popEl.remove(); popEl = null; } }
  // Opens a popover menu next to an anchor. onClick(value, el, event) runs for [data-pop] items; return true to keep it open.
  function openPop(anchor, html, onClick) {
    closePop();
    popEl = document.createElement('div'); popEl.className = 'pop'; popEl.setAttribute('role', 'menu'); popEl.innerHTML = html;
    document.body.appendChild(popEl);
    const r = anchor.getBoundingClientRect(); const w = popEl.offsetWidth; const h = popEl.offsetHeight;
    let x = Math.min(r.left, innerWidth - w - 8); let y = r.bottom + 6; if (y + h > innerHeight - 8) y = Math.max(8, r.top - h - 6);
    popEl.style.left = Math.max(8, x) + 'px'; popEl.style.top = y + 'px';
    popEl.addEventListener('click', e => { const it = e.target.closest('[data-pop]'); if (it) { const keep = onClick(it.dataset.pop, it, e); if (!keep) closePop(); } });
    popEl.addEventListener('change', e => { const it = e.target.closest('[data-pop]'); if (it) onClick(it.dataset.pop, it, e); });
    const first = popEl.querySelector('button,input,select'); if (first) first.focus();
  }
  // Modal dialog. onOk(box) runs on the main button; return false to keep the dialog open. opts: wide, danger, noCancel, onMount(box, close). Returns { box, close }.
  function openDialog(title, body, okLabel, onOk, opts = {}) {
    closePop();
    const scrim = document.createElement('div'); scrim.className = 'scrim';
    scrim.innerHTML = `<div class="dialog ${opts.wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header><h2>${esc(title)}</h2><button class="icon-btn" data-x aria-label="Close">✕</button></header>
      <div class="body">${body}</div><footer>${opts.noCancel ? '' : `<button class="btn" data-x>${okLabel ? 'Cancel' : 'Close'}</button>`}${okLabel ? `<button class="btn ${opts.danger ? 'danger' : 'primary'}" data-ok>${esc(okLabel)}</button>` : ''}</footer></div>`;
    document.body.appendChild(scrim);
    const box = scrim.querySelector('.dialog');
    const close = () => { scrim.remove(); document.removeEventListener('keydown', onKey, true); };
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('keydown', onKey, true);
    scrim.addEventListener('click', async e => {
      if (e.target === scrim || e.target.closest('[data-x]')) close();
      else if (e.target.closest('[data-ok]')) { const r = await onOk(box); if (r !== false) close(); }
    });
    if (opts.onMount) opts.onMount(box, close);
    const f = box.querySelector('input,select,textarea,[data-ok]'); if (f) f.focus();
    return { box, close };
  }
  // A yes/no dialog with a red confirm button.
  function confirmDialog(title, msg, okLabel, fn) { openDialog(title, `<p>${msg}</p>`, okLabel, () => { fn(); }, { danger: true }); }
  let toastTimer;
  // Short message at the bottom of the screen, with an optional action button (e.g. Undo).
  function toast(msg, actionLabel, action) {
    document.querySelectorAll('.toast').forEach(t => t.remove());
    const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status');
    t.innerHTML = `<span>${esc(msg)}</span>${actionLabel ? `<button>${esc(actionLabel)}</button>` : ''}`;
    if (actionLabel) t.querySelector('button').onclick = () => { t.remove(); action(); };
    document.body.appendChild(t); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.remove(), actionLabel ? 7000 : 2600);
  }

  /* ---------------- dialogs: theme, share, course ---------------- */
  /* ---------------- look panel: themes, text, layout ---------------- */
  state.panelTab = 'themes'; state.themeFilter = 'all';
  // Markup for a segmented control in the look panel.
  function seg(name, value, options) {
    return `<div class="seg wide" role="group">${options.map(([v, l]) => `<button data-look="${name}" data-val="${v}" aria-pressed="${String(value) === String(v)}">${l}</button>`).join('')}</div>`;
  }
  // The Theme side panel: themes, accent, fonts, text size, density, layout, icons.
  function lookPanelHTML(c) {
    const t = c.theme; const tab = state.panelTab;
    const base = (THEMES[t.preset] || THEMES.clean).vars;
    let body = '';
    if (tab === 'themes') {
      const list = Object.entries(THEMES).filter(([, th]) => state.themeFilter === 'all' || (state.themeFilter === 'dark') === !!th.dark);
      const accents = `<button data-look="accent" data-val="" aria-pressed="${!t.accent}" title="Theme’s own color" class="acc-auto" style="background:${base.accent}"><span>Auto</span></button>` +
        ACCENTS.map(a => `<button data-look="accent" data-val="${a}" aria-pressed="${t.accent === a}" aria-label="Accent ${a}" style="background:${a}"></button>`).join('') +
        `<label class="acc-custom" title="Pick any color"><input type="color" data-look-input="accent" value="${t.accent || base.accent}"><span>Custom</span></label>`;
      body = `<div class="look-group"><div class="look-label">Accent color</div><div class="color-row">${accents}</div>
          <p class="look-help">Colors the date underline, Do Now bar, Today and Now tags, links and lesson numbers.</p></div>
        <div class="look-group"><div class="look-label">Theme <span class="look-count">${Object.keys(THEMES).length}</span></div>
          ${seg('filter', state.themeFilter, [['all', 'All'], ['dark', 'Dark'], ['light', 'Light']])}
          <div class="theme-grid">${list.map(([k, th]) => {
            const v = th.vars;
            return `<button class="theme-card" data-look="preset" data-val="${k}" aria-pressed="${t.preset === k}" title="${esc(th.blurb)}">
              <div class="mini" style="background:${v.surface};background-image:${esc(v.pattern)};background-size:${v['pattern-size'] || 'auto'}">
                <div class="l" style="background:${v['label-bg']}"><i style="background:${v['sec-donow']}"></i><i style="background:${v['sec-today']}"></i><i style="background:${v['sec-readings']}"></i></div>
                <div class="c"><b style="font-family:${esc(v['head-font'])};color:${v.ink}">Aa</b><i style="background:${v.muted};width:70%"></i><i style="background:${v.lesson};width:35%"></i></div></div>
              <div class="meta"><b>${esc(th.name)}</b></div></button>`;
          }).join('')}</div></div>`;
    } else if (tab === 'text') {
      const fontSel = (name, cur) => { const def = base[name === 'headFont' ? 'head-font' : 'body-font']; return fontPicker(`data-look-input="${name}"`, cur || '', [['', `Theme default${firstFamily(def) ? ' (' + firstFamily(def) + ')' : ''}`, def]]); };
      const pct = Math.round((+t.scale || 1) * 100);
      body = `<div class="look-group"><div class="look-label">Heading font</div>${fontSel('headFont', t.headFont)}
          <div class="font-sample" style="font-family:${esc(t.headFont ? FONTS[t.headFont] : base['head-font'])}">Do Now · Fri, Dec 11</div></div>
        <div class="look-group"><div class="look-label">Body font</div>${fontSel('bodyFont', t.bodyFont)}
          <div class="font-sample body" style="font-family:${esc(t.bodyFont ? FONTS[t.bodyFont] : base['body-font'])}">3.4.1 Read and complete the firewall rules activity.</div></div>
        <div class="look-group"><div class="look-label">Text size <span class="look-count" data-scale-label>${pct}%</span></div>
          <div class="range-row"><span style="font-size:13px">A</span><input type="range" min="80" max="160" step="5" value="${pct}" data-look-input="scale" aria-label="Text size"><span style="font-size:20px">A</span></div>
          <button class="btn small" data-look="scale-reset">Reset to 100%</button>
          <p class="look-help">Applies to the agenda, Student view and present mode. Students can also enlarge text on their own device.</p></div>`;
    } else {
      body = `<div class="look-group"><div class="look-label">Spacing</div>${seg('density', ({ roomy: 'comfortable' }[t.density] || t.density || 'comfortable'), [['compact', 'Compact'], ['comfortable', 'Comfortable'], ['spacious', 'Spacious']])}
          <p class="look-help">Compact fits more on one projector screen. Spacious is easier to read from the back of the room.</p></div>
        <div class="look-group"><div class="look-label">Section style</div>${seg('style', t.style || 'table', [['table', 'Table'], ['cards', 'Cards']])}
          <p class="look-help">Table matches your slides. Cards gives each section its own panel.</p></div>
        <div class="look-group"><div class="look-label">Section icons</div>${seg('icons', t.icons === false ? 'hide' : 'show', [['show', 'Show'], ['hide', 'Hide']])}
          ${t.icons === false ? '' : `<div class="look-sub">Size</div>${seg('iconSize', t.iconSize || 'medium', [['small', 'Small'], ['medium', 'Medium'], ['large', 'Large'], ['xl', 'X-Large']])}
          <div class="look-sub">Style</div>${seg('iconStyle', t.iconStyle || 'tile', [['tile', 'Tile'], ['plain', 'Plain']])}`}
          <p class="look-help">Large or Extra large is easiest to see from the back row in present mode. Click a section’s icon in Edit to change it.</p></div>
        <div class="look-group"><div class="look-label">Corners</div>${seg('corners', t.corners || 'round', [['round', 'Rounded'], ['square', 'Square']])}</div>`;
    }
    return `<aside class="look-panel" aria-label="Theme and text settings">
      <header><h2>Look of ${esc(c.title)}</h2><button class="icon-btn" data-act="look-close" aria-label="Close">✕</button></header>
      <div class="look-tabs" role="tablist">${[['themes', 'Themes'], ['text', 'Text'], ['layout', 'Layout']].map(([k, l]) => `<button role="tab" data-look="tab" data-val="${k}" aria-selected="${tab === k}">${l}</button>`).join('')}</div>
      <div class="look-body">${body}</div>
      <footer><button class="btn small ghost" data-look="reset">Reset to theme defaults</button></footer></aside>`;
  }
  // Applies a change from the Theme panel to the course.
  function lookAction(el) {
    const k = el.dataset.look, v = el.dataset.val;
    if (k === 'tab') { state.panelTab = v; render(); return; }
    if (k === 'filter') { state.themeFilter = v; render(); return; }
    commit(c => {
      const t = c.theme;
      if (k === 'preset') t.preset = v;
      if (k === 'accent') t.accent = v || null;
      if (k === 'density') t.density = v;
      if (k === 'style') t.style = v;
      if (k === 'corners') t.corners = v;
      if (k === 'icons') t.icons = v !== 'hide';
      if (k === 'iconSize') t.iconSize = v;
      if (k === 'iconStyle') t.iconStyle = v;
      if (k === 'scale-reset') t.scale = 1;
      if (k === 'reset') { c.theme = { preset: t.preset, accent: null, density: 'comfortable', style: 'table', corners: 'round', scale: 1, iconSize: 'medium', iconStyle: 'tile' }; }
    });
  }
  document.addEventListener('click', e => { const el = e.target.closest('.look-panel [data-look]'); if (el) lookAction(el); });
  document.addEventListener('input', e => {
    const el = e.target.closest('.look-panel [data-look-input="scale"]'); if (!el) return;
    const v = el.value / 100; document.querySelectorAll('.main.themed, .student.themed').forEach(m => m.style.setProperty('--scale', v));
    const lab = document.querySelector('[data-scale-label]'); if (lab) lab.textContent = el.value + '%';
  });
  document.addEventListener('change', e => {
    const el = e.target.closest('.look-panel [data-look-input]'); if (!el) return;
    const k = el.dataset.lookInput;
    commit(c => {
      if (k === 'scale') c.theme.scale = el.value / 100;
      if (k === 'accent') c.theme.accent = el.value;
      if (k === 'headFont') c.theme.headFont = el.value || null;
      if (k === 'bodyFont') c.theme.bodyFont = el.value || null;
    });
  });

  // Student link, QR code, link on/off, new link, and co-teachers.
  async function shareDialog() {
    const c = course();
    if (store.kind === 'demo') {
      openDialog('Share ' + c.title, `<p>Students open one link, see today first, and never sign in. Drafts, scheduled days and teacher notes stay hidden.</p>
        <div class="share-link"><input readonly value="https://your-classbook-site/?s=…" aria-label="Student link"></div>
        <p class="note" style="margin-top:12px">This is the preview build, so its link only works in your browser. Once Classbook is set up on Supabase and Netlify (see the setup guide), this box shows a real link and QR code. You can also add co-teachers there.</p>`,
        'Preview student view', () => { setMode('student'); });
      return;
    }
    let share, editors = [];
    try { share = await store.getShare(c.id); editors = await store.listEditors(c.id); } catch (e) { toast('Couldn’t load sharing: ' + e.message); return; }
    const gas = window.ClassbookGas;
    const link = gas ? gas.studentLink(share.token) : `${location.origin + location.pathname}?s=${share.token}`; const dayLink = state.dayId ? `${link}&d=${state.dayId}` : '';
    openDialog('Share ' + c.title, `
      <label class="check"><input type="checkbox" data-f="enabled" ${share.enabled ? 'checked' : ''}><span><b>${gas ? 'Show this course to students' : 'Anyone with the link can view'}</b><br><span class="help" style="color:var(--ui-muted)">${gas ? 'Students at your school open your Google Site or this link. They can’t change anything.' : 'Students never sign in and can’t change anything.'}</span></span></label>
      <div class="field"><span>Course link (opens on today)</span><div class="share-link"><input readonly value="${esc(link)}"><button class="btn" data-copy="${esc(link)}">Copy</button></div></div>
      <div class="qr" data-qr="${esc(link)}"></div>
      ${dayLink ? `<div class="field"><span>Link to ${esc(fmtLong(day().date))} only</span><div class="share-link"><input readonly value="${esc(dayLink)}"><button class="btn" data-copy="${esc(dayLink)}">Copy</button></div><span class="help">For absent students or a sub plan.</span></div>` : ''}
      <p><button class="btn" data-f="regen">Make a new link</button> <span class="help" style="color:var(--ui-muted);font-size:13px">The old link stops working right away.</span></p>
      ${gas ? `<hr style="border:0;border-top:1px solid var(--ui-line);margin:16px 0">
      <div class="field"><span>On your Google Site</span><span class="help">In Google Sites choose <b>Insert → Embed → By URL</b>, paste this address, then click <b>Insert</b>. Students see this course there; if you share more than one course, they pick their class first.</span><div class="share-link"><input readonly value="${esc(gas.studentLink(''))}"><button class="btn" data-copy="${esc(gas.studentLink(''))}">Copy</button></div></div>` : `      <hr style="border:0;border-top:1px solid var(--ui-line);margin:16px 0">
      <div class="field"><span>Co-teachers who can edit</span>
        <ul data-f="editors" style="margin:0;padding-left:18px">${editors.map(e => `<li>${esc(e)} <button class="btn ghost small" data-rm="${esc(e)}">Remove</button></li>`).join('') || '<li style="color:var(--ui-muted)">Only you</li>'}</ul>
        <div class="share-link" style="margin-top:6px"><input type="text" data-f="email" placeholder="colleague@school.org" aria-label="Co-teacher email"><button class="btn" data-f="add">Add</button></div>
        <span class="help">${store.kind === 'drive' ? 'They get an email from Google Drive. In their Classbook they choose “Open a course shared with me” and select both files for this course.' : 'They must also be invited as a user in Supabase (see the setup guide).'}</span></div>`}
      ${store.kind === 'drive' ? '<p class="help" style="color:var(--ui-muted);font-size:13px;margin-top:12px">The student page reads a copy of this course in your Google Drive that anyone with the link can view. It never has drafts or teacher-only sections. Scheduled days are in it but stay hidden until their time, so they show up even if Classbook isn’t open then.</p>' : ''}`, null, null, {
        onMount(box, close) {
          const qr = box.querySelector('[data-qr]');
          if (qr && window.QRCode) new window.QRCode(qr, { text: qr.dataset.qr, width: 168, height: 168 });
          box.addEventListener('click', async e => {
            const cp = e.target.closest('[data-copy]'); const f = e.target.closest('[data-f]'); const rm = e.target.closest('[data-rm]');
            try {
              if (cp) { await navigator.clipboard.writeText(cp.dataset.copy); toast('Link copied'); }
              else if (rm) { await store.removeEditor(c.id, rm.dataset.rm); close(); shareDialog(); }
              else if (f && f.dataset.f === 'add') { const em = box.querySelector('[data-f=email]').value.trim(); if (!/^\S+@\S+\.\S+$/.test(em)) { toast('Enter an email address'); return; } await store.addEditor(c.id, em); close(); shareDialog(); }
              else if (f && f.dataset.f === 'regen') { await store.regenerateShare(c.id); close(); shareDialog(); toast('New link made. The old one no longer works.'); }
            } catch (err) { toast(err.message); }
          });
          box.querySelector('[data-f=enabled]').addEventListener('change', async e => { try { await store.setShareEnabled(c.id, e.target.checked); toast(e.target.checked ? 'Link turned on' : 'Link turned off'); } catch (err) { toast(err.message); } });
        }
      });
  }

  // Shared form fields for a course (title, subtitle, blocks, initials).
  function courseFields(c) {
    return `<label class="field"><span>Course name</span><input type="text" data-f="title" value="${esc(c.title || '')}"></label>
      <label class="field"><span>Subtitle</span><input type="text" data-f="subtitle" value="${esc(c.subtitle || '')}" placeholder="School · year"></label>
      <div class="grid2"><label class="field"><span>Your initials</span><input type="text" data-f="initials" value="${esc(c.initials || '')}" maxlength="4"></label>
      <label class="field"><span>Blocks that share this agenda</span><input type="text" data-f="blocks" value="${esc(c.blocks || '')}" placeholder="D, F"></label></div>`;
  }
  // Reads courseFields back into a course object.
  function readCourseFields(box, c) { ['title', 'subtitle', 'initials', 'blocks'].forEach(k => { c[k] = box.querySelector(`[data-f=${k}]`).value.trim(); }); if (!c.title) c.title = 'Untitled course'; }

  // Creates an empty course.
  function newCourseDialog() {
    const draft = { title: '', subtitle: (course() || {}).subtitle || '', initials: (course() || {}).initials || '', blocks: '' };
    openDialog('New course', courseFields(draft) + `<label class="field"><span>Theme</span><select data-f="preset">${Object.entries(THEMES).map(([k, t]) => `<option value="${k}" ${k === 'clean' ? 'selected' : ''}>${t.name}${k === 'clean' ? ' (default)' : ''}</option>`).join('')}</select></label>`, 'Create course', async box => {
      const c = { id: (crypto.randomUUID ? crypto.randomUUID() : uid('c')), theme: { preset: box.querySelector('[data-f=preset]').value, accent: null, density: 'roomy' }, units: [{ id: uid('u'), code: 'U1', title: 'Unit 1' }], days: [] };
      readCourseFields(box, c);
      state.courses.push(c); state.courseId = c.id; state.dayId = null; scheduleSave(c.id); render();
    });
  }

  // Course settings: details, units, section templates, standards display, student page options.
  function settingsDialog() {
    const c = course();
    const unitRows = () => c.units.map((u, i) => `<div class="grid2" style="grid-template-columns:90px 1fr auto;align-items:center;margin-bottom:6px" data-u="${u.id}">
      <input type="text" value="${esc(u.code)}" data-uf="code" aria-label="Unit code" style="border:1px solid var(--ui-line);border-radius:8px;padding:6px 8px">
      <input type="text" value="${esc(u.title)}" data-uf="title" aria-label="Unit title" style="border:1px solid var(--ui-line);border-radius:8px;padding:6px 8px">
      <button class="btn ghost small" data-delunit="${u.id}" ${c.days.some(d => d.unitId === u.id) ? 'disabled title="Move or delete this unit’s days first"' : ''}>Delete</button></div>`).join('');
    const head = (icon, title, note) => `<div class="set-h">${menuIcon(icon)}<div><b>${title}</b><span>${note}</span></div></div>`;
    openDialog('Course settings and units', `<div class="set-group course-menu-colors">${head('sliders', 'Course details', 'Shown at the top of the agenda and on the student page')}${courseFields(c)}</div>
      <div class="set-group course-menu-colors">${head('list-checks', 'Units', 'The unit code and title appear on each day')}<div data-units>${unitRows()}</div><button class="btn small" data-addunit>${ICON.plus} Add unit</button></div>`, 'Save', box => {
      commit(c => {
        readCourseFields(box, c);
        box.querySelectorAll('[data-u]').forEach(row => { const u = c.units.find(x => x.id === row.dataset.u); if (u) { u.code = row.querySelector('[data-uf=code]').value.trim() || u.code; u.title = row.querySelector('[data-uf=title]').value.trim(); } });
      });
    }, {
      onMount(box) {
        box.addEventListener('click', e => {
          if (e.target.closest('[data-addunit]')) {
            const n = c.units.length; c.units.push({ id: uid('u'), code: 'U' + n, title: 'New unit' }); scheduleSave(c.id);
            box.querySelector('[data-units]').innerHTML = unitRows();
          }
          const del = e.target.closest('[data-delunit]');
          if (del && !del.disabled) { c.units = c.units.filter(u => u.id !== del.dataset.delunit); scheduleSave(c.id); box.querySelector('[data-units]').innerHTML = unitRows(); }
        });
      }
    });
  }

  // Copies a course to next school year, moving dates and resetting statuses.
  function nextYearDialog() {
    const c = course(); const first = [...c.days].sort((a, b) => a.date.localeCompare(b.date))[0];
    if (!first) { toast('This course has no days to copy'); return; }
    const y = parseISO(first.date).getFullYear() + 1;
    openDialog('Copy course to next year', `<p>Makes a new course with every unit and day. Dates move to the new year and land on school days; every day starts as a draft.</p>
      <label class="field"><span>New course name</span><input type="text" data-f="title" value="${esc(c.title)}"></label>
      <label class="field"><span>Subtitle</span><input type="text" data-f="subtitle" value="${esc((c.subtitle || '').replace(/(\d{4})-(\d{2})/, (m, a, b) => `${+a + 1}-${pad(+b + 1)}`))}"></label>
      <label class="field"><span>First class day next year</span><input type="date" data-f="start" value="${y}-${first.date.slice(5)}"><span class="help">Was ${esc(fmtLong(first.date))}, ${parseISO(first.date).getFullYear()}.</span></label>`, 'Make copy', box => {
      const start = box.querySelector('[data-f=start]').value; if (!start) return false;
      const shift = Math.round((parseISO(start) - parseISO(first.date)) / 864e5);
      const n = clone(c); n.id = crypto.randomUUID ? crypto.randomUUID() : uid('c');
      n.title = box.querySelector('[data-f=title]').value.trim() || c.title; n.subtitle = box.querySelector('[data-f=subtitle]').value.trim();
      const map = {}; n.units.forEach(u => { const id = uid('u'); map[u.id] = id; u.id = id; });
      let prev = null;
      [...n.days].sort((a, b) => a.date.localeCompare(b.date)).forEach(d => {
        const dt = parseISO(d.date); dt.setDate(dt.getDate() + shift); let iso = toWeekday(isoOf(dt));
        if (prev && iso <= prev) iso = nextSchoolDay(prev); prev = iso;
        d.date = iso; d.id = uid('d'); d.unitId = map[d.unitId]; d.status = 'draft'; d.now = null; d.publishAt = null;
        d.sections.forEach(s => { s.id = uid('s'); });
      });
      delete n._owner;
      state.courses.push(n); state.courseId = n.id; state.dayId = (currentDayOf(n.days) || {}).id; scheduleSave(n.id); render(); toast('Copied to ' + n.title);
    });
  }

  // Imports a course file (.json) exported from Classbook or made by the Apps Script.
  function importDialog() {
    openDialog('Import a course', `<p>Choose a Classbook course file (.json), such as one exported from this app or made by the Google Slides export script in the setup guide.</p>
      <input type="file" accept="application/json,.json" data-f="file">`, 'Import', async box => {
      const f = box.querySelector('[data-f=file]').files[0]; if (!f) { toast('Choose a file first'); return false; }
      try {
        const data = JSON.parse(await f.text()); const c = data.courses ? data.courses[0] : data;
        if (!c || !Array.isArray(c.days) || !Array.isArray(c.units)) throw new Error('That file has no units and days.');
        c.id = crypto.randomUUID ? crypto.randomUUID() : uid('c'); c.theme = c.theme || { preset: 'clean', density: 'roomy' };
        c.days.forEach(d => { d.id = d.id || uid('d'); d.status = d.status || 'published'; d.sections.forEach(s => { s.id = s.id || uid('s'); s.html = sanitize(s.html || ''); }); });
        state.courses.push(c); state.courseId = c.id; state.dayId = (currentDayOf(c.days) || {}).id; scheduleSave(c.id); render(); toast(`Imported ${c.days.length} days`);
      } catch (e) { toast('Couldn’t import: ' + e.message); return false; }
    });
  }


  /* ---------------- import from Google Slides ---------------- */
  function googleImportDialog() {
    const G = window.ClassbookGoogleSlides; const cfg = window.CLASSBOOK_CONFIG || {};
    const clientId = (cfg.GOOGLE_CLIENT_ID || '').trim();
    const sample = store.kind === 'demo' && !clientId && window.ClassbookGoogleSample;
    const cur = course();
    let pres = null, result = null, step = 'link';
    const linkHTML = () => `
      <p style="margin-top:0">Paste the link to an agenda deck. Classbook reads it with your Google account, read-only, and turns each agenda slide into a day. Nothing changes in the deck.</p>
      <div class="field"><label for="gs-link">Google Slides link</label><input id="gs-link" type="url" data-f="link" placeholder="https://docs.google.com/presentation/d/…" autocomplete="off"><p class="gs-hint" data-hint hidden></p></div>
      ${sample ? `<div class="gs-note"><b>This preview can’t sign in to Google</b>, so it can’t read a link. Your own Classbook site can. To see how the import works here, use <b>Try the sample</b>: ${esc((window.ClassbookGoogleSample || {}).note || 'a few days from a sample deck')}.</div>`
        : !clientId ? `<div class="gs-note warn"><b>Google import isn’t set up for this Classbook yet.</b> Whoever set it up needs to add a Google client ID to config.js. See “Import from Google Slides” in the setup guide.</div>` : ''}
      <details class="gs-help"><summary>Which decks work?</summary>
        <p>Decks laid out like the AP Cybersecurity agenda import best: a two-column table with section names on the left (Do Now, Today, NB Entry…) and a footer such as <i>Agenda - U3 Securing Networks · AP Cybersecurity · 12/11/2026 · AB</i>. Slides without that footer, like activity instructions, are added to the day before them.</p>
        <p>Other decks can be imported one slide per school day from a start date you pick. Table rows and text boxes become sections.</p></details>`;
    // Re-importing into the same course: what each deck day means for the day already there.
    // Each imported day remembers a fingerprint of the deck's version (importSig), so later we can tell
    // "the deck changed" apart from "you changed it in Classbook".
    const sig = d => { const t = d.sections.filter(x => x.audience !== 'teacher').map(x => x.label.trim() + '\u0001' + plain(x.html)).join('\u0002'); let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return h.toString(36) + t.length.toString(36); };
    const keyed = days => { const seen = {}; return days.map(d => { const n = seen[d.date] = (seen[d.date] || 0) + 1; return [d.date + '#' + n, d]; }); };
    function plan() {
      const mine = new Map(keyed((cur ? cur.days : []).slice().sort((a, b) => a.date.localeCompare(b.date))));
      const out = { add: [], same: [], update: [], both: [] };
      keyed(result.course.days).forEach(([k, d]) => {
        const ex = mine.get(k); const ds = sig(d);
        if (!ex) { out.add.push({ k, d }); return; }
        const ms = sig(ex);
        if (ms === ds) out.same.push({ k, d, ex });
        else if (ex.importSig === ds) out.same.push({ k, d, ex, keep: true }); // deck unchanged since last import; your edits stay
        else if (ex.importSig && ex.importSig === ms) out.update.push({ k, d, ex }); // only the deck changed
        else out.both.push({ k, d, ex }); // changed in both, or never imported before
      });
      return out;
    }
    const fmtRange = days => days.length ? `${fmtLong(days[0].date)} to ${fmtLong(days[days.length - 1].date)}` : '';
    const firstLine = d => { const s = d.sections[0]; return s ? (s.label + ': ' + (s.html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 90) : ''; };
    const planHTML = () => {
      if (!cur) return '';
      const p = result.plan = plan(); result.keep = result.keep || {};
      const n = (x, one, many) => `${x} ${x === 1 ? one : many}`;
      const prev = d => (firstLine(d).split(': ').slice(1).join(': ') || firstLine(d)).slice(0, 70);
      return `<p class="gs-plan"><b>${n(p.add.length, 'new day', 'new days')}</b> to add · <b>${n(p.update.length, 'day', 'days')}</b> changed in the deck to update · ${p.same.length} unchanged${p.both.length ? ` · <b>${n(p.both.length, 'day differs', 'days differ')}</b> from your copy` : ''}</p>
        ${p.add.length ? `<p class="gs-small">New: ${p.add.slice(0, 8).map(x => esc(fmtLong(x.d.date))).join(', ')}${p.add.length > 8 ? ` and ${p.add.length - 8} more` : ''}</p>` : ''}
        ${p.both.length ? `<div class="gs-both"><div class="gs-both-h">These days are different in the deck and in Classbook. Checked days take the deck’s version; unchecked days keep yours.</div>
          ${p.both.map(x => `<label class="check"><input type="checkbox" data-both="${esc(x.k)}" ${result.keep[x.k] ? '' : 'checked'}><span><b>${esc(fmtLong(x.d.date))}</b> <span class="gs-small">${esc(prev(x.d))}</span></span></label>`).join('')}
          <div class="gs-both-all"><button type="button" class="btn small" data-bothall="1">Use the deck for all</button><button type="button" class="btn small" data-bothall="0">Keep mine for all</button></div></div>` : ''}
        <p class="gs-small">Updated days keep your standards tags, pictures you added and teacher-only notes. You can undo the import.</p>`;
    };
    const reviewHTML = () => {
      const c = result.course; const counts = {}; c.days.forEach(d => { counts[d.unitId] = (counts[d.unitId] || 0) + 1; });
      const simple = result.mode === 'simple';
      const fell = result.fellBack && simple ? `<p class="gs-note">This deck has no slides laid out like an agenda (a table plus an “Agenda -” footer with a date), so each slide becomes one school day.</p>` : '';
      const head = fell + (result.found
        ? `<p style="margin-top:0"><b>${esc(result.deckTitle || c.title)}</b>: found <b>${result.found} day${result.found === 1 ? '' : 's'}</b>${simple ? '' : ` in ${c.units.length} unit${c.units.length === 1 ? '' : 's'}`}, ${esc(fmtRange(c.days))}.${result.attached ? ` ${result.attached} activity or exit-ticket slide${result.attached === 1 ? ' was' : 's were'} added to the day before ${result.attached === 1 ? 'it' : 'them'}.` : ''}${result.skipped ? ` ${result.skipped} slide${result.skipped === 1 ? ' was' : 's were'} skipped.` : ''}</p>`
        : `<p style="margin-top:0"><b>${esc(result.deckTitle || 'This deck')}</b> has no slides laid out like an agenda (a table plus an “Agenda -” footer with a date). You can still import it one slide per school day.</p>`);
      const simpleCtl = `<div class="gs-simple"><label class="check"><input type="checkbox" data-f="simple" ${simple ? 'checked' : ''}><span>Import one slide per school day instead</span></label>
        <span class="gs-start" ${simple ? '' : 'hidden'}><label for="gs-start">Starting</label><input id="gs-start" type="date" data-f="start" value="${esc(result.start || todayISO())}"></span></div>`;
      const units = simple ? '' : `<ul class="gs-units">${c.units.map(u => `<li><b>${esc(u.code)}</b> ${esc(u.title)} <span>${counts[u.id] || 0} day${counts[u.id] === 1 ? '' : 's'}</span></li>`).join('')}</ul>`;
      const list = c.days.length ? `<details class="gs-days"><summary>See the days</summary><ol>${c.days.map(d => `<li><b>${esc(fmtLong(d.date))}</b><span>${esc(firstLine(d))}</span></li>`).join('')}</ol></details>` : '';
      const where = !c.days.length ? '' : `<fieldset class="gs-where"><legend>Import as</legend>
        <label class="check"><input type="radio" name="gs-where" value="new" ${result.where !== 'add' ? 'checked' : ''}><span>A new course named <input type="text" data-f="title" value="${esc(result.title || c.title)}" aria-label="New course name"></span></label>
        ${cur ? `<label class="check"><input type="radio" name="gs-where" value="add" ${result.where === 'add' ? 'checked' : ''}><span>Days in <b>${esc(cur.title)}</b></span></label>
        <div class="gs-dupe" ${result.where === 'add' ? '' : 'hidden'}>${planHTML()}</div>` : ''}
      </fieldset>`;
      return head + simpleCtl + units + list + where;
    };
    const setOk = (box, label, enabled = true) => { const b = box.querySelector('[data-ok]'); if (b) { b.textContent = label; b.disabled = !enabled; } };
    const okLabel = () => {
      const n = result.course.days.length; if (!n) return ['Import', false];
      if (result.where !== 'add' || !cur || !result.plan) return [`Import ${n} day${n === 1 ? '' : 's'}`, true];
      const p = result.plan, k = result.keep || {}; const add = p.add.length, upd = p.update.length + p.both.filter(x => !k[x.k]).length;
      if (!add && !upd) return ['Nothing to change', false];
      return [[add ? `Add ${add} day${add === 1 ? '' : 's'}` : '', upd ? `${add ? 'update' : 'Update'} ${upd}` : ''].filter(Boolean).join(', '), true];
    };
    const paintOk = box => { const [l, on] = okLabel(); setOk(box, l, on); };
    const showReview = box => { step = 'review'; box.querySelector('.body').innerHTML = reviewHTML(); paintOk(box); };
    const reparse = () => {
      const keep = { where: result && result.where, dupe: result && result.dupe, title: result && result.title, start: result && result.start };
      const simple = result && result.mode === 'simple';
      result = simple ? G.parseSimple(pres, keep.start || todayISO()) : G.parse(pres);
      Object.assign(result, keep, { mode: simple ? 'simple' : 'agenda' });
    };
    const readReview = box => {
      const w = box.querySelector('input[name=gs-where]:checked'); if (w) result.where = w.value;
      const t = box.querySelector('[data-f=title]'); if (t) result.title = t.value.trim();
    };
    const doImport = () => {
      const src = result.course; const fixSec = x => { x.id = uid('s'); x.html = sanitize(x.html || ''); return x; };
      if (result.where === 'add' && cur) {
        let added = 0, replaced = 0, kept = 0;
        const p = result.plan || plan(); const keep = result.keep || {};
        commit(c => {
          const unitMap = {};
          // "One slide per school day" decks have no units of their own (their placeholder is "U1 Imported"). Put each of
          // those days in the unit of the course's last day before it, instead of matching "U1" to the course's Unit 1.
          const unitAt = date => { const before = c.days.filter(x => x.date <= date).sort((a, b) => a.date.localeCompare(b.date)); return (before.length ? before[before.length - 1] : c.days[0] || {}).unitId || (c.units[0] || {}).id; };
          const simpleUnit = result.mode === 'simple';
          src.units.forEach(u => {
            if (simpleUnit && u.id === 'u-imported') return;
            const have = c.units.find(x => x.code.toLowerCase() === u.code.toLowerCase());
            if (have) unitMap[u.id] = have.id;
            else { const nu = { id: uid('u'), code: u.code, title: u.title }; c.units.push(nu); unitMap[u.id] = nu.id; }
          });
          const fresh = d => ({ ...clone(d), id: uid('d'), unitId: unitMap[d.unitId] || unitAt(d.date), importSig: sig(d), sections: clone(d.sections).map(fixSec) });
          // Bring over what Classbook adds to a day: standards tags (matched by section label), teacher-only sections and slides.
          const merge = (ex, d) => {
            const nd = fresh(d);
            nd.sections.forEach(s => { const old = ex.sections.find(o => o.label.trim().toLowerCase() === s.label.trim().toLowerCase()); if (old) { if (old.standards) s.standards = old.standards; if (old.icon) s.icon = old.icon; const pics = (old.html.match(/<img[^>]*>/g) || []).filter(tag => !s.html.includes(tag)); if (pics.length) s.html += pics.join(''); } });
            ex.sections.filter(o => o.audience === 'teacher' || o.type === 'slide').forEach(o => nd.sections.push(o));
            Object.assign(ex, { unitId: nd.unitId, sections: nd.sections, importSig: nd.importSig });
          };
          p.add.forEach(x => { c.days.push(fresh(x.d)); added++; });
          p.update.forEach(x => { const ex = c.days.find(y => y.id === x.ex.id); if (ex) { merge(ex, x.d); replaced++; } });
          p.both.forEach(x => { const ex = c.days.find(y => y.id === x.ex.id); if (!ex) return; if (keep[x.k]) { kept++; return; } merge(ex, x.d); replaced++; });
          p.same.forEach(x => { const ex = c.days.find(y => y.id === x.ex.id); if (ex && !x.keep) ex.importSig = sig(x.d); });
          c.days.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
        });
        const parts = [added ? `Added ${added} new day${added === 1 ? '' : 's'}` : '', replaced ? `updated ${replaced}` : '', kept ? `kept ${kept} of yours` : ''].filter(Boolean).join(', ');
        toast((parts.charAt(0).toUpperCase() + parts.slice(1)) || 'Nothing changed', 'Undo', () => undo());
        return;
      }
      const c = clone(src); c.id = crypto.randomUUID ? crypto.randomUUID() : uid('c'); c.title = result.title || c.title;
      if (cur) c.theme = clone(cur.theme); // start from the look of the course you're in
      c.days.forEach(d => { d.importSig = sig(d); d.id = uid('d'); d.sections.forEach(fixSec); });
      state.courses.push(c); state.courseId = c.id; state.dayId = (currentDayOf(c.days) || {}).id; scheduleSave(c.id); render();
      toast(`Imported ${c.days.length} days into ${c.title}`);
    };
    openDialog('Import from Google Slides', linkHTML(), sample ? 'Try the sample' : 'Sign in with Google and read deck', async box => {
      if (step === 'review') { readReview(box); if (!result.course.days.length) return false; doImport(); return; }
      const okBtn = box.querySelector('[data-ok]');
      try {
        if (sample) {
          const typed = box.querySelector('[data-f=link]').value.trim();
          if (typed && !box.dataset.warned) { box.dataset.warned = '1'; const h = box.querySelector('[data-hint]'); h.hidden = false; h.textContent = 'This preview can’t open your link. Click Try the sample to import the sample instead, or use your own Classbook site to import this deck.'; return false; }
          pres = window.ClassbookGoogleSample;
        }
        else {
          const id = G.deckId(box.querySelector('[data-f=link]').value);
          if (!id) { toast('Paste a Google Slides link, like docs.google.com/presentation/d/…'); return false; }
          okBtn.disabled = true; okBtn.textContent = 'Waiting for Google…';
          const token = await G.getToken();
          okBtn.textContent = 'Reading the deck…';
          pres = await G.fetchDeck(id, token);
        }
        result = null; reparse(); if (!result.found) { result.mode = 'simple'; reparse(); result.fellBack = true; }
        if (!result.where) result.where = cur && cur.title.trim().toLowerCase() === (result.course.title || '').trim().toLowerCase() ? 'add' : 'new';
        if (result.fellBack && !result.found) { result.mode = 'agenda'; reparse(); }
        showReview(box);
      } catch (e) { okBtn.disabled = false; okBtn.textContent = 'Sign in with Google and read deck'; toast(e.message || 'Couldn’t read that deck'); }
      return false;
    }, {
      wide: true, onMount(box) {
        if (!sample && !clientId) setOk(box, 'Sign in with Google and read deck', false);
        // Load Google's sign-in script now, so the sign-in window can open straight from the button click.
        if (clientId) G.preload();
        box.addEventListener('input', e => {
          if (!e.target.matches('[data-f=link]')) return;
          const v = e.target.value.trim(), h = box.querySelector('[data-hint]'); delete box.dataset.warned;
          if (!v) { h.hidden = true; return; }
          if (!G.deckId(v)) { h.hidden = false; h.textContent = 'That doesn’t look like a Google Slides link. It should contain docs.google.com/presentation/d/…'; }
          else if (sample) { h.hidden = false; h.textContent = 'Link recognized. The preview can’t open it, though: on your own Classbook site this deck would be read after you sign in.'; }
          else h.hidden = true;
        });
        box.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-f=link]')) { e.preventDefault(); box.querySelector('[data-ok]').click(); } });
        box.addEventListener('change', e => {
          if (step !== 'review') return;
          readReview(box);
          if (e.target.matches('[data-f=simple]')) { result.mode = e.target.checked ? 'simple' : 'agenda'; reparse(); showReview(box); }
          else if (e.target.matches('[data-f=start]')) { result.start = e.target.value; if (result.mode === 'simple') { reparse(); showReview(box); } }
          else if (e.target.matches('input[name=gs-where]')) { const dd = box.querySelector('.gs-dupe'); if (dd) dd.hidden = result.where !== 'add'; paintOk(box); }
          else if (e.target.matches('[data-both]')) { result.keep[e.target.dataset.both] = !e.target.checked; paintOk(box); }
        });
        box.addEventListener('click', e => {
          const all = e.target.closest('[data-bothall]'); if (!all) return;
          const useDeck = all.dataset.bothall === '1';
          box.querySelectorAll('[data-both]').forEach(cb => { cb.checked = useDeck; result.keep[cb.dataset.both] = !useDeck; }); paintOk(box);
        });
      }
    });
  }


  /* ---------------- Google Drive backup ---------------- */
  // Real Drive on a site with a Google client ID; a stand-in kept in this tab's memory in the offline preview.
  const DRIVE = store.kind === 'demo' ? window.ClassbookDrive.memory() : (window.ClassbookGoogle.configured() ? window.ClassbookDrive.real() : null);
  const DRIVE_KEY = 'classbook.drive.v1';
  // Drive backup on/off and last-backup times (Supabase mode only; Drive mode syncs instead).
  const drivePrefs = (() => { if (store.kind === 'demo' || store.kind === 'drive') return { on: false, last: {} }; try { return Object.assign({ on: false, last: {} }, JSON.parse(localStorage.getItem(DRIVE_KEY) || '{}')); } catch (e) { return { on: false, last: {} }; } })();
  // Saves the Drive backup preferences in this browser.
  const saveDrivePrefs = () => { if (store.kind !== 'demo') try { localStorage.setItem(DRIVE_KEY, JSON.stringify(drivePrefs)); } catch (e) { /* private mode */ } };
  const driveState = { status: 'off', pending: new Set(), timer: null, msg: '' };
  const BACKUP_DELAY = store.kind === 'demo' ? 4000 : 60000; // wait for a pause in editing
  // ISO time → 'Dec 15, 9:41 AM' for backup and version lists.
  const fmtTime = iso => { const d = new Date(iso); const today = d.toDateString() === new Date().toDateString(); return (today ? '' : `${MON[d.getMonth()]} ${d.getDate()}, `) + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
  const SYNC_TEXT = { waiting: 'Saved here · syncing soon', connect: 'Connect to Google Drive', ok: '✓ Synced to Drive', syncing: 'Syncing…', paused: 'Sync paused · Reconnect', offline: 'Offline · saved on this computer', error: 'Sync problem', conflict: 'Changed in two places · Choose' };
  // The Drive chip next to 'Saved': backup state (Supabase mode) or sync state (Drive mode).
  function paintDrive() {
    const el = document.querySelector('.drive-chip'); if (!el) return;
    if (store.kind === 'drive') {
      const st = store.status(); const cls = { waiting: 'waiting', connect: 'paused', ok: 'ok', syncing: 'waiting', paused: 'paused', offline: 'paused', error: 'error', conflict: 'error' }[st.status] || 'ok';
      el.hidden = false; el.className = 'drive-chip ' + cls; el.textContent = SYNC_TEXT[st.status] || '';
      el.title = st.status === 'connect' ? 'Click to connect to Google Drive. Classbook then gets changes made on your other computers or by co-teachers, and syncs your edits.' : st.status === 'paused' ? 'Google’s permission lasts about an hour. Your edits are saved on this computer; click to reconnect and sync them.'
        : st.status === 'offline' ? 'No internet connection. Edits are saved on this computer and sync when you’re back online.'
        : st.status === 'error' ? st.msg : st.status === 'conflict' ? 'A course was changed on another computer or by a co-teacher before this one synced. Click to choose which version to keep.' : 'Your courses are saved in the Classbook folder in your Google Drive';
      return;
    }
    const st = drivePrefs.on && DRIVE ? driveState.status : 'off';
    el.hidden = st === 'off'; el.className = 'drive-chip ' + st;
    const c = course(); const last = c && drivePrefs.last[c.id];
    el.textContent = st === 'working' ? 'Backing up…' : st === 'paused' ? 'Drive backup paused · Reconnect' : st === 'error' ? 'Drive backup failed' : st === 'waiting' ? 'Drive backup soon' : '✓ Drive';
    el.title = st === 'paused' ? 'Google’s permission ran out. Click to reconnect and back up.' : st === 'error' ? driveState.msg : last ? `Backed up to Google Drive at ${fmtTime(last)}` : 'Google Drive backup is on';
  }
  // Marks courses for the next Drive backup.
  function queueBackup(ids) {
    if (!drivePrefs.on || !DRIVE) return;
    ids.forEach(id => driveState.pending.add(id));
    if (driveState.status !== 'paused' && driveState.status !== 'working') driveState.status = 'waiting';
    clearTimeout(driveState.timer); driveState.timer = setTimeout(() => runBackups(false), BACKUP_DELAY); paintDrive();
  }
  // Writes queued courses to their backup files in Drive (Supabase mode).
  async function runBackups(interactive) {
    if (!DRIVE || !driveState.pending.size) { if (driveState.status === 'waiting') driveState.status = 'ok'; paintDrive(); return; }
    if (!interactive && !DRIVE.connected()) { driveState.status = 'paused'; paintDrive(); return; }
    driveState.status = 'working'; paintDrive();
    try {
      for (const id of [...driveState.pending]) {
        const c = state.courses.find(x => x.id === id); driveState.pending.delete(id); if (!c) continue;
        const data = clone(c); delete data._owner;
        await DRIVE.saveBackup(data, interactive); drivePrefs.last[id] = new Date().toISOString();
      }
      saveDrivePrefs(); driveState.status = 'ok';
    } catch (e) {
      if (e.code === 'reconnect') driveState.status = 'paused';
      else { driveState.status = 'error'; driveState.msg = e.message; toast('Google Drive backup failed: ' + e.message, 'Try again', () => { state.courses.forEach(c => driveState.pending.add(c.id)); runBackups(true); }); }
    }
    paintDrive();
  }
  // Gets a fresh Google token from a click, then catches up on backups.
  async function reconnectDrive() {
    try { await DRIVE.connect(); state.courses.forEach(c => { if (!drivePrefs.last[c.id]) driveState.pending.add(c.id); }); if (!driveState.pending.size && course()) driveState.pending.add(course().id); await runBackups(true); toast('Reconnected to Google Drive'); }
    catch (e) { toast(e.message); }
  }
  // Back up what's waiting when the tab is hidden, rather than losing it if the teacher closes it.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && driveState.pending.size && DRIVE && DRIVE.connected()) { clearTimeout(driveState.timer); runBackups(false); } });

  // Drive backup settings: turn on/off, open the folder, restore.
  function driveDialog() {
    if (!DRIVE) {
      openDialog('Google Drive backup', `<p style="margin-top:0">Classbook can keep a copy of every course in your Google Drive, updated as you work, with earlier versions you can go back to.</p>
        <div class="gs-note warn"><b>Google isn’t set up for this Classbook yet.</b> Whoever set it up needs to add a Google client ID to config.js. The same setup also turns on Import from Google Slides. See “Google sign-in” in the setup guide.</div>`, null, null);
      return;
    }
    const demo = DRIVE.kind === 'memory';
    const rows = () => state.courses.map(c => `<li><b>${esc(c.title)}</b><span>${drivePrefs.last[c.id] ? 'Backed up ' + esc(fmtTime(drivePrefs.last[c.id])) : 'Not backed up yet'}</span></li>`).join('');
    const body = () => `<p style="margin-top:0">Keep a copy of each course in a <b>Classbook</b> folder in your Google Drive. A minute after you stop editing, the copy is updated, and Drive keeps earlier versions you can restore. Classbook can only see the files it creates there, not the rest of your Drive.</p>
      ${demo ? '<div class="gs-note"><b>Preview:</b> this pretend Drive lives in this tab and is emptied when you reload. On your own site, backups go to your real Google Drive.</div>' : ''}
      <label class="check drive-toggle"><input type="checkbox" data-f="on" ${drivePrefs.on ? 'checked' : ''}><span><b>Back up my courses to Google Drive automatically</b></span></label>
      <ul class="drive-list">${rows()}</ul>
      <div class="drive-actions"><button class="btn" data-dact="now">Back up all courses now</button><button class="btn" data-dact="restore">Restore from Drive…</button>${demo ? '' : '<button class="btn" data-dact="folder">Open the Classbook folder</button>'}</div>
      <p class="look-help">Backups hold your agenda text, settings and the addresses of your pictures. The pictures themselves stay in Classbook’s storage. ${demo ? '' : 'Google’s permission lasts about an hour; when it runs out, the button next to “Saved” says <b>Reconnect</b>.'}</p>`;
    const { box, close: closeDrive } = openDialog('Google Drive backup', body(), null, null, { wide: true });
    const refresh = () => { box.querySelector('.drive-list').innerHTML = rows(); };
    box.addEventListener('change', async e => {
      if (!e.target.matches('[data-f=on]')) return;
      if (e.target.checked) {
        try { await DRIVE.connect(); } catch (err) { e.target.checked = false; toast(err.message); return; }
        drivePrefs.on = true; saveDrivePrefs(); state.courses.forEach(c => driveState.pending.add(c.id));
        await runBackups(true); refresh(); if (driveState.status === 'ok') toast(`Backed up ${state.courses.length} course${state.courses.length === 1 ? '' : 's'} to Google Drive`);
      } else { drivePrefs.on = false; saveDrivePrefs(); driveState.pending.clear(); clearTimeout(driveState.timer); driveState.status = 'off'; paintDrive(); toast('Drive backup turned off. Your existing backups stay in Drive.'); }
    });
    box.addEventListener('click', async e => {
      const b = e.target.closest('[data-dact]'); if (!b) return;
      if (b.dataset.dact === 'now') {
        b.disabled = true; b.textContent = 'Backing up…';
        try { await DRIVE.connect(); state.courses.forEach(c => driveState.pending.add(c.id)); const wasOn = drivePrefs.on; drivePrefs.on = true; await runBackups(true); drivePrefs.on = wasOn; if (!wasOn) { driveState.status = 'off'; } saveDrivePrefs(); paintDrive(); refresh(); if (driveState.status !== 'error') toast('All courses backed up to Google Drive'); }
        catch (err) { toast(err.message); }
        b.disabled = false; b.textContent = 'Back up all courses now';
      }
      if (b.dataset.dact === 'restore') restoreDialog(closeDrive);
      if (b.dataset.dact === 'folder') { try { const u = await DRIVE.folderUrl(true); window.open(u, '_blank', 'noopener'); } catch (err) { toast(err.message); } }
    });
  }

  /* ---------------- Drive storage mode: sync, versions, conflicts, shared courses ---------------- */
  async function reconnectSync() {
    try { await store.connect(); toast(store.status().status === 'ok' ? 'Reconnected. Everything is synced to Google Drive.' : 'Reconnected'); }
    catch (e) { toast(e.message); }
    paintDrive();
  }
  // Drive mode: sync status, 'Sync now', the Classbook folder, and the course file's version history.
  function syncDialog() {
    const c = course(); const st = store.status();
    const line = { waiting: 'Your latest edits are saved on this computer and go to Google Drive within a few seconds.', connect: 'Not connected to Google Drive yet in this tab. Your courses here are the copy saved on this computer; connect to get the latest and sync your edits.', ok: 'Everything is saved in your Google Drive.', syncing: 'Saving your latest changes to Google Drive…', paused: 'Your edits are saved on this computer. Google’s permission lasts about an hour, so Classbook needs you to reconnect before it can sync them.', offline: 'You’re offline. Edits are saved on this computer and sync when you’re back online.', error: 'Classbook couldn’t sync: ' + esc(st.msg), conflict: 'A course was changed on another computer or by a co-teacher before this one synced. Choose which version to keep.' }[st.status];
    const { box, close } = openDialog('Sync and version history', `
      <p style="margin-top:0">Courses are saved on this computer first, so Classbook keeps working without internet, and then synced to a <b>Classbook</b> folder in ${esc((state.user || {}).email || 'your Google Drive')}. Open Classbook on another computer with the same Google account and your courses are there.</p>
      <div class="gs-note ${st.status === 'ok' || st.status === 'syncing' ? '' : 'warn'}">${line}</div>
      <div class="drive-actions">${st.status === 'paused' || st.status === 'error' || st.status === 'connect' ? '<button class="btn primary" data-sact="reconnect">Connect and sync</button>' : ''}${st.status === 'conflict' ? '<button class="btn primary" data-sact="conflict">Choose versions</button>' : ''}${st.status === 'waiting' ? '<button class="btn primary" data-sact="now">Sync now</button>' : ''}<button class="btn" data-sact="folder">Open the Classbook folder</button></div>
      ${c ? `<h3 style="margin:18px 0 6px;font-size:15px">Earlier versions of ${esc(c.title)}</h3><div data-vers><p class="look-help">Loading…</p></div>` : ''}`, null, null, { wide: true });
    box.addEventListener('click', async e => {
      const b = e.target.closest('[data-sact]'); if (!b) return;
      if (b.dataset.sact === 'reconnect') { close(); reconnectSync(); }
      if (b.dataset.sact === 'conflict') { close(); conflictDialog(); }
      if (b.dataset.sact === 'now') { close(); await store.push(true); paintDrive(); }
      if (b.dataset.sact === 'folder') { try { window.open(await store.folderUrl(), '_blank', 'noopener'); } catch (err) { toast(err.message); } }
      if (b.dataset.sact === 'restore') {
        try {
          const data = await store.readVersion(c.id, b.dataset.rev); data.days.forEach(day => (day.sections || []).forEach(sec => { sec.html = sanitize(sec.html || ''); }));
          commit(x => { Object.keys(x).forEach(k => { if (k !== 'id' && k !== '_owner') delete x[k]; }); Object.assign(x, data, { id: x.id }); });
          state.dayId = (currentDayOf(course().days) || {}).id; close(); render();
          toast('Restored the version from ' + b.dataset.when, 'Undo', () => undo());
        } catch (err) { toast(err.message); }
      }
    });
    if (!c) return;
    (async () => {
      const el = box.querySelector('[data-vers]');
      try {
        const vs = await store.listVersions(c.id);
        el.innerHTML = vs.length ? `<ul class="drive-list">${vs.map((v, i) => `<li><b>${esc(fmtTime(v.modified))}</b><span>${i === 0 ? 'Current version' : esc(v.by)}</span>${i === 0 ? '' : `<button class="btn small" data-sact="restore" data-rev="${esc(v.id)}" data-when="${esc(fmtTime(v.modified))}">Restore</button>`}</li>`).join('')}</ul><p class="look-help">Drive keeps recent versions for about 30 days, and Classbook keeps the first version of each day for good. Restoring puts that version back as a new change, so you can undo it.</p>` : '<p class="look-help">No versions yet. They appear once the course has synced.</p>';
      } catch (err) { el.innerHTML = `<p class="look-help">${esc(err.code === 'reconnect' ? 'Reconnect to see earlier versions.' : err.message)}</p>`; }
    })();
  }
  // Drive mode: a course changed in two places; keep this computer's, Drive's, or both.
  function conflictDialog() {
    const list = store.status().conflicts; if (!list.length) { toast('Nothing to choose: everything is synced.'); paintDrive(); return; }
    const x = list[0];
    openDialog('Changed in two places', `<p style="margin-top:0"><b>${esc(x.title)}</b> was changed in Google Drive at ${esc(fmtTime(x.remoteTime))}, on another computer or by a co-teacher, while this computer had changes that weren’t synced yet.</p>
      <label class="check"><input type="radio" name="cf" value="mine" checked><span><b>Keep this computer’s version</b><br><span class="help" style="color:var(--ui-muted)">It replaces the one in Drive. The Drive version stays in Version history.</span></span></label>
      <label class="check"><input type="radio" name="cf" value="drive"><span><b>Use the Drive version</b><br><span class="help" style="color:var(--ui-muted)">This computer’s unsynced changes to this course are dropped.</span></span></label>
      <label class="check"><input type="radio" name="cf" value="both"><span><b>Keep both</b><br><span class="help" style="color:var(--ui-muted)">Use the Drive version, and save this computer’s as a new course named “${esc(x.title)} (this computer)”.</span></span></label>`, 'Keep it', async () => {
      const how = (document.querySelector('input[name=cf]:checked') || {}).value || 'mine';
      try {
        if (how === 'both') { const mine = clone(state.courses.find(c => c.id === x.id)); delete mine._owner; mine.id = crypto.randomUUID ? crypto.randomUUID() : uid('c'); mine.title += ' (this computer)'; state.courses.push(mine); await store.saveCourse(mine); }
        const kept = await store.resolveConflict(x.id, how === 'mine' ? 'mine' : 'drive');
        const i = state.courses.findIndex(c => c.id === x.id); if (i >= 0) { state.courses[i] = kept; sortDays(kept); kept.theme = kept.theme || { preset: 'clean' }; }
        delete state.history[x.id]; if (state.courseId === x.id && !kept.days.find(d => d.id === state.dayId)) state.dayId = (currentDayOf(kept.days) || {}).id;
        render(); toast('Done'); if (store.status().conflicts.length) setTimeout(conflictDialog, 300);
      } catch (err) { toast(err.message); return false; }
    });
  }
  // Drive mode: a co-teacher opens a course shared with them (Google Picker).
  async function openSharedCourse() {
    try {
      const c = await store.openShared(); if (!c) return;
      c.theme = c.theme || { preset: 'clean' }; sortDays(c);
      const i = state.courses.findIndex(x => x.id === c.id); if (i >= 0) state.courses[i] = c; else state.courses.push(c);
      state.courseId = c.id; state.dayId = (currentDayOf(c.days) || {}).id; render(); toast(`Opened ${c.title}`);
    } catch (e) { toast(e.message); }
  }

  // Restores a course from a Drive backup version, as a new course or replacing this one.
  function restoreDialog(whenDone) {
    let backups = [], file = null, versions = [], rev = null, data = null;
    const fmtSize = n => n > 1024 * 1024 ? (n / 1024 / 1024).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
    const summary = d => { const days = (d.days || []).slice().sort((a, b) => a.date.localeCompare(b.date)); return `${days.length} day${days.length === 1 ? '' : 's'} in ${(d.units || []).length} unit${(d.units || []).length === 1 ? '' : 's'}${days.length ? `, ${fmtLong(days[0].date)} to ${fmtLong(days[days.length - 1].date)}` : ''}`; };
    const { box } = openDialog('Restore from Google Drive', '<p style="margin-top:0">Loading your backups…</p>', 'Restore', async () => {
      if (!data) { toast('Choose a backup first'); return false; }
      const how = (box.querySelector('input[name=rs-how]:checked') || {}).value || 'new';
      const d = clone(data); delete d.classbookBackup; delete d.savedAt; delete d._owner;
      if (!Array.isArray(d.days) || !Array.isArray(d.units)) { toast('That backup doesn’t look like a Classbook course.'); return false; }
      d.days.forEach(day => (day.sections || []).forEach(sec => { sec.html = sanitize(sec.html || ''); }));
      const existing = state.courses.find(x => x.id === d.id);
      if (how === 'replace' && existing) {
        state.courseId = existing.id;
        commit(c => { Object.keys(c).forEach(k => { if (k !== 'id' && k !== '_owner') delete c[k]; }); Object.assign(c, d, { id: c.id }); });
        state.dayId = (currentDayOf(existing.days) || {}).id; render();
        toast(`Restored ${existing.title} from ${fmtTime(versions.find(v => v.id === rev) ? versions.find(v => v.id === rev).modified : file.modified)}`, 'Undo', () => undo());
      } else {
        d.id = crypto.randomUUID ? crypto.randomUUID() : uid('c'); d.title = (d.title || 'Course') + ' (restored)';
        state.courses.push(d); state.courseId = d.id; state.dayId = (currentDayOf(d.days) || {}).id; scheduleSave(d.id); render();
        toast(`Restored as ${d.title}`);
      }
      if (whenDone) whenDone();
    }, { wide: true });
    const ok = box.querySelector('[data-ok]'); ok.disabled = true;
    const paint = () => {
      const b = box.querySelector('.body');
      if (!backups.length) { b.innerHTML = '<p style="margin-top:0">No Classbook backups in your Drive yet. Turn on Google Drive backup, or click “Back up all courses now.”</p>'; return; }
      const existing = data && state.courses.find(x => x.id === data.id);
      b.innerHTML = `<div class="rs-cols">
        <div><div class="rs-h">Backup</div><div class="rs-list" role="listbox" aria-label="Backups">${backups.map(f => `<button type="button" class="rs-item" data-file="${esc(f.id)}" aria-pressed="${file && file.id === f.id}"><b>${esc(f.name)}</b><span>${esc(fmtTime(f.modified))} · ${fmtSize(f.size)}</span></button>`).join('')}</div></div>
        <div><div class="rs-h">Version</div><div class="rs-list" aria-label="Versions">${file ? (versions.length ? versions.map((v, i) => `<button type="button" class="rs-item" data-rev="${esc(v.id)}" aria-pressed="${rev === v.id}"><b>${esc(fmtTime(v.modified))}</b><span>${i === 0 ? 'Latest · ' : ''}${fmtSize(v.size)}</span></button>`).join('') : '<p class="look-help">Loading versions…</p>') : '<p class="look-help">Choose a backup.</p>'}</div></div></div>
        ${data ? `<div class="rs-sum"><b>${esc(data.title || 'Course')}</b>: ${esc(summary(data))}.</div>
          <fieldset class="gs-where"><legend>Restore as</legend>
          <label class="check"><input type="radio" name="rs-how" value="new" ${existing ? '' : 'checked'}><span>A new course, next to your current ones</span></label>
          ${existing ? `<label class="check"><input type="radio" name="rs-how" value="replace" checked><span>Replace <b>${esc(existing.title)}</b> with this version. Its student link stays the same, and you can undo.</span></label>` : ''}</fieldset>` : ''}`;
      ok.disabled = !data;
    };
    const load = async (fid, rid) => { data = null; paint(); try { data = await DRIVE.read(fid, rid); } catch (e) { toast(e.message); } paint(); };
    box.addEventListener('click', async e => {
      const f = e.target.closest('[data-file]'), v = e.target.closest('[data-rev]');
      if (f) { file = backups.find(x => x.id === f.dataset.file); versions = []; rev = null; paint(); try { versions = await DRIVE.listVersions(file.id); } catch (err) { toast(err.message); } rev = versions[0] && versions[0].id; paint(); load(file.id, rev); }
      if (v) { rev = v.dataset.rev; paint(); load(file.id, rev); }
    });
    (async () => { try { await DRIVE.connect(); backups = await DRIVE.listBackups(); } catch (e) { toast(e.message); } paint(); })();
  }

  /* ---------------- export: Google Doc, Google Sheet, CSV, print ---------------- */
  const htmlToText = html => {
    const t = document.createElement('template'); t.innerHTML = (html || '').replace(/<br\s*\/?>/gi, '\n');
    t.content.querySelectorAll('i[data-icon]').forEach(n => n.remove());
    t.content.querySelectorAll('li').forEach(li => li.prepend('• '));
    t.content.querySelectorAll('img').forEach(im => im.replaceWith(im.alt ? `[Picture: ${im.alt}]` : '[Picture]'));
    t.content.querySelectorAll('p,li,h3,pre,blockquote').forEach(n => n.append('\n'));
    return t.content.textContent.replace(/ /g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  };
  // Section HTML cleaned for export (keeps formatting, drops editor-only attributes).
  const exportHTMLOf = html => { const t = document.createElement('template'); t.innerHTML = sanitize(html || ''); t.content.querySelectorAll('i[data-icon]').forEach(n => n.remove()); return t.innerHTML; };
  // The days an export covers (this day, this unit, a date range or everything), with optional drafts and teacher-only sections.
  function exportDays(c, o) {
    let days = c.days.slice().sort((a, b) => a.date.localeCompare(b.date) || 0);
    if (o.range === 'day') days = days.filter(d => d.id === state.dayId);
    if (o.range === 'unit') { const cur = c.days.find(d => d.id === state.dayId); days = days.filter(d => cur && d.unitId === cur.unitId); }
    if (o.range === 'dates') days = days.filter(d => (!o.from || d.date >= o.from) && (!o.to || d.date <= o.to));
    if (!o.drafts) days = days.filter(d => d.status !== 'draft');
    return days.map(d => ({ day: d, unit: c.units.find(u => u.id === d.unitId),
      sections: d.sections.filter(s => (o.teacher || s.audience !== 'teacher') && hasContent(s)) }));
  }
  // A section's standards as codes, for exports.
  const stdCodes = (c, s) => (s.standards || []).map(id => (c.standards || []).find(x => x.id === id)).filter(Boolean).map(x => x.code);
  // Human label for an export's range ('U3 Securing Networks', 'Dec 1 to Dec 11').
  function rangeLabel(c, o, list) {
    if (!list.length) return '';
    const a = list[0].day.date, b = list[list.length - 1].day.date;
    if (o.range === 'day') return fmtLong(a);
    if (o.range === 'unit' && list[0].unit) return `${list[0].unit.code} ${list[0].unit.title}`.trim();
    return a === b ? fmtLong(a) : `${fmtLong(a)} to ${fmtLong(b)}`;
  }
  // Builds the HTML used for Google Doc export and printing.
  function exportHTML(c, o, list, forPrint) {
    const title = `${c.title}${c.blocks ? ' · Blocks ' + c.blocks : ''}`;
    const days = list.map(({ day, unit, sections }) => `<section class="px-day">
      <h2>${esc(fmtLong(day.date))}${unit ? ` <span class="px-unit">${esc(`${unit.code} ${unit.title}`.trim())}</span>` : ''}${day.status === 'draft' ? ' <span class="px-unit">(draft)</span>' : ''}</h2>
      <table class="px-table" style="width:100%;border-collapse:collapse">${sections.map(s => `<tr>
        <td style="width:24%;vertical-align:top;padding:6px 10px;border:1px solid #c9ced8;font-weight:bold">${esc(s.label)}${s.audience === 'teacher' ? '<br><i style="font-weight:normal;color:#666">Teacher only</i>' : ''}</td>
        <td style="vertical-align:top;padding:6px 10px;border:1px solid #c9ced8">${s.type === 'slide' ? `<p>${esc(slides().textOf(s.slide) || '(slide)')}</p>` : exportHTMLOf(s.html)}${o.standards && stdCodes(c, s).length ? `<p style="color:#555;font-size:90%">Standards: ${esc(stdCodes(c, s).join(', '))}</p>` : ''}</td></tr>`).join('')}</table></section>`).join('');
    const head = `<h1>${esc(title)}</h1><p class="px-sub">${esc(rangeLabel(c, o, list))}${c.subtitle ? ' · ' + esc(c.subtitle) : ''}</p>`;
    return forPrint ? head + days : `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title></head><body style="font-family:Arial,sans-serif">${head}${days}</body></html>`;
  }
  // One row per section, for Google Sheets or Excel.
  function exportCSV(c, o, list) {
    const cell = v => { let x = String(v == null ? '' : v); if (/^[=+@]/.test(x)) x = "'" + x; return '"' + x.replace(/"/g, '""') + '"'; };
    const rows = [['Date', 'Weekday', 'Unit', 'Unit title', 'Status', 'Section', 'Who sees it', 'Text', 'Standards']];
    list.forEach(({ day, unit, sections }) => sections.forEach(s => rows.push([day.date, DOW[parseISO(day.date).getDay()], unit ? unit.code : '', unit ? unit.title : '', day.status || 'published', s.label,
      s.audience === 'teacher' ? 'Teacher only' : 'Everyone', s.type === 'slide' ? (slides().textOf(s.slide) || '(slide)') : htmlToText(s.html), stdCodes(c, s).join(', ')])));
    return rows.map(r => r.map(cell).join(',')).join('\r\n');
  }
  // Saves text as a file download.
  function downloadText(name, text, type) {
    if (store.kind === 'demo') {
      openDialog('Copy the file', `<p style="margin-top:0">The preview can’t download files. Copy this and save it as <b>${esc(name)}</b>, or use your own Classbook site, which downloads it for you.</p><textarea readonly rows="10" class="copy-area">${esc(text.slice(0, 60000))}</textarea>`, 'Copy', async () => { try { await navigator.clipboard.writeText(text); toast('Copied'); } catch (e) { toast('Copy was blocked by the browser'); } return false; });
      return;
    }
    const blob = new Blob([text], { type }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  // Opens the browser's print dialog with a clean, paged version of the days.
  function printView(c, o, list) {
    document.querySelectorAll('.print-root').forEach(n => n.remove());
    const root = document.createElement('div'); root.className = 'print-root';
    root.innerHTML = `<div class="print-bar"><b>Print preview</b><span>${list.length} day${list.length === 1 ? '' : 's'}. Choose “Save as PDF” as the printer to make a PDF.</span><button class="btn primary" data-pr="print">Print or save as PDF</button><button class="btn" data-pr="close">Close</button></div>
      <div class="print-page">${exportHTML(c, o, list, true)}</div>`;
    document.body.appendChild(root); document.body.classList.add('printing');
    const close = () => { root.remove(); document.body.classList.remove('printing'); document.removeEventListener('keydown', onKey, true); };
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('keydown', onKey, true);
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-pr]'); if (!b) return;
      if (b.dataset.pr === 'close') close();
      else { try { window.print(); } catch (err) { /* blocked */ } if (store.kind === 'demo') setTimeout(() => toast('If no print window opened, this preview blocks printing. It works on your own Classbook site.'), 400); }
    });
    root.querySelector('[data-pr=print]').focus();
  }
  // Export options: what to include and the format (Doc, Slides, Sheet, CSV, print, course file).
  function exportDialog() {
    const c = course(); if (!c) return;
    const cur = c.days.find(d => d.id === state.dayId);
    const o = { range: cur ? 'unit' : 'course', from: '', to: '', teacher: true, standards: !!(c.standards || []).length, drafts: false };
    const FORMATS = [['doc', 'Google Doc', 'A formatted agenda in your Drive. Good for a substitute or an administrator.'], ['slides', 'Google Slides', 'One slide per day, laid out like an agenda deck, in your Drive. It can be imported back.'], ['sheet', 'Google Sheet', 'One row per section, in your Drive. Good for planning and reviewing coverage.'],
      ['csv', 'CSV file', 'The same rows as the Sheet, for Excel or anything else.'], ['print', 'Print or PDF', 'A clean printable version. Save it as a PDF from the print window.'], ['json', 'Course file', 'Everything in the course, to back up or move it. Import it with “Import course file.”']];
    const body = () => {
      const list = exportDays(c, o); const secs = list.reduce((n, x) => n + x.sections.length, 0);
      return `<div class="field"><span class="lbl">Which days</span><div class="seg wide" role="group" aria-label="Which days">${[['day', 'This day'], ['unit', 'This unit'], ['dates', 'Dates'], ['course', 'Whole course']].map(([v, l]) => `<button type="button" data-xr="${v}" aria-pressed="${o.range === v}" ${!cur && (v === 'day' || v === 'unit') ? 'disabled' : ''}>${l}</button>`).join('')}</div>
        <div class="x-dates" ${o.range === 'dates' ? '' : 'hidden'}><label>From <input type="date" data-xf="from" value="${esc(o.from)}"></label><label>to <input type="date" data-xf="to" value="${esc(o.to)}"></label></div></div>
        <div class="x-opts"><label class="check"><input type="checkbox" data-xo="teacher" ${o.teacher ? 'checked' : ''}><span>Include teacher-only sections</span></label>
        <label class="check"><input type="checkbox" data-xo="standards" ${o.standards ? 'checked' : ''}><span>Include standards</span></label>
        <label class="check"><input type="checkbox" data-xo="drafts" ${o.drafts ? 'checked' : ''}><span>Include draft days</span></label></div>
        <p class="x-count">${list.length ? `<b>${list.length} day${list.length === 1 ? '' : 's'}</b>, ${secs} section${secs === 1 ? '' : 's'}: ${esc(rangeLabel(c, o, list))}` : 'No days match. Change the dates or options.'}</p>
        <div class="x-formats">${FORMATS.map(([k, l, d]) => `<button type="button" class="x-format" data-xfmt="${k}" ${!list.length && k !== 'json' ? 'disabled' : ''}><b>${l}</b><span>${d}</span></button>`).join('')}</div>
        ${(store.kind === 'demo') ? '<p class="look-help">In this preview, Google Doc and Sheet show what would be created, because the preview can’t reach Google. On your own site they’re saved to your Drive.</p>' : !DRIVE ? '<p class="look-help">Google Doc and Sheet need Google sign-in, which isn’t set up for this Classbook yet (see the setup guide).</p>' : ''}`;
    };
    const { box, close } = openDialog('Export', body(), null, null, { wide: true });
    const repaint = () => { box.querySelector('.body').innerHTML = body(); };
    box.addEventListener('click', async e => {
      const r = e.target.closest('[data-xr]'); if (r) { o.range = r.dataset.xr; if (o.range === 'dates' && !o.from && cur) { o.from = cur.date; o.to = cur.date; } repaint(); return; }
      const f = e.target.closest('[data-xfmt]'); if (!f) return;
      const list = exportDays(c, o); const fmt = f.dataset.xfmt;
      const base = `${c.title} agenda, ${rangeLabel(c, o, list)}`.replace(/[\\/:*?"<>|#&']+/g, ' ').replace(/\s+/g, ' ').trim();
      if (fmt === 'json') { close(); exportCourse(); return; }
      if (fmt === 'csv') { close(); downloadText(base + '.csv', '﻿' + exportCSV(c, o, list), 'text/csv;charset=utf-8'); return; }
      if (fmt === 'print') { close(); printView(c, o, list); return; }
      if (store.kind === 'demo') { close(); exportPreview(fmt, c, o, list, base); return; }
      if (!DRIVE) { toast('Google sign-in isn’t set up for this Classbook yet. See “Google sign-in” in the setup guide.'); return; }
      f.disabled = true; const label = f.querySelector('b').textContent; f.querySelector('b').textContent = 'Creating…';
      try {
        const made = fmt === 'doc' ? await DRIVE.createDoc(base, exportHTML(c, o, list, false)) : fmt === 'slides' ? await DRIVE.createSlides(base, slidesSpec(c, o, list), slideColors(c)) : await DRIVE.createSheet(base, exportCSV(c, o, list));
        const kind = { doc: 'Google Doc', slides: 'Google Slides deck', sheet: 'Google Sheet' }[fmt];
        close(); toast(`${kind} saved to your Classbook folder in Drive`, 'Open', () => window.open(made.webViewLink, '_blank', 'noopener'));
      } catch (err) { f.disabled = false; f.querySelector('b').textContent = label; toast(err.code === 'reconnect' ? 'Google sign-in is needed. Try again.' : err.message); }
    });
    box.addEventListener('change', e => {
      const x = e.target.closest('[data-xo]'); if (x) { o[x.dataset.xo] = x.checked; repaint(); return; }
      const d = e.target.closest('[data-xf]'); if (d) { o[d.dataset.xf] = d.value; repaint(); }
    });
  }
  // Slides export: one slide per day; the footer matches what Import from Google Slides reads.
  // Emoji stand-ins for the section icons (Google Slides can't put an icon inside a table cell).
  const SLIDE_EMOJI = { donow: '✏️', today: '✅', readings: '📖', nb: '📓', exit: '🚪', content_obj: '🎯', lang_obj: '💬', reminder: '🔔', forward: '🔭', vocab: '🔤', activity: '🧩', slide: '🖼️', custom: '⭐', note: '📝', assessment: '📋' };
  // The data the Google Slides export needs: days, sections, colors and fonts.
  function slidesSpec(c, o, list) {
    const v = themeVars(c);
    return list.map(({ day, unit, sections }) => {
      const d = parseISO(day.date);
      return { title: fmtLong(day.date), subtitle: [unit ? `${unit.code} ${unit.title}`.trim() : '', c.title, c.blocks ? 'Blocks ' + c.blocks : ''].filter(Boolean).join('  ·  '), footer: `Agenda - ${unit ? `${unit.code} ${unit.title}`.trim() : 'Unit'}   ${c.title}   ${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}${c.initials ? '   ' + c.initials : ''}`,
        rows: sections.map(s => ({ label: s.label + (s.audience === 'teacher' ? ' (teacher only)' : ''), color: /^#[0-9a-f]{6}$/i.test(v['sec-' + typeOf(s).color] || '') ? v['sec-' + typeOf(s).color] : null,
          icon: /^e:/.test(s.icon || '') ? s.icon.slice(2) : (SLIDE_EMOJI[s.type] || ''), text: (s.type === 'slide' ? (slides().textOf(s.slide) || '(slide)') : htmlToText(s.html)) + (o.standards && stdCodes(c, s).length ? `\nStandards: ${stdCodes(c, s).join(', ')}` : '') })) };
    });
  }
  // The course theme's CSS variables as a plain object.
  function themeVars(c) { const v = {}; themeStyle(c.theme).split(';').forEach(kv => { const i = kv.indexOf(':'); if (i > 0) v[kv.slice(2, i)] = kv.slice(i + 1); }); return v; }
  // Theme colors converted for the Slides API (RGB 0–1).
  function slideColors(c) {
    const v = themeVars(c);
    const hex = (x, fb) => /^#[0-9a-f]{6}$/i.test(x || '') ? x : fb;
    const dark = (THEMES[c.theme.preset] || THEMES.clean).dark;
    const fam = f => (String(f || '').match(/"([^"]+)"/) || [])[1] || 'Arial';
    const surface = hex(v.surface, hex(v.bg, dark ? '#111111' : '#ffffff'));
    const ink = hex(v.ink, dark ? '#ffffff' : '#111111');
    return { bg: hex(v.bg, surface), surface, labelBg: hex(v['label-bg'], surface), ink, labelInk: hex(v['label-ink'], ink), muted: hex(v.muted, '#666666'), line: hex(v.line, dark ? '#444444' : '#d0d4dc'),
      accent: hex(v.accent, ink), lesson: hex(v.lesson, hex(v['accent-text'], ink)), font: fam(v['body-font']), headFont: fam(v['head-font']), labelFont: fam(v['label-font'] || v['head-font']) };
  }
  // A small preview of what the chosen export format will look like.
  function exportPreview(fmt, c, o, list, base) {
    if (fmt === 'slides') {
      const k = slideColors(c);
      const les = t => esc(t).replace(/\b(\d{1,2}\.\d{1,2}(?:\.\d{1,2})?)(?=[:\s)]|$)/g, `<b style="color:${k.lesson}">$1</b>`).replace(/\n/g, '<br>');
      const inner = `<div class="x-slideprev">${slidesSpec(c, o, list).map(d => `<div class="x-slide" style="background:${k.bg};color:${k.ink}"><div class="x-slide-t" style="font-family:'${esc(k.headFont)}',Arial,sans-serif">${esc(d.title)}</div><div class="x-slide-bar" style="background:${k.accent}"></div><div class="x-slide-sub" style="color:${k.muted}">${esc(d.subtitle)}</div>
        <table style="border-color:${k.line}">${d.rows.map(r => `<tr><th style="background:${k.labelBg};border-color:${k.line};${r.color ? `border-left:3px solid ${r.color};` : ''}color:${k.labelInk}">${r.icon ? esc(r.icon) + ' ' : ''}${esc(r.label)}</th><td style="background:${k.surface};border-color:${k.line}">${les(r.text)}</td></tr>`).join('')}</table>
        <div class="x-slide-f" style="color:${k.muted}">${esc(d.footer)}</div></div>`).join('')}</div>`;
      openDialog(`Google Slides: ${base}`, `<div class="gs-note" style="margin-top:0">This preview can’t reach Google, so here’s what the deck saved to the <b>Classbook</b> folder in your Drive would hold: ${list.length} slide${list.length === 1 ? '' : 's'}, one per day, in the course’s theme colors.</div>${inner}`, null, null, { wide: true });
      return;
    }
    const inner = fmt === 'doc' ? `<div class="x-docprev">${exportHTML(c, o, list, true)}</div>`
      : (() => { const rows = exportCSV(c, o, list).split('\r\n').map(line => { const out = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; });
        return `<div class="x-sheetprev"><table>${rows.slice(0, 200).map((r, i) => `<tr>${r.map(v => i ? `<td>${esc(v)}</td>` : `<th>${esc(v)}</th>`).join('')}</tr>`).join('')}</table></div>`; })();
    openDialog(`${fmt === 'doc' ? 'Google Doc' : 'Google Sheet'}: ${base}`, `<div class="gs-note" style="margin-top:0">This preview can’t reach Google, so here’s what would be saved to the <b>Classbook</b> folder in your Drive.</div>${inner}`, null, null, { wide: true });
  }

  // Downloads the whole course as a .json file (backup or sharing with another teacher).
  function exportCourse() {
    const c = clone(course()); delete c._owner;
    if (store.kind === 'demo') {
      const json = JSON.stringify(c);
      openDialog('Course file', `<p>The preview can’t download files. Copy this text and save it as a .json file, or use the deployed app, which downloads it for you.</p><textarea readonly rows="8" style="width:100%;font-family:monospace;font-size:12px;border:1px solid var(--ui-line);border-radius:8px;padding:8px">${esc(json.slice(0, 20000))}${json.length > 20000 ? '…' : ''}</textarea>`, 'Copy', async () => { try { await navigator.clipboard.writeText(json); toast('Copied'); } catch (e) { toast('Copy was blocked by the browser'); } return false; });
      return;
    }
    const blob = new Blob([JSON.stringify(c, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = (c.title || 'course').replace(/[^\w\- ]+/g, '').trim() + '.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* ---------------- bell schedule ---------------- */
  const WEEK = [[1, 'M'], [2, 'T'], [3, 'W'], [4, 'Th'], [5, 'F']];
  // Where we are in the bell schedule: { kind: 'in', name, left } during a block, { kind: 'soon', … } in the 15 minutes before one, or null. offset = seconds the school bell runs late (+) or early (−).
  function bellStatus(bells, offset = 0, now = new Date()) {
    now = new Date(now.getTime() - (offset || 0) * 1000);
    const dow = now.getDay(); const mins = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
    const toM = t => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? (+m[1]) * 60 + (+m[2]) : NaN; };
    let best = null;
    (bells || []).forEach(b => {
      const st = toM(b.start), en = toM(b.end);
      if (isNaN(st) || isNaN(en) || en <= st || !(b.days || [1, 2, 3, 4, 5]).includes(dow)) return;
      if (mins >= st && mins < en) { const left = (en - mins) * 60; if (!best || best.kind !== 'in' || left < best.left) best = { kind: 'in', name: b.name, left }; }
      else if (mins < st && st - mins <= 15 && (!best || (best.kind === 'soon' && (st - mins) * 60 < best.left))) best = { kind: 'soon', name: b.name, left: (st - mins) * 60 };
    });
    return best;
  }
  // Seconds → '12 min' or '1:05' for the bell countdown.
  const fmtLeft = sec => sec >= 120 ? `${Math.ceil(sec / 60)} min` : `${Math.floor(sec / 60)}:${pad(Math.floor(sec % 60))}`;
  // Countdown text: 'D Block · 12 min left' or 'F Block starts in 3 min'.
  function bellText(st) { return !st ? '' : st.kind === 'in' ? `${st.name ? st.name + ' · ' : ''}${fmtLeft(st.left)} left` : `${st.name || 'Class'} starts in ${fmtLeft(st.left)}`; }
  // Updates the bell countdown in present mode and on the student page.
  function paintBells() {
    const pres = document.querySelector('.present .bell');
    if (pres) { const c0 = course() || {}; const st = bellStatus(c0.bells, c0.bellOffset); pres.hidden = !st; if (st) { pres.textContent = bellText(st); pres.className = 'bell ' + (st.kind === 'soon' ? 'soon' : st.left <= 60 ? 'crit' : st.left <= 300 ? 'warn' : ''); } }
    document.querySelectorAll('[data-bell]').forEach(elm => {
      const st = bellStatus(state.studentBells, state.studentBellOffset); elm.hidden = !st;
      if (st) { elm.textContent = bellText(st); elm.className = 'bell-chip ' + (st.kind === 'soon' ? 'soon' : st.left <= 60 ? 'crit' : st.left <= 300 ? 'warn' : ''); }
    });
  }
  setInterval(paintBells, 1000);

  /* ================= school calendar, snow-day shift, day countdowns, name picker ================= */

  /* ---- school calendar (.ics) ----
     Saved with the course: the calendar's name and address, and its events as dates. Events that mean no school
     (holidays, vacations, closings) are marked, and those dates are skipped when counting school days or shifting days. */
  const NO_SCHOOL_RE = /no school|no classes|schools? (are |is )?closed|closed|holiday|vacation|recess|break\b|day off|non[- ]?student|professional (development|learning) day|staff development|teacher (work|planning) day|observed|thanksgiving|indigenous|columbus|veterans|martin luther king|mlk|presidents|patriots|memorial day|juneteenth|independence day|labor day|good friday|new year/i;
  const NOT_OFF_RE = /early (release|dismissal)|half[- ]day|first day|last day|open house|conference|exam|deadline|report card|picture day|returns?/i;
  // Undoes .ics line folding (long lines continue on lines that start with a space).
  function unfoldICS(text) { return text.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, ''); }
  // Reads an .ics date or date-time (all-day, UTC 'Z', or local) into { iso, allDay }.
  function icsDate(v, tzid) {
    // 20270118 | 20270118T140000Z | 20270118T090000 (local or TZID)
    const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?/.exec(v || ''); if (!m) return null;
    if (!m[4]) return { iso: `${m[1]}-${m[2]}-${m[3]}`, allDay: true };
    const d = m[7] ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6])) : new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
    return { iso: isoOf(d), allDay: false, midnight: !m[7] && m[4] === '00' && m[5] === '00' };
  }
  // Unescapes .ics text values (\, \; \n).
  const icsText = v => (v || '').replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();
  // Reads an .ics calendar into { name, events: [{ id, title, start, end (inclusive), noSchool }] }. Skips cancelled events and drops duplicates.
  function parseICS(text) {
    const lines = unfoldICS(text).split('\n'); const events = []; let cur = null, calName = '';
    for (const line of lines) {
      const i = line.indexOf(':'); if (i < 0) continue;
      const head = line.slice(0, i), val = line.slice(i + 1); const key = head.split(';')[0].toUpperCase();
      if (key === 'BEGIN' && val.trim() === 'VEVENT') cur = {};
      else if (key === 'END' && val.trim() === 'VEVENT') { if (cur && cur.start) events.push(cur); cur = null; }
      else if (key === 'X-WR-CALNAME' && !cur) calName = icsText(val);
      else if (cur) {
        if (key === 'SUMMARY') cur.title = icsText(val);
        if (key === 'DTSTART') cur.start = icsDate(val.trim());
        if (key === 'DTEND') cur.end = icsDate(val.trim());
        if (key === 'STATUS' && /CANCELLED/i.test(val)) cur.cancelled = true;
        if (key === 'UID') cur.uid = val.trim();
      }
    }
    const out = [];
    events.forEach(e => {
      if (e.cancelled) return;
      let end = e.start.iso;
      if (e.end) {
        if (e.end.allDay || e.end.midnight) { const d = parseISO(e.end.iso); d.setDate(d.getDate() - 1); end = isoOf(d); } else end = e.end.iso; // all-day ends are exclusive
        if (end < e.start.iso) end = e.start.iso;
      }
      const title = e.title || 'Event';
      out.push({ id: (e.uid || uid('ev')).slice(0, 80) + '|' + e.start.iso, title, start: e.start.iso, end, noSchool: NO_SCHOOL_RE.test(title) && !NOT_OFF_RE.test(title) });
    });
    out.sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
    // drop exact duplicates (some feeds list an event once per school)
    const seen = new Set(); return { name: calName, events: out.filter(e => { const k = e.start + e.end + e.title.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }) };
  }
  // A course's school calendars (older courses had a single "calendar"; it's read as a list of one).
  const calsOf = c => (c && c.calendars) ? c.calendars : (c && c.calendar && (c.calendar.events || []).length ? [Object.assign({ id: 'cal-1' }, c.calendar)] : []);
  const CAL_COLORS = ['#2f5bea', '#0b8043', '#e67c00', '#8e24aa', '#d81b60', '#039be5'];
  const calColor = (cal, i) => CAL_COLORS[i % CAL_COLORS.length];
  // Every event from every calendar, each tagged with the calendar it came from.
  const allEvents = c => calsOf(c).flatMap(cal => cal.events.map(e => Object.assign({}, e, { cal: cal.name || 'Calendar', calId: cal.id })));
  // Dates with no school for this course: marked events from all its calendars plus days added by hand (such as snow days).
  function offDates(c) {
    const set = new Set(((c && c.offDays) || []).map(o => o.date));
    allEvents(c).forEach(e => { if (!e.noSchool) return; const d = parseISO(e.start), end = parseISO(e.end); let guard = 0; while (d <= end && guard++ < 120) { set.add(isoOf(d)); d.setDate(d.getDate() + 1); } });
    return set;
  }
  // Weekdays the course meets (1=Mon … 5=Fri); Monday–Friday unless set.
  const meetDays = c => (c && c.meetDays && c.meetDays.length ? c.meetDays : [1, 2, 3, 4, 5]);
  // True if a date is one of the given weekdays and not a no-school date.
  const isSchoolDay = (iso, off, days = [1, 2, 3, 4, 5]) => days.includes(parseISO(iso).getDay()) && !off.has(iso);
  // School days after today and before the target day (today and the day itself aren't counted).
  function daysUntil(c, target) {
    const t = todayISO(); const off = offDates(c);
    const cal = Math.round((parseISO(target) - parseISO(t)) / 86400000);
    let school = 0; const d = parseISO(t); d.setDate(d.getDate() + 1);
    for (let i = 0; i < 800 && isoOf(d) < target; i++) { if (isSchoolDay(isoOf(d), off)) school++; d.setDate(d.getDate() + 1); }
    return { cal, school: cal > 0 ? school : 0 };
  }

  // Fetches an .ics address. Throws code 'cors' when the site doesn't allow other websites to read it.
  async function loadCalendarFromURL(url) {
    url = url.trim().replace(/^webcal:\/\//i, 'https://');
    if (!/^https:\/\//i.test(url)) throw new Error('Paste a calendar address that starts with https:// or webcal://.');
    let r;
    try { r = await fetch(url, { mode: 'cors', cache: 'no-store' }); }
    catch (e) { const err = new Error('blocked'); err.code = 'cors'; throw err; }
    if (!r.ok) throw new Error(`The calendar website answered with an error (${r.status}). Check the address.`);
    const text = await r.text();
    if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error('That address didn’t return a calendar (.ics) file.');
    return parseICS(text);
  }
  /* ---- Google Calendar ----
     Reads (never changes) one of the teacher's Google calendars: their own, one shared with them, a district
     calendar they subscribed to by URL in Google Calendar, or Google's public holiday calendars. */
  const GCAL_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m9 16 2 2 4-4"/></svg>';
  const GCAL_SCOPE = 'https://www.googleapis.com/auth/calendar.readonly';
  const GCAL_API = 'https://www.googleapis.com/calendar/v3';
  const GCAL_PUBLIC = [['en.usa#holiday@group.v.calendar.google.com', 'Holidays in the United States']];
  // True in the offline preview, where Google Calendar is simulated with sample data.
  const gcalDemo = () => store.kind === 'demo' && window.ClassbookGcalSample;
  // GET from the Google Calendar API with the teacher's token (read-only scope).
  async function gcalGet(path, interactive) {
    const token = interactive ? await window.ClassbookGoogle.getToken(GCAL_SCOPE) : window.ClassbookGoogle.tokenNow(GCAL_SCOPE);
    if (!token) { const e = new Error('Reconnect to Google to sync the calendar.'); e.code = 'reconnect'; throw e; }
    const r = await fetch(GCAL_API + path, { headers: { Authorization: 'Bearer ' + token } });
    if (r.ok) return r.json();
    let msg = ''; try { msg = ((await r.json()).error || {}).message || ''; } catch (e) { /* not JSON */ }
    if (r.status === 401) { window.ClassbookGoogle.forget(GCAL_SCOPE); const e = new Error('Reconnect to Google to sync the calendar.'); e.code = 'reconnect'; throw e; }
    if (r.status === 404) throw new Error('Google Calendar couldn’t find that calendar, or your account can’t see it.');
    if (r.status === 403 && /has not been used|is disabled/i.test(msg)) throw new Error('The Google Calendar API isn’t turned on for this Classbook’s Google Cloud project (see the setup guide).');
    throw new Error(msg || 'Google Calendar returned an error (' + r.status + ').');
  }
  // The teacher's Google calendars, plus Google's public US holiday calendar.
  async function gcalCalendars(interactive) {
    if (gcalDemo()) return window.ClassbookGcalSample.calendars.map(x => ({ id: x.id, name: x.summary, primary: !!x.primary, color: x.backgroundColor }));
    const r = await gcalGet('/users/me/calendarList?minAccessRole=reader&maxResults=250&fields=items(id,summary,summaryOverride,primary,backgroundColor)', interactive);
    const list = (r.items || []).map(x => ({ id: x.id, name: x.summaryOverride || x.summary || x.id, primary: !!x.primary, color: x.backgroundColor }));
    GCAL_PUBLIC.forEach(([id, name]) => { if (!list.some(x => x.id === id)) list.push({ id, name, color: '#f6bf26' }); });
    return list.sort((a, b) => (b.primary - a.primary) || a.name.localeCompare(b.name));
  }
  // Google's events → Classbook's calendar events (all-day end dates in Google are exclusive, like .ics).
  function gcalToEvents(items) {
    const out = [];
    (items || []).forEach(it => {
      if (it.status === 'cancelled' || !it.start) return;
      const title = (it.summary || 'Event').trim();
      let start, end;
      if (it.start.date) { start = it.start.date; const e = parseISO((it.end && it.end.date) || it.start.date); e.setDate(e.getDate() - 1); end = isoOf(e) < start ? start : isoOf(e); }
      else { start = isoOf(new Date(it.start.dateTime)); end = it.end && it.end.dateTime ? isoOf(new Date(new Date(it.end.dateTime).getTime() - 1)) : start; if (end < start) end = start; }
      out.push({ id: 'g:' + it.id, title, start, end, noSchool: NO_SCHOOL_RE.test(title) && !NOT_OFF_RE.test(title) });
    });
    return out.sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
  }
  // Events from a Google calendar (about 7 months back to 16 months ahead), all pages.
  async function gcalEvents(calId, interactive) {
    if (gcalDemo()) return gcalToEvents(window.ClassbookGcalSample.events[calId] || []);
    const min = new Date(Date.now() - 200 * 86400000).toISOString(), max = new Date(Date.now() + 500 * 86400000).toISOString();
    let items = [], page = '', guard = 0;
    do {
      const r = await gcalGet(`/calendars/${encodeURIComponent(calId)}/events?singleEvents=true&orderBy=startTime&showDeleted=false&maxResults=2500&timeMin=${encodeURIComponent(min)}&timeMax=${encodeURIComponent(max)}&fields=items(id,status,summary,start,end),nextPageToken${page ? '&pageToken=' + encodeURIComponent(page) : ''}`, interactive);
      items = items.concat(r.items || []); page = r.nextPageToken || '';
    } while (page && guard++ < 10);
    return gcalToEvents(items);
  }
  // Keeps the teacher's no-school choices for events that are still in the calendar.
  function mergeEvents(oldEvents, fresh) { const prev = new Map((oldEvents || []).map(e => [e.id, e.noSchool])); fresh.forEach(e => { if (prev.has(e.id)) e.noSchool = prev.get(e.id); }); return fresh; }
  // Quietly refresh Google calendars that haven't synced for a while, when Google access is already granted.
  async function gcalAutoSync(c) {
    const stale = calsOf(c).filter(cal => cal.source && cal.source.type === 'google' && (!cal.loadedAt || Date.now() - Date.parse(cal.loadedAt) > 6 * 3600000));
    if (!stale.length || (!gcalDemo() && !window.ClassbookGoogle.tokenNow(GCAL_SCOPE))) return false;
    let changed = false;
    for (const cal of stale) {
      try {
        const fresh = mergeEvents(cal.events, await gcalEvents(cal.source.id, false));
        const next = Object.assign({}, cal, { events: fresh, loadedAt: new Date().toISOString() });
        state.courses.forEach(o => { const list = calsOf(o); const i = list.findIndex(x => x.source && x.source.id === cal.source.id); if (i >= 0) { o.calendars = list.slice(); o.calendars[i] = Object.assign(clone(next), { id: list[i].id }); delete o.calendar; scheduleSave(o.id); } });
        changed = true;
      } catch (e) { /* try again next time */ }
    }
    return changed;
  }

  // School calendars: add several (.ics links, files, Google calendars), refresh or remove each one, mark no-school days, set meeting days.
  function calendarDialog(after) {
    const c = course(); if (!c) return;
    let cals = clone(calsOf(c));
    let days = clone(meetDays(c)); let offDays = clone(c.offDays || []);
    const t = todayISO(), recent = isoOf(new Date(Date.now() - 30 * 86400000));
    const srcLabel = cal => cal.source && cal.source.type === 'google' ? 'Google Calendar' : cal.url ? 'Calendar link' : 'File';
    const cardHTML = (cal, i) => {
      const evs = cal.events.filter(e => e.end >= recent); const off = cal.events.filter(e => e.noSchool && e.end >= t).length;
      const when = cal.loadedAt ? `${cal.source && cal.source.type === 'google' ? 'synced' : 'loaded'} ${esc(fmtShort(isoOf(new Date(cal.loadedAt))))}` : '';
      return `<div class="cal-card" data-cal="${esc(cal.id)}" style="--cal:${esc(calColor(cal, i))}">
        <div class="cal-card-h"><span class="cal-dot"></span><div class="cal-card-t"><b>${esc(cal.name || 'Calendar')}</b><span>${esc(srcLabel(cal))} · ${cal.events.length} event${cal.events.length === 1 ? '' : 's'} · ${off} upcoming with no school${when ? ' · ' + when : ''}</span></div>
          <div class="cal-card-b">${cal.source && cal.source.type === 'google' ? `<button type="button" class="btn small" data-calref="${esc(cal.id)}">Sync now</button>` : cal.url ? `<button type="button" class="btn small" data-calref="${esc(cal.id)}">Refresh</button>` : ''}${cal.source && cal.source.type === 'google' ? '' : `<label class="btn small">${cal.url ? 'Newer file' : 'Replace file'}<input type="file" accept=".ics,text/calendar" data-calrefile="${esc(cal.id)}" hidden></label>`}<button type="button" class="icon-btn" data-caldel="${esc(cal.id)}" aria-label="Remove ${esc(cal.name || 'calendar')}">✕</button></div></div>
        <div class="gs-note" data-calcardmsg hidden></div>
        <details class="cal-evs"><summary>Check the days with no school (${evs.length} recent and upcoming events)</summary>
          ${evs.length ? `<div class="cal-list">${evs.map(e => `<label class="cal-ev ${e.end < t ? 'past' : ''}"><input type="checkbox" data-ev="${esc(cal.id)}|${esc(e.id)}" ${e.noSchool ? 'checked' : ''}><span class="cal-d">${esc(fmtShort(e.start))}${e.end !== e.start ? ' – ' + esc(fmtShort(e.end)) : ''}</span><span class="cal-t">${esc(e.title)}</span></label>`).join('')}</div>` : '<p class="look-help">No recent or upcoming events in this calendar.</p>'}
        </details></div>`;
    };
    const listHTML = () => cals.length ? cals.map(cardHTML).join('') : '<p class="look-help">No calendars yet. Add your district calendar, your school’s own, or US holidays below. You can add as many as you need; their no-school days are combined.</p>';
    const offHTML = () => offDays.length ? offDays.map(o => `<span class="off-chip">${esc(fmtShort(o.date))}${o.note ? ' · ' + esc(o.note) : ''}<button type="button" data-offdel="${esc(o.date)}" aria-label="Remove ${esc(fmtShort(o.date))}">✕</button></span>`).join('') : '<span class="look-help">None yet. Snow days you shift for are added here.</span>';
    const { box } = openDialog('School calendars', `
      <p class="look-help" style="margin-top:0">Calendars let countdowns count school days and the snow-day shift skip holidays. Classbook guesses which events mean no school (holidays, vacations, closings); open a calendar’s list to fix any it got wrong.</p>
      <div class="cal-cards" data-cals>${listHTML()}</div>
      <div class="look-label" style="margin-top:16px">Add a calendar</div>
      <div class="cal-load"><input type="url" data-f="url" placeholder="https://www.yourdistrict.org/calendar/events.ics" aria-label="Calendar address (.ics)"><button type="button" class="btn" data-calload>Add link</button><label class="btn">Add .ics file<input type="file" accept=".ics,text/calendar" data-calfile hidden></label></div>
      <div class="cal-or"><span>or</span><button type="button" class="btn" data-gcal>${GCAL_ICON} Add from Google Calendar</button></div>
      <div data-gcalpick hidden></div>
      <div class="gs-note" data-calmsg hidden></div>
      <div class="look-label" style="margin-top:16px">Other days with no school</div>
      <div class="off-days" data-offlist>${offHTML()}</div>
      <div class="cal-addoff"><input type="date" data-f="offdate" aria-label="Date with no school"><input type="text" data-f="offnote" placeholder="Snow day" aria-label="Note"><button type="button" class="btn small" data-offadd>Add day</button></div>
      <div class="look-label" style="margin-top:14px">This course meets on</div>
      <div class="bell-days ch-days">${WEEK.map(([n, l]) => `<label><input type="checkbox" data-md="${n}" ${days.includes(n) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
      ${state.courses.length > 1 ? `<label class="check" style="margin-top:12px"><input type="checkbox" data-f="all" checked><span>Use these calendars and days off for all my courses</span></label>` : ''}`, 'Save calendars', b => {
      days = [...b.querySelectorAll('[data-md]:checked')].map(x => +x.dataset.md);
      if (!days.length) { toast('Pick at least one day the course meets.'); return false; }
      const all = b.querySelector('[data-f=all]') && b.querySelector('[data-f=all]').checked;
      commit(x => { x.calendars = cals; delete x.calendar; x.offDays = offDays; x.meetDays = days; });
      if (all) state.courses.forEach(o => { if (o.id !== c.id) { o.calendars = clone(cals); delete o.calendar; o.offDays = clone(offDays); scheduleSave(o.id); } });
      toast(cals.length ? `Saved ${cals.length} calendar${cals.length === 1 ? '' : 's'}` : 'Calendars saved'); if (after) setTimeout(after, 50);
    }, {
      wide: true, onMount(b) {
        const msg = b.querySelector('[data-calmsg]'); const pickEl = b.querySelector('[data-gcalpick]');
        const show = (el, html, warn) => { el.hidden = false; el.className = 'gs-note' + (warn ? ' warn' : ''); el.innerHTML = html; };
        const repaint = () => { b.querySelector('[data-cals]').innerHTML = listHTML(); };
        const corsHelp = url => `That calendar’s website doesn’t let other websites read it directly. <a href="${esc(url.replace(/^webcal:/i, 'https:'))}" target="_blank" rel="noopener">Open the calendar link</a> to download the .ics file and add it as a file, or subscribe to the link in Google Calendar (click <b>+</b> next to <b>Other calendars</b>, then <b>From URL</b>) and use <b>Add from Google Calendar</b>, which keeps it up to date.`;
        // Adds a calendar, or replaces the one with the same source (same link, same Google calendar, or the card being refreshed).
        const took = (parsed, meta, replaceId) => {
          if (!parsed.events.length) { show(msg, 'That calendar has no events Classbook could read.', true); return null; }
          const same = cals.find(x => x.id === replaceId) || cals.find(x => (meta.source && x.source && x.source.id === meta.source.id) || (meta.url && x.url === meta.url));
          if (same) mergeEvents(same.events, parsed.events);
          const cal = Object.assign({ id: same ? same.id : uid('cal'), name: parsed.name || (same && same.name) || 'School calendar', url: meta.url || (same && same.url) || '', source: meta.source || (same && same.source) || null }, { loadedAt: new Date().toISOString(), events: parsed.events });
          if (same) cals[cals.indexOf(same)] = cal; else cals.push(cal);
          repaint();
          const n = parsed.events.filter(e => e.noSchool && e.end >= t).length;
          show(msg, `${same ? 'Updated' : 'Added'} ${esc(cal.name)} ${meta.how}: ${parsed.events.length} events, ${n} upcoming with no school.${cals.length > 1 ? ` You have ${cals.length} calendars; their no-school days are combined.` : ''}`);
          return cal;
        };
        const useGcal = async (id, name, replaceId) => {
          show(msg, 'Syncing from Google Calendar…');
          try { took({ name, events: await gcalEvents(id, true) }, { source: { type: 'google', id }, how: 'from Google Calendar' }, replaceId); pickEl.hidden = true; }
          catch (err) { show(msg, esc(err.message), true); }
        };
        const readFile = async (file, replaceId) => {
          try { const text = await file.text(); if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error('That file isn’t a calendar (.ics) file.'); const keep = replaceId ? cals.find(x => x.id === replaceId) : null; took(parseICS(text), { url: keep ? keep.url : '', source: keep ? keep.source : null, how: 'from the file' }, replaceId); }
          catch (err) { show(msg, esc(err.message), true); }
        };
        b.addEventListener('click', async e => {
          if (e.target.closest('[data-gcal]')) {
            if (!gcalDemo() && !window.ClassbookGoogle.configured()) { show(msg, 'Google Calendar works once Google sign-in is set up for this Classbook (see the setup guide).', true); return; }
            show(msg, 'Asking Google for your calendars…');
            try {
              const list = await gcalCalendars(true); msg.hidden = true;
              const used = new Set(cals.filter(x => x.source && x.source.type === 'google').map(x => x.source.id));
              pickEl.hidden = false;
              pickEl.innerHTML = `<div class="look-label">Pick a calendar to add</div><div class="cal-list gcal-list">${list.map(x => `<button type="button" class="cal-ev" data-gcalid="${esc(x.id)}" data-gcalname="${esc(x.name)}" aria-current="${used.has(x.id)}"><span class="gcal-dot" style="background:${esc(x.color || '#999')}"></span><span class="cal-t">${esc(x.name)}${x.primary ? ' <small>(your calendar)</small>' : ''}</span><span class="cd-mini">${used.has(x.id) ? 'Added · sync again' : 'Add'}</span></button>`).join('')}</div>
                <p class="look-help">Don’t see your district’s calendar? In Google Calendar, click <b>+</b> next to <b>Other calendars</b>, choose <b>From URL</b>, and paste its .ics link (your district’s website usually has one). Google keeps it up to date, and it shows up here.</p>`;
            } catch (err) { show(msg, esc(err.message), true); }
          }
          const gi = e.target.closest('[data-gcalid]'); if (gi) useGcal(gi.dataset.gcalid, gi.dataset.gcalname);
          if (e.target.closest('[data-calload]')) {
            const url = b.querySelector('[data-f=url]').value.trim().replace(/^webcal:\/\//i, 'https://'); show(msg, 'Loading…');
            try { took(await loadCalendarFromURL(url), { url, how: 'from its link' }); b.querySelector('[data-f=url]').value = ''; }
            catch (err) { show(msg, err.code === 'cors' ? corsHelp(url) : esc(err.message), true); }
          }
          const ref = e.target.closest('[data-calref]');
          if (ref) {
            const cal = cals.find(x => x.id === ref.dataset.calref); if (!cal) return;
            const cardMsg = ref.closest('.cal-card').querySelector('[data-calcardmsg]');
            if (cal.source && cal.source.type === 'google') { useGcal(cal.source.id, cal.name, cal.id); return; }
            show(cardMsg, 'Loading…');
            try { took(await loadCalendarFromURL(cal.url), { url: cal.url, how: 'from its link' }, cal.id); }
            catch (err) { show(cardMsg, err.code === 'cors' ? corsHelp(cal.url) + ' Then click <b>Newer file</b> on this calendar.' : esc(err.message), true); }
          }
          const del = e.target.closest('[data-caldel]');
          if (del) { const cal = cals.find(x => x.id === del.dataset.caldel); cals = cals.filter(x => x.id !== del.dataset.caldel); repaint(); show(msg, `Removed ${esc((cal && cal.name) || 'the calendar')}. Click <b>Save calendars</b> to keep this change, or Cancel to undo it.`); }
          if (e.target.closest('[data-offadd]')) {
            const d = b.querySelector('[data-f=offdate]').value; if (!d) { toast('Pick a date first.'); return; }
            if (!offDays.some(o => o.date === d)) offDays.push({ date: d, note: b.querySelector('[data-f=offnote]').value.trim() }); offDays.sort((x, y) => x.date.localeCompare(y.date));
            b.querySelector('[data-offlist]').innerHTML = offHTML(); b.querySelector('[data-f=offdate]').value = ''; b.querySelector('[data-f=offnote]').value = '';
          }
          const od = e.target.closest('[data-offdel]'); if (od) { offDays = offDays.filter(o => o.date !== od.dataset.offdel); b.querySelector('[data-offlist]').innerHTML = offHTML(); }
        });
        b.addEventListener('change', async e => {
          const ev = e.target.closest('[data-ev]');
          if (ev) { const [cid, eid] = [ev.dataset.ev.slice(0, ev.dataset.ev.indexOf('|')), ev.dataset.ev.slice(ev.dataset.ev.indexOf('|') + 1)]; const cal = cals.find(y => y.id === cid); const x = cal && cal.events.find(y => y.id === eid); if (x) x.noSchool = ev.checked; }
          if (e.target.matches('[data-calfile]')) { const f = e.target.files[0]; if (f) await readFile(f); e.target.value = ''; }
          if (e.target.matches('[data-calrefile]')) { const f = e.target.files[0]; if (f) await readFile(f, e.target.dataset.calrefile); e.target.value = ''; }
        });
      }
    });
    return box;
  }

  /* ---- snow-day shift ----
     Moves every day from a date onward by a number of class days, skipping weekends, days the course doesn't meet and
     no-school dates. Order is kept; days on the same date stay together; scheduled publish times move with their day. */
  function shiftPlan(c, from, n) {
    const off = offDates(c), md = meetDays(c);
    const isClass = iso => isSchoolDay(iso, off, md);
    const step = (iso, dir) => { const d = parseISO(iso); let guard = 0; do { d.setDate(d.getDate() + dir); } while (!isClass(isoOf(d)) && guard++ < 400); return isoOf(d); };
    const snap = iso => isClass(iso) ? iso : step(iso, 1);
    const moved = c.days.filter(d => d.date >= from).map(d => { let to = snap(d.date); for (let k = 0; k < Math.abs(n); k++) to = step(to, n > 0 ? 1 : -1); return { d, to }; });
    const blocked = n < 0 && moved.some(m => m.to < from);
    return { moved, blocked };
  }
  // Snow-day shift: moves every day from a date on by N class days, with a preview and undo.
  function shiftDialog(from) {
    const c = course(); if (!c) return;
    const start = from || ((day() && day().date >= todayISO()) ? day().date : todayISO());
    const html = () => `
      <p class="look-help" style="margin-top:0">Lost a day to snow, an assembly or testing? Move every day from a date onward, and the lessons keep their order. Weekends, days the course doesn’t meet${calsOf(c).length ? ' and no-school days on your school calendars' : ''} are skipped.</p>
      <div class="grid2">
        <label class="field"><span>Starting with the day on</span><input type="date" data-f="from" value="${esc(start)}"></label>
        <label class="field"><span>Move it</span><span class="shift-n"><input type="number" min="1" max="30" value="1" data-f="n" aria-label="Number of class days"><select data-f="dir"><option value="1">class days later</option><option value="-1">class days earlier</option></select></span></label>
      </div>
      <label class="check"><input type="checkbox" data-f="mark" checked><span>Mark <b data-markd></b> as no school, so countdowns and future shifts skip it</span></label>
      <div class="gs-note" data-prev></div>
      ${calsOf(c).length ? '' : '<p class="look-help">Tip: add your <button type="button" class="linkish" data-opencal>school calendar</button> so shifts skip holidays and vacations.</p>'}`;
    const preview = b => {
      const from = b.querySelector('[data-f=from]').value, n = (+b.querySelector('[data-f=n]').value || 0) * +b.querySelector('[data-f=dir]').value;
      const mark = b.querySelector('[data-f=mark]'); const markRow = mark.closest('label');
      markRow.hidden = n <= 0; b.querySelector('[data-markd]').textContent = from ? fmtLong(from) : '';
      const el = b.querySelector('[data-prev]');
      if (!from || !n) { el.textContent = 'Pick a date and a number of days.'; return null; }
      const plan = shiftPlan(c, from, n); // the lost day itself is marked afterwards, so it doesn't count twice
      if (!plan.moved.length) { el.className = 'gs-note warn'; el.textContent = `No days on or after ${fmtLong(from)}.`; return null; }
      if (plan.blocked) { el.className = 'gs-note warn'; el.textContent = 'Moving that far earlier would put days before the starting date. Use a smaller number.'; return null; }
      const a = plan.moved[0], z = plan.moved[plan.moved.length - 1];
      el.className = 'gs-note'; el.innerHTML = `Moves <b>${plan.moved.length} day${plan.moved.length === 1 ? '' : 's'}</b>. ${esc(fmtLong(a.d.date))} becomes <b>${esc(fmtLong(a.to))}</b>${plan.moved.length > 1 ? `, and the last day, ${esc(fmtLong(z.d.date))}, becomes <b>${esc(fmtLong(z.to))}</b>` : ''}. You can undo it.`;
      return { plan, from, n, mark: n > 0 && mark.checked };
    };
    openDialog('Shift days (snow day)', html(), 'Shift days', b => {
      const p = preview(b); if (!p) return false;
      commit(x => {
        const map = new Map(p.plan.moved.map(m => [m.d.id, m.to]));
        x.days.forEach(d => {
          const to = map.get(d.id); if (!to) return;
          if (d.publishAt) { const delta = Math.round((parseISO(to) - parseISO(d.date)) / 86400000); const t2 = new Date(d.publishAt); t2.setDate(t2.getDate() + delta); d.publishAt = t2.toISOString(); }
          d.date = to;
        });
        if (p.mark) { x.offDays = (x.offDays || []).filter(o => o.date !== p.from).concat([{ date: p.from, note: 'Snow day' }]).sort((a, b) => a.date.localeCompare(b.date)); }
        sortDays(x);
      });
      toast(`Moved ${p.plan.moved.length} day${p.plan.moved.length === 1 ? '' : 's'}`, 'Undo', () => undo());
    }, {
      wide: true, onMount(b, close) {
        ['input', 'change'].forEach(ev => b.addEventListener(ev, () => preview(b))); preview(b);
        b.addEventListener('click', e => { if (e.target.closest('[data-opencal]')) { close(); calendarDialog(shiftDialog); } });
      }
    });
  }

  /* ---- day countdowns ---- */
  const cdText = (c, cd) => {
    const r = daysUntil(c, cd.date);
    if (r.cal < 0) return `${cd.title}: passed`;
    if (r.cal === 0) return `${cd.title} is today`;
    const s = `${r.school} school day${r.school === 1 ? '' : 's'}`, k = `${r.cal} day${r.cal === 1 ? '' : 's'}`;
    return `${cd.title}: ${cd.mode === 'calendar' ? k : cd.mode === 'both' ? `${s} · ${k}` : s}`;
  };
  // Just the 'time left' part of a countdown ('16 school days · 34 days'); short=true abbreviates.
  const cdLeft = (c, cd, short) => { const t = cdText(c, cd).replace(/^.*?: (?=\d|passed)/, '').replace(/^.* is today$/, 'today'); return short ? t.replace(' school days ·', ' school ·').replace(' school day ·', ' school ·') : t; };
  // Countdowns checked to show in the toolbar that haven't passed, soonest first.
  const shownCountdowns = c => (c.countdowns || []).filter(x => x.show && x.date >= todayISO()).sort((a, b) => a.date.localeCompare(b.date));
  // One chip in the toolbar (the soonest countdown); clicking it lists them all.
  function countdownHUD(c) {
    const list = shownCountdowns(c);
    if (!list.length) return `<button data-act="p-cd" class="hud-cd" title="Count down to a holiday, break or exam">🗓 Countdown</button><span class="hud-sep"></span>`;
    const x = list[0];
    return `<button data-act="p-cd" class="hud-cd" aria-haspopup="menu" title="${esc(cdText(c, x))}. Click to show it big (C key)"><span class="hud-cd-t">🗓 ${esc(x.title)}</span></button><span class="hud-sep"></span>`;
  }
  /* Countdown spotlight: the countdown fills the screen while presenting. Click anywhere (or press Esc) to hide it. */
  function spotWeeks(c, target) {
    // School weeks from tomorrow up to the day: one row per week, Monday to Friday.
    const off = offDates(c), offName = new Map();
    allEvents(c).forEach(e => { if (!e.noSchool) return; const d = parseISO(e.start), end = parseISO(e.end); let g = 0; while (d <= end && g++ < 120) { offName.set(isoOf(d), e.title); d.setDate(d.getDate() + 1); } });
    (c.offDays || []).forEach(o => offName.set(o.date, o.note || 'No school'));
    const start = parseISO(todayISO()); start.setDate(start.getDate() - ((start.getDay() + 6) % 7)); // Monday of this week
    const weeks = []; const d = new Date(start); const t = todayISO();
    for (let w = 0; w < 30; w++) {
      const row = [];
      for (let k = 0; k < 5; k++) { const iso = isoOf(d); row.push({ iso, past: iso <= t, today: iso === t, target: iso === target, off: off.has(iso), why: offName.get(iso) || '', after: iso > target }); d.setDate(d.getDate() + 1); }
      d.setDate(d.getDate() + 2); weeks.push(row); if (row.some(x => x.iso >= target)) break;
    }
    return weeks;
  }
  // For far-off days: school days left in each month, as bars.
  function monthBars(c, target) {
    const off = offDates(c); const months = []; const d = parseISO(todayISO()); d.setDate(d.getDate() + 1);
    for (let g = 0; g < 800 && isoOf(d) < target; g++) { const key = d.getFullYear() * 12 + d.getMonth(); let m = months[months.length - 1]; if (!m || m.key !== key) months.push(m = { key, mon: MON[d.getMonth()], n: 0 }); if (isSchoolDay(isoOf(d), off)) m.n++; d.setDate(d.getDate() + 1); }
    const max = Math.max(1, ...months.map(m => m.n)); const tm = parseISO(target);
    return `<div class="cs-months" aria-hidden="true">${months.map((m, k) => `<div class="cs-month" style="--h:${(m.n / max).toFixed(3)};--i:${k}"><b>${m.n}</b><span class="cs-bar"></span><small>${m.mon}</small></div>`).join('')}<div class="cs-month target"><b>★</b><span class="cs-bar"></span><small>${MON[tm.getMonth()]} ${tm.getDate()}</small></div></div>`;
  }
  // Shrink the card to fit the screen (above the toolbar), so nothing is ever cut off, however many weeks it shows.
  function fitSpot(el) {
    el = el || document.querySelector('.cd-spot'); if (!el) return;
    const card = el.querySelector('.cs-card'); card.style.setProperty('--fit', 1);
    // Size the week grid to the screen's height first, so the big number doesn't have to shrink for it.
    const wk = el.querySelector('.cs-weeks');
    if (wk) { const rows = wk.querySelectorAll('.cs-week').length + 1.6, vmin = Math.min(innerWidth, innerHeight); wk.style.setProperty('--cell', Math.round(Math.max(30, Math.min(76, vmin * 0.064, (innerHeight - 200) * 0.6 / rows * 1.15))) + 'px'); }
    const cs = getComputedStyle(el); const hint = el.querySelector('.cs-hint');
    const availH = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom), availW = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const k = Math.max(0.3, Math.min(1, availH / card.offsetHeight, availW / card.offsetWidth));
    card.style.setProperty('--fit', k.toFixed(3));
    card.style.setProperty('--top', Math.round(parseFloat(cs.paddingTop) + Math.max(0, (availH - card.offsetHeight * k) / 2)) + 'px');
    if (hint) hint.hidden = false;
  }
  window.addEventListener('resize', () => fitSpot());
  // Hides the full-screen countdown.
  function closeSpotlight() { const el = document.querySelector('.cd-spot'); if (!el) return; el.classList.add('out'); setTimeout(() => el.remove(), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220); }
  // Shows a countdown full screen: count-up number, a ring of time left, and a week calendar or monthly bars.
  function showSpotlight(id) {
    const c = course(); const list = shownCountdowns(c); const i = Math.max(0, list.findIndex(x => x.id === id)); const cd = list[i]; if (!cd) return;
    const r = daysUntil(c, cd.date); const big = cd.mode === 'calendar' ? r.cal : r.school;
    const unit = cd.mode === 'calendar' ? (r.cal === 1 ? 'day to go' : 'days to go') : (r.school === 1 ? 'school day to go' : 'school days to go');
    const sub = [cd.mode !== 'calendar' ? `${r.cal} calendar day${r.cal === 1 ? '' : 's'}` : `${r.school} school day${r.school === 1 ? '' : 's'}`, fmtLong(cd.date)].join(' · ');
    const weeks = spotWeeks(c, cd.date); const showGrid = weeks.length <= 10;
    const created = cd.createdAt || isoOf(new Date(parseISO(cd.date).getTime() - 60 * 86400000));
    const total = Math.max(1, (parseISO(cd.date) - parseISO(created)) / 86400000); const frac = Math.min(1, Math.max(0.02, r.cal / total)); // the ring is the time that's left, so it shrinks as the day gets closer
    const R = 120, C = 2 * Math.PI * R;
    let el = document.querySelector('.cd-spot'); if (el) el.remove();
    el = document.createElement('div'); el.className = `cd-spot themed ${lookClass(c.theme)}`; el.setAttribute('style', themeStyle(c.theme)); el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', cdText(c, cd));
    let n = 0;
    const cell = x => `<span class="cs-day ${x.past ? 'past' : ''} ${x.today ? 'today' : ''} ${x.off ? 'off' : ''} ${x.target ? 'target' : ''} ${x.after ? 'after' : ''}" ${x.off && x.why ? `title="${esc(x.why)}"` : ''} style="--i:${x.past || x.after ? 0 : ++n}"><small>${esc(MON[parseISO(x.iso).getMonth()])}</small>${parseISO(x.iso).getDate()}${x.target ? '<i>★</i>' : ''}</span>`;
    el.innerHTML = `<div class="cs-card" role="document">
        <div class="cs-title">🗓 ${esc(cd.title)}</div>
        <div class="cs-main">
          <div class="cs-ring"><svg viewBox="0 0 280 280" aria-hidden="true"><circle cx="140" cy="140" r="${R}" class="cs-track"/><circle cx="140" cy="140" r="${R}" class="cs-prog" style="--c:${C.toFixed(1)};--to:${(C * (1 - frac)).toFixed(1)}"/></svg>
            <div class="cs-num"><b data-count="${big}">${r.cal <= 0 ? '🎉' : big}</b><span>${r.cal < 0 ? 'passed' : r.cal === 0 ? 'It’s today!' : esc(unit)}</span></div></div>
          ${!showGrid && r.cal > 0 ? monthBars(c, cd.date) : ''}
          ${showGrid && r.cal > 0 ? `<div class="cs-weeks" aria-hidden="true"><div class="cs-dow">${['M', 'T', 'W', 'Th', 'F'].map(x => `<span>${x}</span>`).join('')}</div>${weeks.map(w => `<div class="cs-week">${w.map(cell).join('')}</div>`).join('')}<div class="cs-key"><span><i class="k-school"></i>School day</span><span><i class="k-off"></i>No school</span><span><i class="k-target"></i>${esc(cd.title)}</span></div></div>` : ''}
        </div>
        <div class="cs-sub">${esc(sub)}</div>
        ${list.length > 1 ? `<div class="cs-nav">${list.map((x, k) => `<button type="button" data-csgo="${esc(x.id)}" aria-current="${k === i}">${esc(x.title)}</button>`).join('')}</div>` : ''}
        <button type="button" class="cs-edit" data-csedit>Edit countdowns</button>
      </div><div class="cs-hint">Click anywhere to close</div>`;
    document.querySelector('.present').appendChild(el);
    // Count up to the number.
    const b = el.querySelector('[data-count]'); const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (b && r.cal > 0 && !reduce && big > 0) { const t0 = performance.now(), dur = Math.min(1400, 500 + big * 25); const step = t => { const k = Math.min(1, (t - t0) / dur); b.textContent = Math.round(big * (1 - Math.pow(1 - k, 3))); if (k < 1 && b.isConnected) requestAnimationFrame(step); }; b.textContent = '0'; requestAnimationFrame(step); }
    fitSpot(el); requestAnimationFrame(() => el.classList.add('in'));
    el.addEventListener('click', e => {
      const go = e.target.closest('[data-csgo]'); if (go) { e.stopPropagation(); showSpotlight(go.dataset.csgo); return; }
      if (e.target.closest('[data-csedit]')) { e.stopPropagation(); closeSpotlight(); countdownDialog(); return; }
      closeSpotlight();
    });
  }
  // A small list of countdowns above the toolbar (kept for menus).
  function countdownPop(anchor) {
    const c = course(); const list = shownCountdowns(c);
    openPop(anchor, `<div class="cd-pop">${list.map(x => `<div class="cd-pop-row"><span>${esc(x.title)}<small>${esc(fmtLong(x.date))}</small></span><b>${esc(cdLeft(c, x))}</b></div>`).join('')}</div><hr><button class="item" data-pop="edit">Edit countdowns…</button>`, a => { if (a === 'edit') countdownDialog(); });
    if (popEl) { popEl.classList.add('hud-pop'); const r = anchor.getBoundingClientRect(); popEl.style.top = Math.max(8, r.top - popEl.offsetHeight - 8) + 'px'; popEl.style.left = Math.max(8, Math.min(innerWidth - popEl.offsetWidth - 8, r.left + r.width / 2 - popEl.offsetWidth / 2)) + 'px'; }
  }
  // Add, edit and remove day countdowns; add them from the school calendar.
  function countdownDialog() {
    const c = course(); if (!c) return;
    gcalAutoSync(c).then(changed => { if (changed) toast('School calendar synced from Google Calendar'); });
    let list = clone(c.countdowns || []);
    const t = todayISO();
    // Upcoming events from all calendars; the same event in two calendars (MLK Day in the district's and in US holidays) is listed once.
    const upcoming = () => { const seen = new Map(); allEvents(c).filter(e => e.start > t).sort((a, b) => a.start.localeCompare(b.start)).forEach(e => { const k = e.start + '|' + e.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\b(day|jr|observed|no school|schools? closed)\b/g, '').trim().slice(0, 18); if (!seen.has(k)) seen.set(k, e); }); return [...seen.values()]; };
    const multi = calsOf(c).length > 1;
    const rowHTML = () => list.length ? list.map(x => `<div class="cd-row" data-cd="${esc(x.id)}">
        <label class="check cd-show" title="Show in the present-mode toolbar"><input type="checkbox" data-cdf="show" ${x.show ? 'checked' : ''}><span class="sr-only">Show in toolbar</span></label>
        <input type="text" data-cdf="title" value="${esc(x.title)}" aria-label="Name">
        <input type="date" data-cdf="date" value="${esc(x.date)}" aria-label="Date">
        <select data-cdf="mode" aria-label="Count"><option value="school" ${x.mode === 'school' ? 'selected' : ''}>School days</option><option value="calendar" ${x.mode === 'calendar' ? 'selected' : ''}>Calendar days</option><option value="both" ${x.mode === 'both' ? 'selected' : ''}>Both</option></select>
        <span class="cd-out" data-out>${esc(cdText(c, x).replace(/^[^:]*: /, ''))}</span>
        <button type="button" class="icon-btn" data-cddel="${esc(x.id)}" aria-label="Remove ${esc(x.title)}">✕</button></div>`).join('') : '<p class="look-help">No countdowns yet. Add one below.</p>';
    // The rest of the school year: through June 30 (of next year if it's already summer or fall).
    const yearEnd = (() => { const n = new Date(); return `${n.getMonth() >= 6 ? n.getFullYear() + 1 : n.getFullYear()}-06-30`; })();
    const pickHTML = (q = '') => {
      if (!calsOf(c).length) return `<p class="look-help">Add your <button type="button" class="linkish" data-opencal>school calendar</button> to pick holidays and events from it.</p>`;
      const evs = upcoming().filter(e => e.start <= yearEnd && (!q || e.title.toLowerCase().includes(q.toLowerCase())));
      if (!evs.length) return `<p class="look-help">${q ? 'No events match before the end of June.' : 'No upcoming events before the end of June.'}</p>`;
      let month = '';
      // Grouped by month so the whole year is easy to scan.
      return `<div class="cal-list cd-pick">${evs.map(e => {
        const d = parseISO(e.start), m = `${MON[d.getMonth()]} ${d.getFullYear()}`; const head = m !== month ? `<div class="cd-month">${esc(m)}</div>` : ''; month = m;
        const r = daysUntil(c, e.start);
        return `${head}<button type="button" class="cal-ev" data-pickev="${esc(e.calId + '|' + e.id)}"><span class="cal-d">${esc(fmtShort(e.start))}</span><span class="cal-t">${esc(e.title)}${multi ? ` <small class="cd-src">${esc(e.cal)}</small>` : ''}</span><span class="cd-mini">${r.school} school · ${r.cal} days</span></button>`;
      }).join('')}</div><p class="look-help" style="margin-top:6px">${evs.length} event${evs.length === 1 ? '' : 's'} through June 30${q ? ' matching your search' : ''}.</p>`;
    };
    const read = b => { b.querySelectorAll('[data-cd]').forEach(row => { const x = list.find(y => y.id === row.dataset.cd); if (!x) return; x.title = row.querySelector('[data-cdf=title]').value.trim() || 'Countdown'; x.date = row.querySelector('[data-cdf=date]').value || x.date; x.mode = row.querySelector('[data-cdf=mode]').value; x.show = row.querySelector('[data-cdf=show]').checked; }); };
    const paint = b => { b.querySelectorAll('[data-cd]').forEach(row => { const x = list.find(y => y.id === row.dataset.cd); if (x) row.querySelector('[data-out]').textContent = cdText(c, x).replace(/^[^:]*: /, ''); }); };
    openDialog('Day countdowns', `
      <p class="look-help" style="margin-top:0">Count down to a holiday, vacation or the AP exam. Checked countdowns show in the bottom toolbar when you present. School days count the days of school after today and before the day${calsOf(c).length ? `, skipping weekends and no-school days on your calendar${calsOf(c).length > 1 ? 's' : ''}` : ', skipping weekends (add your school calendar to skip holidays too)'}.</p>
      <div class="cd-head"><span>Toolbar</span><span>Name</span><span>Date</span><span>Count</span><span>Left</span></div>
      <div data-cdrows>${rowHTML()}</div>
      <div class="look-label" style="margin-top:16px">Add from your school calendar</div>
      ${calsOf(c).length ? `<input type="search" data-f="q" placeholder="Search${multi ? ' all your calendars' : ''}, such as Martin Luther King" aria-label="Search your calendars" class="cd-search">` : ''}
      <div data-picks>${pickHTML()}</div>
      <div class="look-label" style="margin-top:16px">Or add your own</div>
      <div class="cd-add"><input type="text" data-f="ntitle" placeholder="AP Cybersecurity exam" aria-label="Name"><input type="date" data-f="ndate" aria-label="Date"><button type="button" class="btn small" data-cdadd>${ICON.plus} Add</button></div>
      ${calsOf(c).length ? `<p class="look-help"><button type="button" class="linkish" data-opencal>Edit school calendars</button></p>` : ''}`, 'Save', b => {
      read(b);
      commit(x => { x.countdowns = list; }, { render: !state.present });
      if (state.present) renderPresent();
      toast('Countdowns saved');
    }, {
      wide: true, onMount(b, close) {
        const add = (title, date) => {
          read(b);
          if (!date) { toast('Pick a date first.'); return; }
          if (date <= todayISO()) { toast('Pick a date after today.'); return; }
          list.push({ id: uid('cd'), title: title || 'Countdown', date, mode: 'both', show: true, createdAt: todayISO() });
          b.querySelector('[data-cdrows]').innerHTML = rowHTML();
        };
        b.addEventListener('click', e => {
          // "Martin Luther King Jr. Day - Schools Closed" becomes "Martin Luther King Jr. Day"
          const pe = e.target.closest('[data-pickev]'); if (pe) { const ev = upcoming().find(x => x.calId + '|' + x.id === pe.dataset.pickev); if (ev) add(ev.title.replace(/\s*[-–—:,(]\s*(no school|schools? (are )?closed|no classes|district closed|schools? not in session)[^)]*\)?\s*$/i, '').trim() || ev.title, ev.start); }
          if (e.target.closest('[data-cdadd]')) { add(b.querySelector('[data-f=ntitle]').value.trim(), b.querySelector('[data-f=ndate]').value); b.querySelector('[data-f=ntitle]').value = ''; b.querySelector('[data-f=ndate]').value = ''; }
          const del = e.target.closest('[data-cddel]'); if (del) { read(b); list = list.filter(x => x.id !== del.dataset.cddel); b.querySelector('[data-cdrows]').innerHTML = rowHTML(); }
          if (e.target.closest('[data-opencal]')) { close(); calendarDialog(countdownDialog); }
        });
        b.addEventListener('input', e => { if (e.target.matches('[data-f=q]')) b.querySelector('[data-picks]').innerHTML = pickHTML(e.target.value); if (e.target.closest('[data-cd]')) { read(b); paint(b); } });
        b.addEventListener('change', e => { if (e.target.closest('[data-cd]')) { read(b); paint(b); } });
      }
    });
  }

  /* ---- name picker and group maker ----
     Rosters are kept only in this browser (never synced, never on the student page). */
  const ROSTER_KEY = 'classbook.rosters.v1';
  // Class rosters for the name picker, from this browser's storage only (never synced).
  const rosters = () => LS.get(ROSTER_KEY, {});
  // Saves rosters in this browser only.
  const saveRosters = r => LS.set(ROSTER_KEY, r);
  // The course's blocks ('D, F' → ['D', 'F']).
  const blocksOf = c => { const b = (c.blocks || '').split(/[,&/]|\band\b|\s+/i).map(x => x.trim()).filter(Boolean); return b.length ? b : ['Class']; };
  // The block in session right now, from the bell schedule (so the name picker opens on it).
  function blockNow(c) {
    const st = bellStatus(c.bells, c.bellOffset); const bl = blocksOf(c);
    if (st && st.name) { const hit = bl.find(b => new RegExp(`\\b${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(st.name)); if (hit) return hit; }
    return null;
  }
  // Fisher–Yates shuffle (returns a new array).
  const shuffle = a => { const x = a.slice(); for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; };
  // Name picker and group maker: rosters per block, absent today, no repeats, groups of 2–6.
  function namesDialog(startTab) {
    const c = course(); if (!c) return;
    const all = rosters(); const R = all[c.id] || (all[c.id] = { lists: {}, picked: {}, absent: {}, last: null, noRepeat: true });
    const bl = blocksOf(c); let block = (R.last && bl.includes(R.last)) ? R.last : (blockNow(c) || bl[0]);
    let tab = startTab || 'pick'; let groups = null; let editing = false;
    const today = todayISO();
    const names = () => (R.lists[block] || []);
    const absent = () => (R.absent[block] && R.absent[block].date === today ? R.absent[block].names : []);
    const present = () => names().filter(n => !absent().includes(n));
    const save = () => { R.last = block; all[c.id] = R; saveRosters(all); };
    const body = () => {
      const n = names();
      const tabs = `<div class="nm-top"><div class="seg nm-blocks" role="tablist" aria-label="Block">${bl.map(b => `<button type="button" data-nb="${esc(b)}" aria-pressed="${b === block}">${esc(/^[A-Z]$/i.test(b) ? b + ' Block' : b)}</button>`).join('')}</div>
        <div class="seg nm-tabs"><button type="button" data-nt="pick" aria-pressed="${tab === 'pick'}">Pick a name</button><button type="button" data-nt="groups" aria-pressed="${tab === 'groups'}">Make groups</button><button type="button" data-nt="edit" aria-pressed="${editing}">Edit names</button></div></div>`;
      if (editing || !n.length) return tabs + `
        <p class="look-help">One name per line, or paste a column from a spreadsheet. Names are kept only in this browser on this computer: they aren’t saved to ${store.kind === 'drive' ? 'Google Drive' : store.kind === 'cloud' ? 'the cloud' : 'any server'} and never appear on the student page.</p>
        <textarea class="nm-text" data-f="names" rows="12" placeholder="Ana Rivera&#10;Ben Okafor&#10;Chris Nguyen">${esc(n.join('\n'))}</textarea>
        <div class="drive-actions"><button type="button" class="btn primary" data-nsave>Save names for ${esc(block)}</button>${n.length ? '<button type="button" class="btn" data-ncancel>Cancel</button>' : ''}</div>`;
      const ab = absent();
      const roll = `<details class="nm-absent" ${ab.length ? 'open' : ''}><summary>Absent today${ab.length ? ` (${ab.length})` : ''}: tap names to skip them</summary><div class="nm-chips">${n.map(x => `<button type="button" class="nm-chip" data-abs="${esc(x)}" aria-pressed="${ab.includes(x)}">${esc(x)}</button>`).join('')}</div></details>`;
      if (tab === 'pick') {
        const pool = present(); const used = (R.picked[block] || []).filter(x => pool.includes(x));
        return tabs + `<div class="nm-stage" data-stage aria-live="polite"><span class="nm-big" data-big>${esc(R.shown && R.shown[block] || 'Ready')}</span></div>
          <div class="nm-ctrls"><button type="button" class="btn primary nm-go" data-npick>Pick a name <kbd>Space</kbd></button>
          <label class="check"><input type="checkbox" data-f="norep" ${R.noRepeat ? 'checked' : ''}><span>Everyone once before repeats${R.noRepeat ? ` · ${used.length} of ${pool.length} picked` : ''}</span></label>${used.length ? '<button type="button" class="btn small" data-nreset>Start over</button>' : ''}</div>` + roll;
      }
      const size = R.size || 3;
      return tabs + `<div class="nm-gctrls"><span>Groups of</span><div class="seg">${[2, 3, 4, 5, 6].map(k => `<button type="button" data-gs="${k}" aria-pressed="${size === k}">${k}</button>`).join('')}</div><button type="button" class="btn primary" data-ngo>${groups ? 'Shuffle again' : 'Make groups'}</button><span class="look-help" style="margin:0">${present().length} students here</span></div>
        <div class="nm-groups" data-groups>${groups ? groups.map((g, i) => `<div class="nm-group"><b>Group ${i + 1}</b>${g.map(x => `<span>${esc(x)}</span>`).join('')}</div>`).join('') : '<p class="look-help">Groups use the students who are here today. Extra students join groups instead of being left alone.</p>'}</div>` + roll;
    };
    const makeGroups = () => {
      const pool = shuffle(present()); const size = R.size || 3; if (!pool.length) return [];
      let k = Math.max(1, Math.round(pool.length / size)); if (pool.length / k > size + 0.5 && k < pool.length) k++;
      const g = Array.from({ length: k }, () => []); pool.forEach((x, i) => g[i % k].push(x)); return g;
    };
    const { box, close } = openDialog('Names and groups', `<div data-nbody>${body()}</div>`, null, null, { wide: true, noCancel: false });
    box.classList.add('nm-dialog');
    const repaint = () => { box.querySelector('[data-nbody]').innerHTML = body(); };
    let spinning = false;
    const pick = () => {
      if (spinning) return; const pool = present(); if (!pool.length) { toast('Add names first, or mark fewer students absent.'); return; }
      let left = pool; if (R.noRepeat) { const used = R.picked[block] || []; left = pool.filter(x => !used.includes(x)); if (!left.length) { R.picked[block] = []; left = pool; toast('Everyone has had a turn. Starting over.'); } }
      const choice = left[Math.floor(Math.random() * left.length)]; const big = box.querySelector('[data-big]'); spinning = true; big.classList.add('spin');
      let i = 0; const frames = Math.min(14, pool.length * 2 + 4);
      const tick = () => { if (i < frames) { big.textContent = pool[Math.floor(Math.random() * pool.length)]; i++; setTimeout(tick, 40 + i * 6); } else {
        big.textContent = choice; big.classList.remove('spin'); big.classList.add('landed'); setTimeout(() => big.classList.remove('landed'), 600); spinning = false;
        R.shown = R.shown || {}; R.shown[block] = choice; if (R.noRepeat) (R.picked[block] = R.picked[block] || []).push(choice); save();
        const lab = box.querySelector('[data-f=norep]'); if (lab) { const used = (R.picked[block] || []).filter(x => pool.includes(x)); lab.nextElementSibling.textContent = `Everyone once before repeats · ${used.length} of ${pool.length} picked`; }
      } };
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) i = frames; tick();
    };
    box.addEventListener('click', e => {
      const nb = e.target.closest('[data-nb]'); if (nb) { block = nb.dataset.nb; groups = null; editing = false; save(); repaint(); return; }
      const nt = e.target.closest('[data-nt]'); if (nt) { if (nt.dataset.nt === 'edit') editing = !editing; else { tab = nt.dataset.nt; editing = false; } repaint(); return; }
      if (e.target.closest('[data-nsave]')) { const list = [...new Set(box.querySelector('[data-f=names]').value.split(/\r?\n|\t|;/).map(x => x.trim()).filter(Boolean))]; R.lists[block] = list; R.picked[block] = []; editing = false; save(); repaint(); toast(`Saved ${list.length} name${list.length === 1 ? '' : 's'} for ${block}`); return; }
      if (e.target.closest('[data-ncancel]')) { editing = false; repaint(); return; }
      if (e.target.closest('[data-npick]')) { pick(); return; }
      if (e.target.closest('[data-nreset]')) { R.picked[block] = []; save(); repaint(); return; }
      const ab = e.target.closest('[data-abs]'); if (ab) { const cur = absent().slice(); const n = ab.dataset.abs; const i = cur.indexOf(n); if (i >= 0) cur.splice(i, 1); else cur.push(n); R.absent[block] = { date: today, names: cur }; save(); groups = null; repaint(); box.querySelector('.nm-absent').open = true; return; }
      const gs = e.target.closest('[data-gs]'); if (gs) { R.size = +gs.dataset.gs; save(); groups = makeGroups(); repaint(); return; }
      if (e.target.closest('[data-ngo]')) { groups = makeGroups(); repaint(); }
    });
    box.addEventListener('change', e => { if (e.target.matches('[data-f=norep]')) { R.noRepeat = e.target.checked; save(); repaint(); } });
    box.addEventListener('keydown', e => { if (e.key === ' ' && tab === 'pick' && !editing && !e.target.matches('textarea,input')) { e.preventDefault(); pick(); } });
    const go = box.querySelector('[data-npick]'); if (go) go.focus();
  }

  /* ---------------- bell chimes ----------------
     A chime when each block ends (and, if chosen, a soft ding a few minutes before). Settings are saved with the
     course; "mute on this computer" is saved in this browser only. Chimes play only on a teacher's Classbook, never
     on the student page, and only while it's open. */
  const CHIMES = [['westminster', 'Westminster'], ['westminster-short', 'Westminster (short)'], ['chime', 'Chime'], ['bells', 'Bells'], ['marimba', 'Marimba'], ['gong', 'Soft gong']];
  // A course's bell-chime settings with defaults (older minute-based heads-up settings are converted).
  const chimeOf = c => {
    const ch = Object.assign({ sound: 'none', warnSec: null, volume: 0.8, presentOnly: false }, (c && c.chime) || {});
    if (ch.warnSec == null) ch.warnSec = (+ch.warn || 0) * 60; // older settings were whole minutes
    return ch;
  };
  // Seconds → 'm:ss'.
  const fmtMS = sec => `${Math.floor(sec / 60)}:${pad(Math.round(sec % 60))}`;
  // '1:30' or '2' (minutes) → seconds; NaN if it isn't a time.
  const parseMS = txt => { const t = String(txt).trim(); if (!t) return NaN; const m = /^(\d{1,3})(?::(\d{1,2}))?$/.exec(t); if (!m) return NaN; return m[2] == null ? +m[1] * 60 : +m[1] * 60 + +m[2]; };
  // Describes the bell offset: '20 seconds later than the schedule'.
  const offsetText = o => !o ? 'Matches the schedule exactly' : `${Math.abs(o)} second${Math.abs(o) === 1 ? '' : 's'} ${o > 0 ? 'later' : 'earlier'} than the schedule`;
  const CHIME_LOCAL = Object.assign({ muted: false }, LS.get('classbook.chimes', {}));
  const chimeFired = new Set();
  // Runs every second: plays the heads-up ding and end-of-block chime at the right moment, once each per block per day.
  function checkChimes() {
    if (state.shareToken || !state.user && store.kind !== 'demo') return;
    const c = course(); if (!c || !(c.bells || []).length) return;
    const ch = chimeOf(c); if (ch.sound === 'none' || CHIME_LOCAL.muted || (ch.presentOnly && !state.present)) return;
    const now = new Date(Date.now() - (+c.bellOffset || 0) * 1000), dow = now.getDay(), secs = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds(), dayKey = todayISO();
    const toS = t => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? (+m[1]) * 3600 + (+m[2]) * 60 : NaN; };
    c.bells.forEach(b => {
      if (!(b.days || [1, 2, 3, 4, 5]).includes(dow)) return;
      const end = toS(b.end); if (isNaN(end)) return;
      const ring = (at, key, fn) => { const k = `${dayKey}|${b.id || b.name}|${key}`; if (secs >= at && secs - at < 60 && !chimeFired.has(k)) { chimeFired.add(k); fn(); } };
      ring(end, 'end', () => playSound(ch.sound, ch.volume));
      if (ch.warnSec > 0) ring(end - ch.warnSec, 'warn', () => playSound(ch.sound, ch.volume * 0.8, true));
    });
  }
  setInterval(checkChimes, 1000);
  // Browsers only allow sound after a click on the page, so the first click anywhere gets the speakers ready.
  document.addEventListener('pointerdown', () => { if (!state.shareToken && chimeOf(course()).sound !== 'none') audio(); }, { capture: true });
  document.addEventListener('click', e => { if (e.target.closest('.present .bell')) chimeDialog(); });
  // Bell chime settings: sound, volume, heads-up time, bell offset (with 'Sync to the bell now'), mute here.
  function chimeDialog() {
    const c = course(); if (!c) return;
    const ch = chimeOf(c); let pick = ch.sound;
    const hasBells = (c.bells || []).length > 0;
    openDialog('Bell chimes', `
      <p class="look-help" style="margin-top:0">${hasBells ? `A chime plays on this computer when each block in the ${esc(c.title)} bell schedule ends.` : 'Chimes follow the bell schedule, and this course doesn’t have one yet.'} <button type="button" class="btn small" data-chbells>${hasBells ? 'Edit bell schedule' : 'Set up the bell schedule'}</button></p>
      <div class="look-label" style="margin-top:16px">Chime at the end of each block</div>
      <div class="seg wide ch-sounds">${CHIMES.concat([['none', 'Off']]).map(([k, l]) => `<button type="button" data-chs="${k}" aria-pressed="${pick === k}">${l}</button>`).join('')}</div>
      <div class="range-row"><span>Volume</span><input type="range" min="5" max="100" value="${Math.round(ch.volume * 100)}" data-f="vol" aria-label="Chime volume"><button type="button" class="btn small" data-chtest>▶ Play</button></div>
      <div class="look-label" style="margin-top:16px">Heads-up before the end</div>
      <div class="range-row ch-row"><input type="range" min="0" max="600" step="5" value="${Math.min(600, ch.warnSec)}" data-f="warnr" aria-label="Heads-up time before the end"><input type="text" class="ch-time" inputmode="numeric" value="${ch.warnSec ? fmtMS(ch.warnSec) : ''}" placeholder="Off" data-f="warn" aria-label="Heads-up time, minutes and seconds"><button type="button" class="btn small" data-chwarntest>▶ Ding</button></div>
      <p class="look-help ch-note" data-warnnote>${ch.warnSec ? `A soft ding ${esc(fmtMS(ch.warnSec))} before each block ends.` : 'No heads-up ding.'} Type minutes:seconds, such as 1:30, or drag the slider.</p>
      <div class="look-label" style="margin-top:16px">Match the school bell</div>
      <div class="range-row ch-row"><input type="range" min="-120" max="120" step="1" value="${Math.max(-120, Math.min(120, +c.bellOffset || 0))}" data-f="offr" aria-label="Seconds the school bell is off"><input type="number" class="ch-time" min="-600" max="600" step="1" value="${+c.bellOffset || 0}" data-f="off" aria-label="Seconds the school bell is off"><span class="ch-unit">sec</span><button type="button" class="btn small" data-chsync title="Press this the moment the school bell rings">Sync to the bell now</button></div>
      <p class="look-help ch-note" data-offnote>${esc(offsetText(+c.bellOffset || 0))}. Use a positive number if the school bell rings late and a negative one if it rings early; the countdown moves with it. Or press <b>Sync to the bell now</b> the moment the bell rings.</p>
      <label class="check"><input type="checkbox" data-f="present" ${ch.presentOnly ? 'checked' : ''}><span>Only while presenting</span></label>
      <label class="check"><input type="checkbox" data-f="mute" ${CHIME_LOCAL.muted ? 'checked' : ''}><span>Mute chimes on this computer<br><span class="help" style="color:var(--ui-muted)">For a second computer in the same room. The other settings are saved with the course.</span></span></label>
      <p class="look-help">Keep Classbook open for chimes to play. If its tab is in the background for a long time, the browser may delay a chime by up to a minute.</p>`, 'Save', box => {
      const warnTxt = box.querySelector('[data-f=warn]').value; const warnSec = warnTxt.trim() ? parseMS(warnTxt) : 0;
      if (isNaN(warnSec) || warnSec > 3600) { toast('Type the heads-up time as minutes:seconds, such as 1:30.'); return false; }
      const off = Math.round(+box.querySelector('[data-f=off]').value || 0);
      if (Math.abs(off) > 600) { toast('The bell offset can be up to 10 minutes (600 seconds) either way.'); return false; }
      const next = { sound: pick, volume: box.querySelector('[data-f=vol]').value / 100, warnSec, presentOnly: box.querySelector('[data-f=present]').checked };
      commit(x => { x.chime = next; x.bellOffset = off; }, { render: !state.present });
      CHIME_LOCAL.muted = box.querySelector('[data-f=mute]').checked; LS.set('classbook.chimes', CHIME_LOCAL);
      if (pick !== 'none') audio();
      toast(pick === 'none' ? 'Bell chimes off' : `Bell chimes on: ${CHIMES.find(x => x[0] === pick)[1]}`);
    }, {
      wide: true, onMount(box, close) {
        box.addEventListener('click', e => {
          const b = e.target.closest('[data-chs]');
          if (b) { pick = b.dataset.chs; box.querySelectorAll('[data-chs]').forEach(x => x.setAttribute('aria-pressed', x.dataset.chs === pick)); if (pick !== 'none') playSound(pick, box.querySelector('[data-f=vol]').value / 100); }
          if (e.target.closest('[data-chtest]')) playSound(pick === 'none' ? 'westminster-short' : pick, box.querySelector('[data-f=vol]').value / 100);
          if (e.target.closest('[data-chbells]')) { close(); bellDialog(); }
          if (e.target.closest('[data-chwarntest]')) playSound(pick === 'none' ? 'chime' : pick, box.querySelector('[data-f=vol]').value / 100 * 0.8, true);
          if (e.target.closest('[data-chsync]')) {
            // The school bell just rang: find the block start or end nearest to now and measure how far off it is.
            const toS = t => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? (+m[1]) * 3600 + (+m[2]) * 60 : NaN; };
            const n = new Date(); const secs = n.getHours() * 3600 + n.getMinutes() * 60 + n.getSeconds() + n.getMilliseconds() / 1000;
            let best = null;
            (c.bells || []).filter(b => (b.days || [1, 2, 3, 4, 5]).includes(n.getDay())).forEach(b => [['ends', b.end], ['starts', b.start]].forEach(([k, t]) => { const at = toS(t); if (!isNaN(at) && (!best || Math.abs(secs - at) < Math.abs(secs - best.at))) best = { at, k, name: b.name }; }));
            if (!best || Math.abs(secs - best.at) > 600) { toast('No block starts or ends within 10 minutes of now. Press this the moment a school bell rings.'); return; }
            const off = Math.round(secs - best.at); setOff(off);
            box.querySelector('[data-offnote]').innerHTML = `Synced to the bell when ${esc(best.name || 'a block')} ${best.k}: ${esc(offsetText(off))}. Click <b>Save</b> to keep it.`;
          }
        });
        const warnR = box.querySelector('[data-f=warnr]'), warnT = box.querySelector('[data-f=warn]'), warnNote = box.querySelector('[data-warnnote]');
        const showWarn = sec => { warnNote.textContent = (sec ? `A soft ding ${fmtMS(sec)} before each block ends.` : 'No heads-up ding.') + ' Type minutes:seconds, such as 1:30, or drag the slider.'; };
        warnR.addEventListener('input', () => { const v = +warnR.value; warnT.value = v ? fmtMS(v) : ''; showWarn(v); });
        warnT.addEventListener('input', () => { const v = warnT.value.trim() ? parseMS(warnT.value) : 0; if (!isNaN(v)) { warnR.value = Math.min(600, v); showWarn(v); } else warnNote.textContent = 'Type minutes:seconds, such as 1:30 or 0:45.'; });
        const offR = box.querySelector('[data-f=offr]'), offT = box.querySelector('[data-f=off]'), offNote = box.querySelector('[data-offnote]');
        const offHelp = ' Use a positive number if the school bell rings late and a negative one if it rings early; the countdown moves with it. Or press <b>Sync to the bell now</b> the moment the bell rings.';
        const setOff = v => { offR.value = Math.max(-120, Math.min(120, v)); offT.value = v; offNote.innerHTML = esc(offsetText(v)) + '.' + offHelp; };
        offR.addEventListener('input', () => setOff(+offR.value));
        offT.addEventListener('input', () => { const v = Math.round(+offT.value || 0); offR.value = Math.max(-120, Math.min(120, v)); offNote.innerHTML = esc(offsetText(v)) + '.' + offHelp; });
      }
    });
  }
  // Edit the bell schedule: blocks, start and end times, and which weekdays.
  function bellDialog() {
    const c = course();
    let rows = clone(c.bells && c.bells.length ? c.bells : (c.blocks || '').split(/[,&\s]+/).filter(Boolean).map(b => ({ id: uid('b'), name: `${b} Block`, start: '', end: '', days: [1, 2, 3, 4, 5] })));
    if (!rows.length) rows = [{ id: uid('b'), name: 'Class', start: '', end: '', days: [1, 2, 3, 4, 5] }];
    const rowHTML = () => rows.map(r => `<div class="bell-row" data-b="${r.id}">
        <input type="text" data-bf="name" value="${esc(r.name)}" aria-label="Block name" placeholder="D Block">
        <input type="time" data-bf="start" value="${esc(r.start)}" aria-label="Start time"><span>to</span><input type="time" data-bf="end" value="${esc(r.end)}" aria-label="End time">
        <span class="bell-days">${WEEK.map(([n, l]) => `<label title="${['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'][n]}"><input type="checkbox" data-bd="${n}" ${(r.days || []).includes(n) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</span>
        <button class="icon-btn" data-delb="${r.id}" aria-label="Remove ${esc(r.name)}">✕</button></div>`).join('');
    const read = box => { rows = [...box.querySelectorAll('[data-b]')].map(el => ({ id: el.dataset.b, name: el.querySelector('[data-bf=name]').value.trim(), start: el.querySelector('[data-bf=start]').value, end: el.querySelector('[data-bf=end]').value, days: [...el.querySelectorAll('[data-bd]')].filter(x => x.checked).map(x => +x.dataset.bd) })); };
    openDialog('Bell schedule for ' + c.title, `<p class="look-help" style="margin-top:0">Present mode shows how much time is left in the block next to the clock, and “starts in” for the 15 minutes before. It turns yellow at 5 minutes and red at 1.</p>
      <div data-rows>${rowHTML()}</div><button class="btn small" data-addb>${ICON.plus} Add a block</button>
      <label class="check" style="margin-top:16px"><input type="checkbox" data-f="student" ${c.bellOnStudent !== false ? 'checked' : ''}><span>Also show the countdown on the student page</span></label>
      <p class="look-help">Want a chime when each block ends, such as Westminster? Course menu → <b>Bell chimes</b>, or click the countdown while presenting.</p>`, 'Save schedule', box => {
      read(box);
      const bad = rows.find(r => r.start && r.end && r.end <= r.start);
      if (bad) { toast(`${bad.name || 'A block'} ends before it starts. Check its times.`); return false; }
      commit(c => { c.bells = rows.filter(r => r.start && r.end); c.bellOnStudent = box.querySelector('[data-f=student]').checked; });
      toast('Bell schedule saved');
    }, {
      wide: true, onMount(box) {
        box.addEventListener('click', e => {
          if (e.target.closest('[data-addb]')) { read(box); rows.push({ id: uid('b'), name: '', start: '', end: '', days: [1, 2, 3, 4, 5] }); box.querySelector('[data-rows]').innerHTML = rowHTML(); }
          const d = e.target.closest('[data-delb]'); if (d) { read(box); rows = rows.filter(r => r.id !== d.dataset.delb); box.querySelector('[data-rows]').innerHTML = rowHTML(); }
        });
      }
    });
  }

  /* ---------------- copy a day or a unit to another course ---------------- */
  function schoolDaysBetween(a, b) { let n = 0, cur = a; while (cur < b) { cur = nextSchoolDay(cur); n++; } return n; }
  // <option>s for choosing a destination course.
  function courseOptions(selId) { return state.courses.map(c => `<option value="${c.id}" ${c.id === selId ? 'selected' : ''}>${esc(c.title)}${c.id === state.courseId ? ' (this course)' : ''}</option>`).join(''); }
  // Makes sure a course has at least one unit, and returns its first unit's id.
  function ensureUnit(c) { if (!c.units.length) c.units.push({ id: uid('u'), code: 'U1', title: 'Unit 1' }); return c.units; }
  // A copy of a day for another course: new ids, chosen unit and date, standards kept or dropped.
  function copiedDay(src, unitId, date, keepStd) {
    const d = clone(src); d.id = uid('d'); d.unitId = unitId; d.date = date; d.status = 'draft'; d.now = null; d.publishAt = null;
    d.sections.forEach(x => { x.id = uid('s'); if (!keepStd) delete x.standards; if (x.type === 'slide' && x.slide) x.slide.els.forEach(e => { e.id = uid('e'); }); });
    return d;
  }
  // Opens the copied day in the destination course.
  function openCopied(target, dayId) { state.courseId = target.id; state.dayId = dayId; const d = target.days.find(x => x.id === dayId); if (d) state.unitOpen[d.unitId] = true; render(); }
  // Copies the current day to another course (or the same one).
  function copyDayDialog() {
    const src = day(); const other = state.courses.find(c => c.id !== state.courseId) || course();
    const unitOpts = c => ensureUnit(c).map(u => `<option value="${u.id}">${esc(u.code)} ${esc(u.title)}</option>`).join('');
    openDialog(`Copy ${fmtLong(src.date)} to another course`, `
      <label class="field"><span>Course</span><select data-f="course">${courseOptions(other.id)}</select></label>
      <label class="field"><span>Unit</span><select data-f="unit">${unitOpts(other)}</select></label>
      <label class="field"><span>Date</span><input type="date" data-f="date" value="${src.date}"></label>
      <p class="look-help">The copy starts as a draft, so students won’t see it until you publish it. Standards tags stay behind because each course has its own list.</p>`, 'Copy day', box => {
      const target = state.courses.find(c => c.id === box.querySelector('[data-f=course]').value);
      const date = box.querySelector('[data-f=date]').value || src.date;
      const nd = copiedDay(src, box.querySelector('[data-f=unit]').value, date, target.id === state.courseId);
      snapshot(target); target.days.push(nd); sortDays(target); scheduleSave(target.id);
      if (target.id === state.courseId) { state.dayId = nd.id; render(); toast(`Copied to ${fmtLong(date)} as a draft`); }
      else toast(`Copied to ${target.title} as a draft`, 'Open it', () => openCopied(target, nd.id));
    }, {
      onMount(box) { box.querySelector('[data-f=course]').addEventListener('change', e => { const c = state.courses.find(x => x.id === e.target.value); box.querySelector('[data-f=unit]').innerHTML = unitOpts(c); }); }
    });
  }
  // The ⋯ menu on a unit in the sidebar.
  function unitMenu(anchor, unitId) {
    openPop(anchor, `<button class="item" data-pop="copy">Copy this unit to another course…</button>
      <button class="item" data-pop="rename">Rename or add units…</button>`, act => {
      if (act === 'copy') copyUnitDialog(unitId);
      if (act === 'rename') settingsDialog();
      return false;
    });
  }
  // Copies a whole unit to another course, re-dating its days from a start date.
  function copyUnitDialog(unitId) {
    const from = course(); const unit = from.units.find(u => u.id === unitId);
    const days = from.days.filter(d => d.unitId === unitId).sort((a, b) => a.date.localeCompare(b.date));
    if (!days.length) { toast('This unit has no days to copy yet.'); return; }
    const other = state.courses.find(c => c.id !== state.courseId) || from;
    const unitOpts = c => `<option value="__new">A new unit: ${esc(unit.code)} ${esc(unit.title)}</option>` + c.units.map(u => `<option value="${u.id}">Add to ${esc(u.code)} ${esc(u.title)}</option>`).join('');
    openDialog(`Copy ${unit.code} ${unit.title}`, `<p style="margin-top:0">${days.length} day${days.length === 1 ? '' : 's'}, ${esc(fmtLong(days[0].date))} to ${esc(fmtLong(days[days.length - 1].date))}.</p>
      <label class="field"><span>Course</span><select data-f="course">${courseOptions(other.id)}</select></label>
      <label class="field"><span>Put the days in</span><select data-f="unit">${unitOpts(other)}</select></label>
      <label class="field"><span>First day of the copy</span><input type="date" data-f="start" value="${days[0].date}"><span class="help">The other days keep the same number of school days between them. Weekends are skipped.</span></label>
      <p class="look-help">Every copied day starts as a draft.</p>`, 'Copy unit', box => {
      const target = state.courses.find(c => c.id === box.querySelector('[data-f=course]').value);
      const start = toWeekday(box.querySelector('[data-f=start]').value || days[0].date);
      snapshot(target);
      let uidT = box.querySelector('[data-f=unit]').value;
      if (uidT === '__new') { const nu = { id: uid('u'), code: unit.code, title: unit.title }; if (target.units.some(u => u.code === nu.code)) nu.code = 'U' + target.units.length; target.units.push(nu); uidT = nu.id; }
      const made = days.map(d => copiedDay(d, uidT, schoolDaysBetween(days[0].date, d.date) ? nextSchoolDay(start, schoolDaysBetween(days[0].date, d.date)) : start, target.id === state.courseId));
      target.days.push(...made); sortDays(target); scheduleSave(target.id);
      if (target.id === state.courseId) { render(); toast(`Copied ${made.length} days as drafts`); }
      else toast(`Copied ${made.length} days to ${target.title} as drafts`, 'Open it', () => openCopied(target, made[0].id));
    }, {
      onMount(box) { box.querySelector('[data-f=course]').addEventListener('change', e => { const c = state.courses.find(x => x.id === e.target.value); box.querySelector('[data-f=unit]').innerHTML = unitOpts(c); }); }
    });
  }

  /* ---------------- standards ---------------- */
  function parseStandards(text) {
    return text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
      const m = /^([A-Za-z0-9][\w.\-/]*[\w])\s*(?:\t|\s[—–-]\s|:\s|\s{2,}|\.\s|\)\s)\s*(.+)$/.exec(l) || /^([A-Za-z]*\d[\w.\-/]*)\s+(.+)$/.exec(l);
      return m ? { code: m[1], text: m[2].trim() } : { code: l.slice(0, 24), text: l.length > 24 ? l : '' };
    });
  }
  // How many sections are tagged with each standard (the coverage view).
  function coverage(c) {
    return (c.standards || []).map(st => {
      const hits = []; c.days.forEach(d => d.sections.forEach(s => { if ((s.standards || []).includes(st.id)) hits.push({ d, s }); }));
      const days = [...new Map(hits.map(h => [h.d.id, h.d])).values()].sort((a, b) => a.date.localeCompare(b.date));
      const units = [...new Set(days.map(d => (c.units.find(u => u.id === d.unitId) || {}).code).filter(Boolean))];
      return { st, days, units, sections: hits.length };
    });
  }
  /* ---- standards coverage dashboard ----
     Six views of the same numbers, cycled with tabs or the ‹ › buttons: overview, by standard, heatmap (standards ×
     units), over time, gaps, and the table. Filters: one unit or all, and "taught so far" (up to today) or the whole plan. */
  const COV_VIEWS = [['overview', 'Overview'], ['bars', 'By standard'], ['heat', 'Heatmap'], ['time', 'Over time'], ['gaps', 'Gaps'], ['table', 'Table']];
  // The group a standard belongs to: its library group (such as "Unit 3: Securing Networks"), else its code's first part.
  function stdGroup(st) {
    const it = libFlat().find(x => x.key === st.id || (st.lib && x.lib === st.lib && x.code === st.code));
    if (it) return it.group;
    const m = /^([A-Za-z]*[-.]?\d+|[A-Za-z]+)/.exec(st.code || ''); return m ? m[1].replace(/[-.]$/, '') : 'Other';
  }
  // Coverage numbers for the dashboard, after the unit and date filters.
  function covData(c, f) {
    const t = todayISO();
    const days = c.days.filter(d => (!f.unit || d.unitId === f.unit) && (f.scope !== 'taught' || d.date <= t));
    const rows = (c.standards || []).map(st => {
      const hits = []; days.forEach(d => d.sections.forEach(s => { if ((s.standards || []).includes(st.id)) hits.push({ d, s }); }));
      const ds = [...new Map(hits.map(h => [h.d.id, h.d])).values()].sort((a, b) => a.date.localeCompare(b.date));
      const byUnit = {}; hits.forEach(h => { byUnit[h.d.unitId] = (byUnit[h.d.unitId] || 0) + 1; });
      return { st, group: stdGroup(st), days: ds, sections: hits.length, byUnit, first: ds[0] && ds[0].date, last: ds.length ? ds[ds.length - 1].date : null };
    });
    const units = c.units.filter(u => !f.unit || u.id === f.unit).filter(u => c.days.some(d => d.unitId === u.id));
    return { rows, days, units, covered: rows.filter(r => r.sections).length, sections: rows.reduce((a, r) => a + r.sections, 0), taggedDays: new Set(rows.flatMap(r => r.days.map(d => d.id))).size };
  }
  const pct = (a, b) => b ? Math.round(a * 100 / b) : 0;
  // Sequential blue for counts (0 = empty).
  const heat = (v, max) => !v ? 'var(--cov-0)' : `color-mix(in srgb, #2f5bea ${Math.round(18 + 72 * Math.min(1, v / Math.max(1, max)))}%, #ffffff)`;
  function covRing(p, size = 120, label = '') {
    const r = size / 2 - 9, C = 2 * Math.PI * r;
    return `<svg class="cov-ring" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${p}% ${esc(label)}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="cov-ring-bg"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="cov-ring-fg" stroke-dasharray="${(C * p / 100).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/><text x="50%" y="50%" dy=".35em" text-anchor="middle">${p}%</text></svg>`;
  }
  function covView(c, D, view) {
    const { rows } = D; const max = Math.max(1, ...rows.map(r => r.sections));
    const dayBtn = d => `<button class="std-day" data-goday="${d.id}">${fmtShort(d.date)}</button>`;
    if (view === 'overview') {
      const groups = [...new Map(rows.map(r => [r.group, null])).keys()].map(g => { const rs = rows.filter(r => r.group === g); return { g, n: rs.length, done: rs.filter(r => r.sections).length }; });
      const top = rows.filter(r => r.sections).sort((a, b) => b.sections - a.sections).slice(0, 5);
      return `<div class="cov-over">
          <div class="cov-big">${covRing(pct(D.covered, rows.length), 150, 'of standards covered')}<div><b>${D.covered} of ${rows.length}</b><span>standards covered</span></div></div>
          <div class="cov-groups">${groups.map(g => `<div class="cov-g"><span class="cov-g-n" title="${esc(g.g)}">${esc(g.g)}</span><span class="cov-bar"><i style="width:${pct(g.done, g.n)}%"></i></span><span class="cov-g-v">${g.done}/${g.n}</span></div>`).join('')}</div>
        </div>
        ${top.length ? `<div class="look-label" style="margin-top:14px">Most taught</div><div class="cov-top">${top.map(r => `<div><b>${esc(r.st.code)}</b> <span>${esc(r.st.text)}</span><em>${r.sections} section${r.sections === 1 ? '' : 's'}, ${r.days.length} day${r.days.length === 1 ? '' : 's'}</em></div>`).join('')}</div>` : ''}`;
    }
    if (view === 'bars') {
      const order = state.covSort === 'code' ? rows.slice() : rows.slice().sort((a, b) => b.sections - a.sections || a.st.code.localeCompare(b.st.code, undefined, { numeric: true }));
      return `<div class="cov-tools"><span>Sort by</span><div class="seg">${[['count', 'Most tagged'], ['code', 'Code']].map(([k, l]) => `<button type="button" data-covsort="${k}" aria-pressed="${(state.covSort || 'count') === k}">${l}</button>`).join('')}</div></div>
        <div class="cov-scroll"><div class="cov-bars">${order.map(r => `<div class="cov-brow ${r.sections ? '' : 'none'}" title="${esc(r.st.code + ' ' + r.st.text)}"><span class="cov-bcode">${esc(r.st.code)}</span><span class="cov-btrack"><i style="width:${r.sections ? Math.max(2, r.sections * 100 / max) : 0}%"></i></span><span class="cov-bval">${r.sections || 'Not yet'}</span></div>`).join('')}</div></div>
        <p class="look-help">Bars count tagged sections. Hover a row for the standard’s description.</p>`;
    }
    if (view === 'heat') {
      const us = D.units; if (!us.length) return '<p class="note">No days in this selection.</p>';
      const hmax = Math.max(1, ...rows.flatMap(r => us.map(u => r.byUnit[u.id] || 0)));
      return `<div class="cov-scroll"><table class="cov-heat"><thead><tr><th>Standard</th>${us.map(u => `<th title="${esc(u.title)}">${esc(u.code)}</th>`).join('')}<th>All</th></tr></thead><tbody>
        ${rows.map(r => `<tr><th title="${esc(r.st.text)}">${esc(r.st.code)}</th>${us.map(u => { const v = r.byUnit[u.id] || 0; return `<td style="background:${heat(v, hmax)};color:${v / hmax > .55 ? '#fff' : 'var(--ui-ink)'}" title="${esc(r.st.code)} in ${esc(u.code)}: ${v} section${v === 1 ? '' : 's'}">${v || ''}</td>`; }).join('')}<td class="cov-all">${r.sections || '–'}</td></tr>`).join('')}
        </tbody></table></div>
        <div class="cov-legend"><span>Fewer</span>${[0, 1, 2, 3, 4].map(k => `<i style="background:${heat(k ? Math.ceil(hmax * k / 4) : 0, hmax)}"></i>`).join('')}<span>More tagged sections</span></div>`;
    }
    if (view === 'time') {
      const ds = D.days.slice().sort((a, b) => a.date.localeCompare(b.date)); if (!ds.length || !rows.length) return '<p class="note">No days in this selection.</p>';
      // Cumulative share of standards covered by the end of each week, plus tagged sections per week.
      const wk = iso => { const d = parseISO(iso); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return isoOf(d); };
      const weeks = [...new Set(ds.map(d => wk(d.date)))];
      const firstWeek = {}; rows.forEach(r => { if (r.first) firstWeek[r.st.id] = wk(r.first); });
      let seen = 0; const pts = weeks.map(w => { seen += Object.values(firstWeek).filter(x => x === w).length; const n = ds.filter(d => wk(d.date) === w).reduce((a, d) => a + d.sections.reduce((b, s) => b + (s.standards || []).filter(id => rows.some(r => r.st.id === id)).length, 0), 0); return { w, cum: seen / rows.length, n }; });
      const W = 760, H = 240, L = 40, B = 34, T = 12, iw = W - L - 34, ih = H - B - T, bx = i => L + (weeks.length === 1 ? iw / 2 : i * iw / (weeks.length - 1)), nmax = Math.max(1, ...pts.map(p => p.n));
      const bw = Math.max(3, Math.min(18, iw / weeks.length - 3));
      const unitBands = D.units.map((u, ui) => { const uw = ds.filter(d => d.unitId === u.id).map(d => weeks.indexOf(wk(d.date))); if (!uw.length) return ''; const a = Math.min(...uw), z = Math.max(...uw); return `<g><rect x="${bx(a) - bw}" y="${T}" width="${bx(z) - bx(a) + 2 * bw}" height="${ih}" class="cov-band ${ui % 2 ? 'b' : 'a'}"/><text x="${(bx(a) + bx(z)) / 2}" y="${T + 12}" text-anchor="middle" class="cov-band-t">${esc(u.code)}</text></g>`; }).join('');
      const line = pts.map((p, i) => `${i ? 'L' : 'M'}${bx(i).toFixed(1)},${(T + ih - p.cum * ih).toFixed(1)}`).join(' ');
      const ticks = weeks.map((w, i) => (i % Math.ceil(weeks.length / 8) === 0) ? `<text x="${bx(i)}" y="${H - 14}" text-anchor="middle" class="cov-axis">${esc(fmtShort(w))}</text>` : '').join('');
      return `<svg class="cov-time" viewBox="0 0 ${W} ${H}" role="img" aria-label="Share of standards covered over time">
          ${unitBands}
          ${[0, .5, 1].map(v => `<line x1="${L}" x2="${W - 34}" y1="${T + ih - v * ih}" y2="${T + ih - v * ih}" class="cov-grid"/><text x="${L - 6}" y="${T + ih - v * ih + 4}" text-anchor="end" class="cov-axis">${v * 100}%</text>`).join('')}
          ${pts.map((p, i) => p.n ? `<rect x="${bx(i) - bw / 2}" y="${T + ih - p.n / nmax * ih * .45}" width="${bw}" height="${p.n / nmax * ih * .45}" class="cov-wbar"><title>Week of ${esc(fmtShort(p.w))}: ${p.n} tag${p.n === 1 ? '' : 's'}</title></rect>` : '').join('')}
          <path d="${line}" class="cov-line"/>
          ${pts.map((p, i) => `<circle cx="${bx(i)}" cy="${T + ih - p.cum * ih}" r="3.2" class="cov-dot"><title>By the week of ${esc(fmtShort(p.w))}: ${Math.round(p.cum * 100)}% of standards covered</title></circle>`).join('')}
          ${ticks}
        </svg>
        <div class="cov-legend"><span><i class="k-line"></i>Standards covered so far</span><span><i class="k-bar"></i>Tags per week</span><span><i class="k-band"></i>Units</span></div>`;
    }
    if (view === 'gaps') {
      const t = todayISO(), old = isoOf(new Date(Date.now() - 42 * 86400000));
      const none = rows.filter(r => !r.sections), stale = rows.filter(r => r.last && r.last < old && r.last <= t), soon = rows.filter(r => r.first && r.first > t);
      const grp = list => { const m = new Map(); list.forEach(r => { if (!m.has(r.group)) m.set(r.group, []); m.get(r.group).push(r); }); return [...m.entries()].map(([g, rs]) => `<div class="cov-gap-g"><b>${esc(g)}</b>${rs.map(r => `<div class="cov-gap"><span class="cov-bcode">${esc(r.st.code)}</span><span>${esc(r.st.text)}</span>${r.last ? `<em>last ${dayBtn(r.days[r.days.length - 1])}</em>` : r.first ? `<em>planned ${dayBtn(r.days[0])}</em>` : ''}</div>`).join('')}</div>`).join(''); };
      return `<div class="cov-scroll">
        <div class="look-label">Not tagged yet <span class="cov-count">${none.length}</span></div>${none.length ? grp(none) : '<p class="look-help">Every standard is tagged at least once.</p>'}
        <div class="look-label" style="margin-top:12px">Not since six weeks ago <span class="cov-count">${stale.length}</span></div>${stale.length ? grp(stale) : '<p class="look-help">Nothing has gone more than six weeks without a tag.</p>'}
        ${D.scope !== 'taught' && soon.length ? `<div class="look-label" style="margin-top:12px">Only planned, not taught yet <span class="cov-count">${soon.length}</span></div>${grp(soon)}` : ''}
      </div>`;
    }
    return `<div class="std-cov"><table><thead><tr><th>Standard</th><th>Days</th><th>Units</th><th>When</th></tr></thead><tbody>
      ${rows.map(x => `<tr class="${x.days.length ? '' : 'not-yet'}"><td><b>${esc(x.st.code)}</b><br><span>${esc(x.st.text)}</span></td><td>${x.days.length || 'Not yet'}</td><td>${esc([...new Set(x.days.map(d => (c.units.find(u => u.id === d.unitId) || {}).code).filter(Boolean))].join(', '))}</td>
        <td>${x.days.slice(0, 14).map(dayBtn).join('')}${x.days.length > 14 ? ` +${x.days.length - 14}` : ''}</td></tr>`).join('')}</tbody></table></div>
      <p><button class="btn small" data-csv>Copy as spreadsheet text</button>${store.kind !== 'demo' ? ' <button class="btn small" data-csvdl>Download .csv</button>' : ''}</p>`;
  }
  // Preview only: adds the AP Cybersecurity learning objectives to the course and tags sections from the lesson codes in their text (3.4.2 → topic 3.4).
  function sampleTags(c) {
    const lib = STD_LIBS.find(l => l.id === 'ap-cyber'); if (!lib) return 0; let n = 0;
    // The whole course's learning objectives go on the list, so the units not taught yet show up as gaps.
    lib.groups.flatMap(g => g.items).filter(it => /^\d+\.\d+\.[A-Z]$/.test(it.code)).forEach(it => addLibStd(c, 'ap-cyber:' + it.code));
    c.days.forEach(d => d.sections.forEach(s => {
      const codes = [...new Set((plain(s.html) + ' ' + s.label).match(/\b[1-5]\.\d{1,2}(?=[.\s:]|$)/g) || [])];
      codes.forEach(tp => { const los = lib.groups.flatMap(g => g.items).filter(it => it.code.startsWith(tp + '.') && /[A-Z]$/.test(it.code)).slice(0, 2); los.forEach(it => { const id = addLibStd(c, 'ap-cyber:' + it.code); s.standards = s.standards || []; if (id && !s.standards.includes(id)) { s.standards.push(id); n++; } }); });
    }));
    return n;
  }
  // Standards: the course's list, coverage, and adding from the built-in libraries.
  function standardsDialog(tab) {
    const c = course(); c.standards = c.standards || [];
    const listHTML = () => `
      <div class="field" style="margin-top:0"><label for="std-place">Show standards to students</label><select id="std-place" data-f="place">${[['off', 'Don\u2019t show'], ['bottom', 'Along the bottom of the agenda'], ['sections', 'Under each section']].map(([v, l]) => `<option value="${v}" ${(c.showStandards ? (c.stdPlace || 'bottom') : 'off') === v ? 'selected' : ''}>${l}</option>`).join('')}</select><p class="look-help">Along the bottom lists each standard tagged that day once, with its description, in student view and when you present.</p></div>
      ${c.standards.length ? `<div class="std-list">${c.standards.map(st => `<div class="std-row" data-st="${st.id}"><input type="text" data-sf="code" value="${esc(st.code)}" aria-label="Code"><span class="std-desc"><input type="text" data-sf="text" value="${esc(st.text)}" aria-label="Description">${st.lib ? `<small>${esc((STD_LIBS.find(l => l.id === st.lib) || {}).short || '')}${st.summary ? ' · summary, not the official wording' : ''}</small>` : ''}</span><button class="icon-btn" data-delst="${st.id}" aria-label="Remove ${esc(st.code)}">✕</button></div>`).join('')}</div>`
        : '<p class="note">No standards yet. Paste your list below, one standard per line, such as “1.2.A Explain how phishing works”.</p>'}
      <button class="btn small" data-addst>${ICON.plus} Add a standard</button>
      <details class="std-paste" ${c.standards.length ? '' : 'open'}><summary>Paste a list</summary>
        <textarea rows="6" data-f="paste" placeholder="CODE  Description&#10;One per line. A tab, dash or colon after the code works too."></textarea>
        <button class="btn small primary" data-pastest>Add these</button></details>`;
    // The coverage dashboard: filters, a view switcher (tabs and ‹ ›), summary numbers, then the chosen view.
    const cf = state.covFilter = state.covFilter || { unit: '', scope: 'all' };
    const covHTML = () => {
      if (!c.standards.length) return `<p class="note">Add standards on the Course list tab first, then tag sections with them from each section’s <b>+ Standard</b>.</p>${store.kind === 'demo' && STD_LIBS.some(l => l.id === 'ap-cyber') ? '<p><button class="btn small" data-covsample>Try it with sample tags (preview only)</button></p>' : ''}`;
      const view = state.covView || 'overview'; const D = Object.assign(covData(c, cf), { scope: cf.scope }); const k = COV_VIEWS.findIndex(v => v[0] === view);
      return `<div class="cov-head">
          <div class="cov-filters"><select data-covf="unit" aria-label="Unit"><option value="">All units</option>${c.units.map(u => `<option value="${u.id}" ${cf.unit === u.id ? 'selected' : ''}>${esc(u.code)} ${esc(u.title)}</option>`).join('')}</select>
          <div class="seg">${[['all', 'Whole plan'], ['taught', 'Taught so far']].map(([v, l]) => `<button type="button" data-covscope="${v}" aria-pressed="${cf.scope === v}">${l}</button>`).join('')}</div></div>
          <div class="cov-kpis"><div><b>${pct(D.covered, D.rows.length)}%</b><span>covered</span></div><div><b>${D.covered}/${D.rows.length}</b><span>standards</span></div><div><b>${D.sections}</b><span>tags</span></div><div><b>${D.taggedDays}</b><span>days with tags</span></div><div><b>${D.rows.length - D.covered}</b><span>not yet</span></div></div>
        </div>
        <div class="cov-switch" role="tablist" aria-label="Coverage views"><button type="button" class="icon-btn" data-covstep="-1" aria-label="Previous view">‹</button>${COV_VIEWS.map(([v, l]) => `<button type="button" role="tab" data-covview="${v}" aria-selected="${v === view}">${l}</button>`).join('')}<button type="button" class="icon-btn" data-covstep="1" aria-label="Next view">›</button><span class="cov-pos">${k + 1} of ${COV_VIEWS.length}</span></div>
        <div class="cov-view" data-covbody>${covView(c, D, view)}</div>`;
    };
    const csv = () => { const q = v => `"${String(v).replace(/"/g, '""')}"`; return [['Code', 'Description', 'Days', 'Units', 'Dates'].map(q).join(',')].concat(coverage(c).map(x => [x.st.code, x.st.text, x.days.length, x.units.join(' '), x.days.map(d => d.date).join(' ')].map(q).join(','))).join('\n'); };
    const lf = state.libFilter = state.libFilter || { lib: STD_LIBS[0] ? STD_LIBS[0].id : '', group: '', band: 'all', q: '' };
    const picked = new Set();
    const isAdded = (it) => c.standards.some(st => st.id === it.key || st.code === it.code);
    const libHTML = () => {
      if (!STD_LIBS.length) return '<p class="note">No libraries are available.</p>';
      const L = STD_LIBS.find(l => l.id === lf.lib) || STD_LIBS[0]; const qq = lf.q.trim().toLowerCase();
      const hasBands = L.groups.some(g => g.items.some(i => i.grades !== '9-12'));
      const groups = L.groups.filter(g => !lf.group || g.name === lf.group).map(g => ({ name: g.name, items: g.items.map(i => Object.assign({ key: L.id + ':' + i.code }, i)).filter(i => (lf.band === 'all' || i.grades === lf.band || i.grades === '9-12') && (!qq || (i.code + ' ' + i.text).toLowerCase().includes(qq))) })).filter(g => g.items.length);
      return `<div class="lib-filters">
          <select data-lf="lib" aria-label="Library">${STD_LIBS.map(l => `<option value="${l.id}" ${l.id === L.id ? 'selected' : ''}>${esc(l.name)} (${l.count})</option>`).join('')}</select>
          <select data-lf="group" aria-label="Group"><option value="">All groups</option>${L.groups.map(g => `<option ${g.name === lf.group ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>
          ${hasBands ? `<div class="seg" role="group" aria-label="Grades">${[['all', 'All grades'], ['9-10', '9–10'], ['11-12', '11–12']].map(([v, l]) => `<button type="button" data-lband="${v}" aria-pressed="${lf.band === v}">${l}</button>`).join('')}</div>` : ''}
          <label class="search">${ICON.search}<input type="search" data-lf="q" value="${esc(lf.q)}" placeholder="Search this library" aria-label="Search this library"></label></div>
        <p class="look-help lib-note">${esc(L.notice)}${L.url ? ` <a href="${esc(L.url)}" target="_blank" rel="noopener">${esc(L.linkText || 'Open the official source')}</a>` : ''}</p>
        <div class="lib-list">${groups.map(g => `<div class="lib-g"><b>${esc(g.name)}</b><button type="button" class="btn small ghost" data-lgroup="${esc(g.name)}">Select all ${g.items.filter(i => !isAdded(i)).length}</button></div>
          ${g.items.map(i => { const a = isAdded(i); return `<label class="std-pick${a ? ' added' : ''}"><input type="checkbox" value="${esc(i.key)}" ${a || picked.has(i.key) ? 'checked' : ''} ${a ? 'disabled' : ''}><span><b>${esc(i.code)}</b> ${esc(i.text)}${a ? ' <em>On your list</em>' : ''}</span></label>`; }).join('')}`).join('') || '<p class="look-help">Nothing matches these filters.</p>'}</div>
        <div class="lib-actions"><button type="button" class="btn primary" data-ladd ${picked.size ? '' : 'disabled'}>Add ${picked.size || ''} selected to the course list</button><span class="look-help">You can also tag straight from a section with <b>+ Standard</b>; it adds what you pick.</span></div>`;
    };
    let cur = tab || 'list';
    const tabs = () => `<div class="look-tabs" role="tablist" style="padding:0;margin-bottom:14px">${[['list', 'Course list'], ['library', 'Add from a library'], ['coverage', 'Coverage report']].map(([k, l]) => `<button role="tab" data-stab="${k}" aria-selected="${cur === k}">${l}</button>`).join('')}</div>`;
    openDialog('Standards for ' + c.title, `<div data-stdtabs>${tabs()}</div><div data-stdbody>${cur === 'list' ? listHTML() : cur === 'library' ? libHTML() : covHTML()}</div>`, null, null, {
      wide: true, onMount(box, close) {
        const body = box.querySelector('[data-stdbody]'); const redrawStd = () => { box.querySelector('[data-stdtabs]').innerHTML = tabs(); body.innerHTML = cur === 'list' ? listHTML() : cur === 'library' ? libHTML() : covHTML(); };
        box.addEventListener('click', async e => {
          const t = e.target.closest('[data-stab]'); if (t) { cur = t.dataset.stab; redrawStd(); return; }
          const lb = e.target.closest('[data-lband]'); if (lb) { lf.band = lb.dataset.lband; redrawStd(); return; }
          const lg = e.target.closest('[data-lgroup]'); if (lg) { const L = STD_LIBS.find(l => l.id === lf.lib) || STD_LIBS[0]; const g = L.groups.find(x => x.name === lg.dataset.lgroup); const qq = lf.q.trim().toLowerCase(); g.items.forEach(i => { const it = Object.assign({ key: L.id + ':' + i.code }, i); if (!isAdded(it) && (lf.band === 'all' || i.grades === lf.band || i.grades === '9-12') && (!qq || (i.code + ' ' + i.text).toLowerCase().includes(qq))) picked.add(it.key); }); redrawStd(); return; }
          if (e.target.closest('[data-ladd]')) { const n = picked.size; snapshot(c); picked.forEach(k => addLibStd(c, k)); picked.clear(); scheduleSave(c.id); redrawStd(); toast(`Added ${n} standard${n === 1 ? '' : 's'} to the course list`); return; }
          if (e.target.closest('[data-addst]')) { snapshot(c); c.standards.push({ id: uid('st'), code: '', text: '' }); scheduleSave(c.id); redrawStd(); const rows = body.querySelectorAll('[data-sf=code]'); if (rows.length) rows[rows.length - 1].focus(); return; }
          const del = e.target.closest('[data-delst]'); if (del) { snapshot(c); c.standards = c.standards.filter(x => x.id !== del.dataset.delst); c.days.forEach(d => d.sections.forEach(s => { if (s.standards) s.standards = s.standards.filter(id => id !== del.dataset.delst); })); scheduleSave(c.id); redrawStd(); render(); return; }
          if (e.target.closest('[data-pastest]')) {
            const items = parseStandards(body.querySelector('[data-f=paste]').value); if (!items.length) { toast('Paste at least one line first'); return; }
            snapshot(c); let added = 0; items.forEach(it => { if (!c.standards.some(x => x.code === it.code)) { c.standards.push({ id: uid('st'), code: it.code, text: it.text }); added++; } });
            scheduleSave(c.id); redrawStd(); toast(`Added ${added} standard${added === 1 ? '' : 's'}${items.length > added ? `; ${items.length - added} already on the list` : ''}`); return;
          }
          const cv = e.target.closest('[data-covview]'); if (cv) { state.covView = cv.dataset.covview; redrawStd(); return; }
          const cst = e.target.closest('[data-covstep]'); if (cst) { const k = COV_VIEWS.findIndex(v => v[0] === (state.covView || 'overview')); state.covView = COV_VIEWS[(k + +cst.dataset.covstep + COV_VIEWS.length) % COV_VIEWS.length][0]; redrawStd(); const sel = body.querySelector('[data-covview][aria-selected="true"]'); if (sel) sel.focus(); return; }
          const csc = e.target.closest('[data-covscope]'); if (csc) { cf.scope = csc.dataset.covscope; redrawStd(); return; }
          const cso = e.target.closest('[data-covsort]'); if (cso) { state.covSort = cso.dataset.covsort; redrawStd(); return; }
          if (e.target.closest('[data-covsample]')) { snapshot(c); const n = sampleTags(c); scheduleSave(c.id); redrawStd(); toast(`Tagged ${n} sections from their lesson codes. You can undo it.`, 'Undo', () => { undo(); redrawStd(); }); return; }
          const g = e.target.closest('[data-goday]'); if (g) { close(); state.dayId = g.dataset.goday; const d = day(); if (d) state.unitOpen[d.unitId] = true; state.mode = 'edit'; render(); return; }
          if (e.target.closest('[data-csv]')) { try { await navigator.clipboard.writeText(csv()); toast('Copied. Paste it into Google Sheets or Excel.'); } catch (er) { toast('Copy was blocked by the browser'); } return; }
          if (e.target.closest('[data-csvdl]')) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv()], { type: 'text/csv' })); a.download = `${c.title} standards coverage.csv`; document.body.appendChild(a); a.click(); a.remove(); }
        });
        box.addEventListener('keydown', e => { if (!e.target.closest('.cov-switch') || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return; e.preventDefault(); const b = body.querySelector(`[data-covstep="${e.key === 'ArrowLeft' ? -1 : 1}"]`); if (b) b.click(); });
        box.addEventListener('input', e => { if (e.target.matches('[data-lf=q]')) { lf.q = e.target.value; const pos = e.target.selectionStart; redrawStd(); const n = body.querySelector('[data-lf=q]'); if (n) { n.focus(); n.setSelectionRange(pos, pos); } } });
        box.addEventListener('change', e => {
          if (e.target.matches('[data-covf=unit]')) { cf.unit = e.target.value; redrawStd(); return; }
          if (e.target.matches('[data-lf=lib]')) { lf.lib = e.target.value; lf.group = ''; lf.band = 'all'; redrawStd(); return; }
          if (e.target.matches('[data-lf=group]')) { lf.group = e.target.value; redrawStd(); return; }
          if (e.target.closest('.lib-list') && e.target.type === 'checkbox') { if (e.target.checked) picked.add(e.target.value); else picked.delete(e.target.value); const btn = body.querySelector('[data-ladd]'); btn.disabled = !picked.size; btn.textContent = `Add ${picked.size || ''} selected to the course list`; return; }
          if (e.target.matches('[data-f=place]')) { const v = e.target.value; commit(c => { c.showStandards = v !== 'off'; if (v !== 'off') c.stdPlace = v; }); return; }
          const row = e.target.closest('[data-st]'); if (!row) return; const st = c.standards.find(x => x.id === row.dataset.st); if (!st) return;
          snapshot(c); st[e.target.dataset.sf] = e.target.value.trim(); scheduleSave(c.id);
        });
      }
    });
  }
  /* ---------------- standards libraries and quick tagging ---------------- */
  const STD_LIBS = window.ClassbookStandardsLib || [];
  let LIB_FLAT = null;
  // All built-in standards libraries flattened for search.
  const libFlat = () => LIB_FLAT || (LIB_FLAT = STD_LIBS.flatMap(l => l.groups.flatMap(g => g.items.map(it => ({ key: l.id + ':' + it.code, lib: l.id, libShort: l.short, group: g.name, code: it.code, text: it.text, grades: it.grades, summary: !!l.summary })))));
  // Adds a standard from a library to the course's list.
  function addLibStd(c, key) {
    c.standards = c.standards || [];
    const have = c.standards.find(x => x.id === key); if (have) return have.id;
    const it = libFlat().find(x => x.key === key); if (!it) return null;
    const dup = c.standards.find(x => x.code === it.code); if (dup) return dup.id;
    const st = { id: key, code: it.code, text: it.text, lib: it.lib }; if (it.summary) st.summary = true;
    c.standards.push(st); return st.id;
  }
  const STOP = new Set('the and for with that this from into your their about have will what when which while where using used each able also more than then them they make made over such only other some most many very much these those were been being does done there here students student write writing text texts read explain describe analyze analyse determine identify understand apply create develop evaluate support include including provide specific appropriate multiple different problem problems solve solving information example examples context relevant single decide show using based work working sentence response least between within across important ideas idea complete term terms'.split(' '));
  // Lower-case word tokens, for matching sections to standards.
  const toks = t => [...new Set((t || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length > 3 && !STOP.has(w)).map(w => w.replace(/(ings|ing|ies|ed|es|s)$/, '')))];
  let IDF = null;
  // Suggests the standards that best match a section's words (lesson codes count most).
  function suggestStd(c, sec, n = 6) {
    const words = new Set(toks(sec.label + ' ' + (sec.type === 'slide' ? slides().textOf(sec.slide) : plain(sec.html))));
    if (!words.size) return [];
    const mine = (c.standards || []).map(st => ({ id: st.id, code: st.code, text: st.text, src: 'course' }));
    const lib = libFlat().filter(x => !(c.standards || []).some(st => st.id === x.key || (!st.lib && st.code === x.code))).map(x => ({ id: x.key, code: x.code, text: x.text, src: x.libShort }));
    const cands = mine.concat(lib);
    if (!IDF) { IDF = {}; libFlat().forEach(x => toks(x.text).forEach(w => { IDF[w] = (IDF[w] || 0) + 1; })); }
    const N = libFlat().length + 1, tagged = new Set(sec.standards || []);
    // Libraries this course already uses count for more; a match needs two meaningful shared words, or one rare one.
    const used = new Set((c.standards || []).map(st => st.lib).filter(Boolean));
    const libOf = cd => cd.src === 'course' ? 'course' : (STD_LIBS.find(l => l.short === cd.src) || {}).id;
    return cands.filter(cd => !tagged.has(cd.id)).map(cd => {
      let sc = 0, hits = 0; toks(cd.text).forEach(w => { if (words.has(w)) { const v = Math.log(N / ((IDF[w] || 0) + 1)); sc += v; if (v >= 2.6) hits++; } });
      if (hits < 2) return [0, cd];
      const L = libOf(cd); if (L === 'course') sc *= 1.6; else if (used.size && used.has(L)) sc *= 1.3; else if (used.size) sc *= 0.75;
      return [sc, cd];
    }).filter(x => x[0] > 4).sort((a, b) => b[0] - a[0]).slice(0, n).map(x => x[1]);
  }
  let sqEl = null, sqOutside = null;
  // Closes the quick standards tagger.
  function closeQuick() {
    if (!sqEl) return; sqEl.remove(); sqEl = null;
    document.removeEventListener('keydown', sqKey, true); document.removeEventListener('pointerdown', sqOutside, true);
  }
  // Keyboard handling for the quick standards tagger.
  function sqKey(e) { if (e.key === 'Escape' && sqEl) { e.stopPropagation(); e.preventDefault(); closeQuick(); } }
  // Quick tagger: search or pick suggested standards for a section.
  function tagStandards(sec, anchor) {
    closeQuick();
    const c = course(); let q = '';
    sqEl = document.createElement('div'); sqEl.className = 'std-quick'; sqEl.setAttribute('role', 'dialog'); sqEl.setAttribute('aria-label', 'Standards for ' + sec.label);
    document.body.appendChild(sqEl);
    const row = (id, code, text, src, on) => `<button type="button" class="sq-row" data-sq="${esc(id)}" aria-pressed="${on}"><span class="sq-check" aria-hidden="true">${on ? '✓' : '+'}</span><span class="sq-main"><b>${esc(code)}</b> ${esc(text)}</span>${src ? `<small>${esc(src)}</small>` : ''}</button>`;
    const draw = () => {
      const tagged = new Set(sec.standards || []); const qq = q.trim().toLowerCase();
      const list = c.standards || [];
      // Exact code first, then codes that start with the search, then any other match.
      const rank = x => { const cd = x.code.toLowerCase(); return cd === qq ? 0 : cd.startsWith(qq) || cd.replace(/^(csa|iste|tsa|ha\.|skill)\s?/, '').startsWith(qq) ? 1 : cd.includes(qq) ? 2 : 3; };
      const byRank = arr => qq ? arr.map((x, i) => [rank(x), i, x]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(r => r[2]) : arr;
      const mine = byRank(list.filter(st => !qq || (st.code + ' ' + st.text).toLowerCase().includes(qq)));
      const sugg = qq ? [] : suggestStd(c, sec);
      const lib = qq.length >= 2 ? libFlat().filter(x => !list.some(st => st.id === x.key || (!st.lib && st.code === x.code)) && (x.code.toLowerCase().includes(qq) || x.text.toLowerCase().includes(qq) || x.group.toLowerCase().includes(qq))) : [];
      const libTop = byRank(lib).slice(0, 40);
      const chips = [...tagged].map(id => list.find(st => st.id === id)).filter(Boolean);
      const prev = sqEl.querySelector('.sq-body'); const top = prev ? prev.scrollTop : 0;
      let html = `<div class="sq-head"><b>Standards for ${esc(sec.label)}</b><button type="button" class="icon-btn" data-sq-close aria-label="Close">✕</button></div>
        <label class="search">${ICON.search}<input type="search" data-sq-q value="${esc(q)}" placeholder="Search a code or words, e.g. RST.9-10.3 or network" aria-label="Search standards"></label>
        <div class="sq-body">${chips.length ? `<div class="sq-tagged">${chips.map(st => `<span class="std-chip on" title="${esc(st.text)}">${esc(st.code)}<button type="button" data-sq="${esc(st.id)}" aria-label="Remove ${esc(st.code)}">×</button></span>`).join('')}</div>` : '<p class="look-help sq-empty">Click a standard to tag this section. Click it again to remove it.</p>'}`;
      if (sugg.length) html += `<div class="sq-h">Suggested from this section’s words</div>${sugg.map(x => row(x.id, x.code, x.text, x.src === 'course' ? 'Your list' : x.src, false)).join('')}`;
      if (mine.length) html += `<div class="sq-h">Your course list</div>${mine.slice(0, 80).map(st => row(st.id, st.code, st.text, '', tagged.has(st.id))).join('')}`;
      if (libTop.length) html += `<div class="sq-h">From the libraries</div>${libTop.map(x => row(x.key, x.code, x.text, x.libShort, false)).join('')}`;
      if (qq && qq.length < 2 && !mine.length) html += '<p class="look-help">Keep typing to search the libraries.</p>';
      else if (qq && !mine.length && !lib.length) html += `<p class="look-help">No standards match “${esc(q)}”.</p>`;
      if (!qq && !list.length && !sugg.length) html += '<p class="look-help">Type above to search the Massachusetts DLCS and Common Core libraries, or browse them.</p>';
      html += `</div><div class="sq-foot"><button type="button" class="btn small" data-sq-browse>Browse libraries</button><button type="button" class="btn small ghost" data-sq-manage>Course list and coverage</button></div>`;
      sqEl.innerHTML = html;
      sqEl.querySelector('.sq-body').scrollTop = top;
      const inp = sqEl.querySelector('[data-sq-q]'); inp.focus(); try { inp.setSelectionRange(q.length, q.length); } catch (e) { }
    };
    const place = () => {
      if (!sqEl) return; const r = (anchor && document.body.contains(anchor) ? anchor : root).getBoundingClientRect();
      const w = Math.min(460, innerWidth - 16); sqEl.style.width = w + 'px';
      const h = Math.min(560, innerHeight - 24); sqEl.style.maxHeight = h + 'px';
      sqEl.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
      const below = innerHeight - r.bottom - 12;
      sqEl.style.top = (below >= Math.min(h, 420) ? r.bottom + 6 : Math.max(8, r.top - Math.min(h, sqEl.offsetHeight) - 6)) + 'px';
    };
    draw(); place();
    sqEl.addEventListener('input', e => { if (e.target.matches('[data-sq-q]')) { q = e.target.value; draw(); } });
    sqEl.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-sq-q]')) { e.preventDefault(); const qv = e.target.value.trim().toLowerCase(); const rows = [...sqEl.querySelectorAll('.sq-row[aria-pressed="false"]')]; const first = rows.find(r => (r.querySelector('b') || {}).textContent.trim().toLowerCase() === qv) || rows[0]; if (first) first.click(); } });
    sqEl.addEventListener('click', e => {
      if (e.target.closest('[data-sq-close]')) { closeQuick(); return; }
      if (e.target.closest('[data-sq-browse]')) { closeQuick(); standardsDialog('library'); return; }
      if (e.target.closest('[data-sq-manage]')) { closeQuick(); standardsDialog('list'); return; }
      const b = e.target.closest('[data-sq]'); if (!b) return;
      const key = b.dataset.sq;
      commit(c2 => {
        let id = key; if (!(c2.standards || []).some(st => st.id === key)) id = addLibStd(c2, key); if (!id) return;
        const set = new Set(sec.standards || []); if (set.has(id)) set.delete(id); else set.add(id); sec.standards = [...set];
      });
      draw();
    });
    document.addEventListener('keydown', sqKey, true);
    sqOutside = e => { if (sqEl && !sqEl.contains(e.target) && !e.target.closest('[data-act="std-quick"]')) closeQuick(); };
    setTimeout(() => document.addEventListener('pointerdown', sqOutside, true), 0);
  }

  /* ---------------- actions ---------------- */
  function setMode(m) { state.mode = m; state.search = ''; render(); window.scrollTo(0, 0); }
  // Adds a day on the next class day after the current one, in the same unit.
  function newDay() {
    const c = course(); sortDays(c);
    const last = c.days[c.days.length - 1];
    const base = last ? (todayISO() > last.date ? toWeekday(todayISO()) : nextSchoolDay(last.date)) : toWeekday(todayISO());
    const d = { id: uid('d'), unitId: last ? last.unitId : c.units[c.units.length - 1].id, date: base, status: 'draft', publishAt: null, now: null, sections: [] };
    d.sections = last ? last.sections.filter(s => s.type !== 'activity').map(s => s.carry ? Object.assign(clone(s), { id: uid('s') }) : Object.assign(newSection(s.type, c, d), { label: s.type === 'nb' ? newSection('nb', c, d).label : s.label, open: s.open, audience: s.audience, carry: s.carry }))
      : ['donow', 'today', 'content_obj', 'lang_obj'].map(t => newSection(t, c, d));
    commit(c => { c.days.push(d); sortDays(c); }, { render: false });
    state.dayId = d.id; state.unitOpen[d.unitId] = true; render();
    toast('New day added as a draft. Objectives carried over.');
  }
  // Copies the current day to the next class day.
  function dupDay() {
    const c = course(); const src = day(); sortDays(c);
    let date = nextSchoolDay(src.date); while (c.days.some(d => d.date === date)) date = nextSchoolDay(date);
    const d = Object.assign(clone(src), { id: uid('d'), date, status: 'draft', now: null, publishAt: null });
    d.sections.forEach(s => { s.id = uid('s'); });
    commit(c => { c.days.push(d); sortDays(c); }, { render: false });
    state.dayId = d.id; render(); toast(`Copied to ${fmtLong(date)} as a draft`);
  }
  // Day menu → "Shift days (snow day)": the same dialog as the course menu's, starting at this day.
  function snowDay() { shiftDialog((day() || {}).date); }
  // Deletes the current day (with undo).
  function deleteDay() {
    const c = course(); const d = day();
    commit(c => { c.days = c.days.filter(x => x.id !== d.id); }, { render: false });
    state.dayId = (currentDayOf(c.days) || {}).id; render(); toast(`Deleted ${fmtLong(d.date)}`, 'Undo', undo);
  }
  // Adds a section from the course's section templates.
  function addSectionDialog() {
    const c = course(); const d = day();
    const items = Object.entries(SECTION_TYPES).map(([k, t]) => `<button data-type="${k}"><span class="bar" style="background:${(THEMES[c.theme.preset] || THEMES.clean).vars['sec-' + t.color]}"></span><span><b>${esc(t.label === 'New section' ? 'Custom' : t.label)}</b><br><small style="color:var(--ui-muted)">${t.teacher ? 'Only you see it' : t.open ? 'Starts open' : 'Starts collapsed'}</small></span></button>`).join('');
    const dlg = openDialog('Add a section', `<div class="lib">${items}</div>`, null, null, {
      onMount(box, close) {
        box.addEventListener('click', e => {
          const b = e.target.closest('[data-type]'); if (!b) return;
          const s = newSection(b.dataset.type, c, d);
          if (s.type === 'slide') s.slide = slides().starter(fmtLong(d.date));
          commit(() => { d.sections.push(s); }); close();
          if (s.type === 'slide') { setTimeout(() => editSlide(s), 30); return; }
          setTimeout(() => { const el = root.querySelector(`[data-sec="${s.id}"]`); if (el) el.focus(); }, 30);
        });
      }
    });
    return dlg;
  }
  // Changes a section's icon.
  function pickSectionIcon(sec) {
    iconPicker({ title: 'Icon for ' + sec.label, allowDefault: true, current: sec.icon || DEFAULT_ICON[sec.type], onPick: ref => commit(() => { sec.icon = ref || null; }) });
  }
  // The ⋯ menu on a section: icon, type, visibility, copy, move, delete…
  function sectionMenu(anchor, id) {
    const d = day(); const s = d.sections.find(x => x.id === id);
    const types = Object.entries(SECTION_TYPES).map(([k, t]) => `<option value="${k}" ${k === s.type ? 'selected' : ''}>${esc(t.label === 'New section' ? 'Custom' : t.label)}</option>`).join('');
    openPop(anchor, `
      <label class="item">Type <select data-pop="type">${types}</select></label>
      <label class="item"><input type="checkbox" data-pop="open" ${s.open ? 'checked' : ''}> Starts open for students</label>
      <label class="item"><input type="checkbox" data-pop="teacher" ${s.audience === 'teacher' ? 'checked' : ''}> Teacher only</label>
      <label class="item"><input type="checkbox" data-pop="carry" ${s.carry ? 'checked' : ''}> Carry to the next new day</label>
      <label class="item"><input type="checkbox" data-pop="phide" ${s.presentHide ? 'checked' : ''}> Hide until revealed when presenting</label>
      <hr><button class="item" data-pop="now">${d.now === s.id ? 'Clear “Now” marker' : 'Mark as “Now”'}</button>
      <button class="item" data-pop="icon">Change icon…</button>
      <button class="item" data-pop="stds">Standards…${(s.standards || []).length ? `<span class="k">${s.standards.length}</span>` : ''}</button>
      <button class="item" data-pop="dup">Duplicate section</button>
      <button class="item" data-pop="del" style="color:var(--ui-danger)">Delete section</button>`, (act, el, e) => {
      if (e.type === 'click' && el.tagName === 'LABEL') return true;
      if (e.type === 'click' && (el.tagName === 'INPUT' || el.tagName === 'SELECT')) return true;
      if (act === 'type') { commit(() => { const t = SECTION_TYPES[el.value]; const wasDefault = Object.values(SECTION_TYPES).some(x => x.label === s.label); s.type = el.value; if (wasDefault) s.label = t.label; s.open = t.open; if (t.teacher) s.audience = 'teacher'; }); return false; }
      if (act === 'open') { commit(() => { s.open = el.checked; }); return true; }
      if (act === 'teacher') { commit(() => { s.audience = el.checked ? 'teacher' : 'all'; }); return true; }
      if (act === 'carry') { commit(() => { s.carry = el.checked; }); return true; }
      if (act === 'phide') { commit(() => { s.presentHide = el.checked; }); return true; }
      if (act === 'now') commit(() => { d.now = d.now === s.id ? null : s.id; });
      if (act === 'icon') pickSectionIcon(s);
      if (act === 'stds') setTimeout(() => tagStandards(s, anchor), 0);
      if (act === 'dup') commit(() => { const i = d.sections.indexOf(s); d.sections.splice(i + 1, 0, Object.assign(clone(s), { id: uid('s') })); });
      if (act === 'del') { commit(() => { d.sections = d.sections.filter(x => x.id !== s.id); if (d.now === s.id) d.now = null; }); toast(`Deleted ${s.label}`, 'Undo', undo); }
      return false;
    });
  }
  /* Course menu: grouped by kind, each group with its own color, each item with an icon. */
  const MENU_SVG = {
    'trash': '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/>',
    'download': '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
    'upload': '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/>',
    'copy': '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    'sliders': '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>',
    'cloud-upload': '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M12 12v9"/><path d="m16 16-4-4-4 4"/>',
    'rotate': '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    'bell-ring': '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M22 8c0-2.3-.8-4.3-2-6"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/><path d="M4 2C2.8 3.7 2 5.7 2 8"/>'
  };
  // A course-menu icon from the built-in set or Lucide.
  const menuIcon = n => `<span class="mi" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${MENU_SVG[n] || ((window.ClassbookIcons || {}).lucide || {})[n] || ''}</svg></span>`;
  // A course-menu row: icon, label and an optional badge.
  const menuItem = (act, icon, label, extra = '') => `<button class="item" data-pop="${act}">${menuIcon(icon)}<span class="mi-label">${label}</span>${extra}</button>`;
  // A labeled group of course-menu rows.
  const menuGroup = (cls, title, body) => body ? `<div class="pg ${cls}" role="group" aria-label="${esc(title)}"><div class="pg-h">${esc(title)}</div>${body}</div>` : '';
  // The course menu (top-left): courses, this course's tools, import/export, danger zone.
  function courseMenu(anchor) {
    const items = state.courses.map(c => { const v = (THEMES[c.theme.preset] || THEMES.clean).vars; return `<button class="item" data-pop="go:${c.id}"><span class="dot" style="background:${c.theme.accent || v.accent};box-shadow:0 0 0 3px ${v.bg}"></span><span class="mi-label">${esc(c.title)}</span>${c.id === state.courseId ? '<span class="k">Current</span>' : ''}</button>`; }).join('');
    const own = course() && course()._owner !== false;
    openPop(anchor, `<div class="course-menu">
      ${menuGroup('pg-courses', 'Your courses', items + menuItem('new', 'plus', 'New course'))}
      ${course() ? menuGroup('pg-course', 'This course', menuItem('settings', 'sliders', 'Course settings and units') + menuItem('bells', 'bell', 'Bell schedule') + menuItem('chimes', 'bell-ring', 'Bell chimes', chimeOf(course()).sound !== 'none' ? '<span class="k on">On</span>' : '') + menuItem('calendar', 'calendar', 'School calendars', calsOf(course()).length ? `<span class="k on">${calsOf(course()).length}</span>` : '') + menuItem('countdowns', 'hourglass', 'Day countdowns', (course().countdowns || []).length ? `<span class="k">${course().countdowns.length}</span>` : '') + menuItem('shift', 'calendar-clock', 'Shift days (snow day)') + menuItem('names', 'users', 'Names and groups') + menuItem('standards', 'badge-check', 'Standards and coverage') + menuItem('nextyear', 'copy', 'Copy course to next year')) : ''}
      ${course() ? menuGroup('pg-out', 'Save and share', menuItem('exportall', 'download', 'Export', '<span class="k">Doc, Slides, Sheet, PDF</span>') + (store.kind === 'drive' ? menuItem('drive', 'cloud-upload', 'Sync and version history') : menuItem('drive', 'cloud-upload', 'Google Drive backup', drivePrefs.on ? '<span class="k on">On</span>' : ''))) : ''}
      ${menuGroup('pg-in', 'Bring in', menuItem('gslides', 'presentation', 'Import from Google Slides') + menuItem('import', 'upload', 'Import course file') + (store.kind === 'drive' && !window.ClassbookGas ? menuItem('openshared', 'users', 'Open a course shared with me') : ''))}
      ${store.kind === 'demo' || (course() && own) ? `<div class="pg pg-danger">${store.kind === 'demo' ? menuItem('reset', 'rotate', 'Reset preview data') : ''}${course() && own ? menuItem('delete', 'trash', 'Delete this course') : ''}</div>` : ''}
    </div>`, act => {
      if (act.startsWith('go:')) { state.courseId = act.slice(3); const c = course(); state.dayId = (currentDayOf(c.days) || {}).id; state.search = ''; render(); }
      if (act === 'new') newCourseDialog();
      if (act === 'settings') settingsDialog();
      if (act === 'bells') bellDialog();
      if (act === 'chimes') chimeDialog();
      if (act === 'calendar') calendarDialog();
      if (act === 'countdowns') countdownDialog();
      if (act === 'shift') shiftDialog();
      if (act === 'names') namesDialog();
      if (act === 'standards') standardsDialog('list');
      if (act === 'nextyear') nextYearDialog();
      if (act === 'export') exportCourse();
      if (act === 'exportall') exportDialog();
      if (act === 'drive') { if (store.kind === 'drive') syncDialog(); else driveDialog(); }
      if (act === 'openshared') openSharedCourse();
      if (act === 'import') importDialog();
      if (act === 'gslides') googleImportDialog();
      if (act === 'reset') confirmDialog('Reset preview data', 'Put back the original sample courses? Changes made in this preview are lost.', 'Reset', () => { store.reset(); boot(); });
      if (act === 'delete') {
        const c = course();
        confirmDialog('Delete course', `Delete <b>${esc(c.title)}</b> and all ${c.days.length} of its days? Its student link stops working. This can’t be undone.`, 'Delete course', async () => {
          try { await store.deleteCourse(c.id); } catch (e) { toast(e.message); return; }
          state.courses = state.courses.filter(x => x.id !== c.id); state.courseId = (state.courses[0] || {}).id || null;
          state.dayId = course() ? (currentDayOf(course().days) || {}).id : null; render(); toast('Course deleted');
        });
      }
      return false;
    });
  }
  // The ⋯ menu on a day: copy, shift, export, delete.
  function dayMenu(anchor) {
    openPop(anchor, `<button class="item" data-pop="present">Present this day</button>
      <button class="item" data-pop="copyday">Copy this day to another course…</button>
      <button class="item" data-pop="snow">Snow day: shift this and later days</button>
      ${store.kind !== 'demo' ? '<button class="item" data-pop="print">Print this day</button>' : ''}
      <button class="item" data-pop="expand">Expand all sections</button>
      <hr><button class="item" data-pop="delete" style="color:var(--ui-danger)">Delete this day</button>`, act => {
      if (act === 'present') startPresent();
      if (act === 'snow') snowDay();
      if (act === 'copyday') copyDayDialog();
      if (act === 'print') { state.editCollapsed = {}; render(); setTimeout(() => window.print(), 50); }
      if (act === 'expand') { state.editCollapsed = {}; render(); }
      if (act === 'delete') deleteDay();
      return false;
    });
  }
  // Menu on the student page (text size, contrast) for students.
  function viewerMenu(anchor) {
    const v = state.viewer;
    openPop(anchor, `<div class="hint">Only changes this device</div>
      <button class="item" data-pop="size:0">Standard text${!v.size ? '<span class="k">✓</span>' : ''}</button>
      <button class="item" data-pop="size:1">Large text${v.size === 1 ? '<span class="k">✓</span>' : ''}</button>
      <button class="item" data-pop="size:2">Larger text${v.size === 2 ? '<span class="k">✓</span>' : ''}</button><hr>
      <button class="item" data-pop="easy">Easy-read font${v.easy ? '<span class="k">✓</span>' : ''}</button>
      <button class="item" data-pop="expand">Open every section</button>`, act => {
      if (act.startsWith('size:')) v.size = +act.slice(5);
      if (act === 'easy') v.easy = !v.easy;
      if (act === 'expand') { const pub = state.shared || publicView(course()); pub.days.forEach(d => d.sections.forEach(s => { state.open[s.id] = true; })); LS.set('classbook.open', state.open); }
      LS.set('classbook.viewer', v); render(); return false;
    });
  }

  const ACTIONS = {
    'toggle-sidebar': () => { state.sidebarOpen = !state.sidebarOpen; render(); },
    'mode': el => setMode(el.dataset.mode),
    'course-menu': el => courseMenu(el),
    'theme': () => { state.panel = !state.panel; render(); },
    'look-close': () => { state.panel = false; render(); },
    'share': () => shareDialog(),
    'drive': () => {
      if (store.kind === 'drive') { const st = store.status().status; if (st === 'paused' || st === 'connect') reconnectSync(); else if (st === 'conflict') conflictDialog(); else syncDialog(); return; }
      if (driveState.status === 'paused') reconnectDrive(); else driveDialog();
    },
    'drive-signin': async el => {
      el.disabled = true; const m = root.querySelector('[data-msg]');
      try { const u = await store.signIn(); state.user = u; boot(); }
      catch (err) { el.disabled = false; if (m) m.textContent = err.message; }
    },
    'present': () => startPresent(),
    'new-course': () => newCourseDialog(),
    'load-seed': async () => {
      for (const c of clone(window.CLASSBOOK_SEED.courses)) { c.id = crypto.randomUUID ? crypto.randomUUID() : uid('c'); state.courses.push(c); await store.saveCourse(c); }
      state.courseId = state.courses[0].id; state.dayId = (currentDayOf(course().days) || {}).id; render(); toast('Loaded your agenda');
    },
    'account': el => openPop(el, `<div class="hint">${esc((state.user || {}).email || '')}</div>${store.kind === 'drive' ? '<button class="item" data-pop="sync">Sync and version history</button>' + (window.ClassbookGas ? '' : '<button class="item" data-pop="openshared">Open a course shared with me</button>') : ''}${window.ClassbookGas ? '' : '<button class="item" data-pop="out">Sign out</button>'}`, async a => {
      if (a === 'sync') syncDialog();
      if (a === 'openshared') openSharedCourse();
      if (a === 'out') {
        try { await store.signOut(); location.reload(); }
        catch (err) { toast(err.message, store.kind === 'drive' ? 'Reconnect' : null, store.kind === 'drive' ? () => reconnectSync() : null); }
      }
    }),
    'toggle-unit': el => { const id = el.dataset.id; const cur = el.getAttribute('aria-expanded') === 'true'; state.unitOpen[id] = !cur; render(); },
    'go-day': (el, e) => { e.preventDefault(); state.dayId = el.dataset.id; state.sidebarOpen = false; const c = course(); const d = day(); if (d) state.unitOpen[d.unitId] = true; render(); root.querySelector('.main') && root.querySelector('.main').scrollTo(0, 0); },
    'new-day': () => newDay(),
    'dup-day': () => dupDay(),
    'day-menu': el => dayMenu(el),
    'add-sec': () => addSectionDialog(),
    'sec-menu': el => sectionMenu(el, el.dataset.id),
    'slide-edit': el => { const d = day(); const sec = d && d.sections.find(x => x.id === el.dataset.id); if (sec) { if (!sec.slide) sec.slide = slides().blank(); editSlide(sec); } },
    'unit-menu': el => unitMenu(el, el.dataset.id),
    'std-quick': el => { const d = day(); const sec = d && d.sections.find(x => x.id === el.dataset.id); if (sec) tagStandards(sec, el); },
    'icon-pick': el => { const d = day(); const sec = d && d.sections.find(x => x.id === el.dataset.id); if (sec) pickSectionIcon(sec); },
    'move-sec': el => { const d = day(); const i = d.sections.findIndex(s => s.id === el.dataset.id); const j = i + +el.dataset.dir; if (j < 0 || j >= d.sections.length) return; commit(() => { const [s] = d.sections.splice(i, 1); d.sections.splice(j, 0, s); }); },
    'toggle-sec': el => {
      const id = el.dataset.id; const ctx = el.dataset.ctx || (state.mode === 'edit' && !el.closest('.student') ? 'edit' : 'student');
      if (ctx === 'edit') { state.editCollapsed[id] = !state.editCollapsed[id]; render(); return; }
      const pub = state.shared || publicView(course());
      let s = null; pub.days.some(d => (s = d.sections.find(x => x.id === id)));
      const cur = state.open[id] != null ? state.open[id] : (s ? s.open : true);
      state.open[id] = !cur; LS.set('classbook.open', state.open); render();
      const r = root.querySelector(`[data-row="${id}"] .label-btn`); if (r) r.focus();
    },
    's-unit': el => { state.sUnitOpen[el.dataset.id] = el.getAttribute('aria-expanded') !== 'true'; render(); },
    's-day': el => { state.sDayOpen[el.dataset.id] = !state.sDayOpen[el.dataset.id]; render(); const b = root.querySelector(`[data-act="s-day"][data-id="${el.dataset.id}"]`); if (b) b.focus(); },
    'viewer-menu': el => viewerMenu(el),
    'print': () => window.print(),
    'p-next': () => presentKey({ key: 'Reveal', preventDefault() { } }),
    'p-prev': () => presentKey({ key: 'Hide', preventDefault() { } }),
    'p-now-prev': () => moveNow(-1),
    'p-day-prev': () => presentStepDay(-1),
    'p-day-next': () => presentStepDay(1),
    'p-day-pick': el => { if (popEl && popEl.classList.contains('day-pop')) { closePop(); el.setAttribute('aria-expanded', 'false'); } else presentDayMenu(el); },
    'p-now-next': () => moveNow(1),
    'p-timer': () => toggleTimer(),
    'p-names': () => namesDialog(),
    'p-cd': () => { const list = shownCountdowns(course()); if (!list.length) countdownDialog(); else if (document.querySelector('.cd-spot')) closeSpotlight(); else showSpotlight(list[0].id); },
    't-pause': () => timerAct('pause'),
    't-plus': () => timerAct('plus'),
    't-minus': () => timerAct('minus'),
    't-stop': () => timerAct('stop'),
    'p-focus': () => toggleFocus(),
    'p-exit': () => stopPresent()
  };

  /* ---------------- events ---------------- */
  document.addEventListener('click', e => {
    if (popEl && !popEl.contains(e.target) && !e.target.closest('[data-act$="menu"],[data-act="account"],[data-act="p-day-pick"]')) closePop();
    const a = e.target.closest('[data-act]');
    if (!a || a.disabled) return;
    if (popEl && popEl.contains(a)) return;
    const fn = ACTIONS[a.dataset.act]; if (fn) fn(a, e);
  });
  let typingTimer = null;
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.matches('.rich[data-sec]')) {
      const d = day(); const s = d && d.sections.find(x => x.id === t.dataset.sec); if (!s) return;
      if (!typingTimer) snapshot(course());
      clearTimeout(typingTimer); typingTimer = setTimeout(() => { typingTimer = null; }, 1500);
      s.html = sanitize(t.innerHTML); scheduleSave(course().id);
    } else if (t.matches('[data-label]')) {
      const d = day(); const s = d.sections.find(x => x.id === t.dataset.label); if (!s) return;
      if (!typingTimer) snapshot(course()); clearTimeout(typingTimer); typingTimer = setTimeout(() => { typingTimer = null; }, 1500);
      s.label = t.textContent.replace(/\s+/g, ' ').trim(); scheduleSave(course().id);
    } else if (t.matches('[data-input="search"],[data-input="s-search"]')) {
      state.search = t.value; const pos = t.selectionStart; render();
      const n = root.querySelector(`[data-input="${t.dataset.input}"]`); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (er) { } }
    }
  });
  document.addEventListener('change', e => {
    const t = e.target; const d = day();
    if (t.dataset.input === 'day-date' && t.value) commit(c => { d.date = t.value; sortDays(c); });
    if (t.dataset.input === 'day-unit') commit(() => { d.unitId = t.value; state.unitOpen[t.value] = true; });
    if (t.dataset.input === 'day-status') commit(() => { d.status = t.value; if (t.value === 'scheduled' && !d.publishAt) d.publishAt = d.date + 'T07:00'; });
    if (t.dataset.input === 'day-publish') commit(() => { d.publishAt = t.value; });
  });
  document.addEventListener('keydown', e => {
    if (state.present && presentKey(e)) return;
    if (e.key === 'Enter' && e.target.matches && e.target.matches('[data-label]')) { e.preventDefault(); e.target.blur(); return; }
    const inEdit = e.target.closest && e.target.closest('[contenteditable="true"],input,textarea,select');
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey && !inEdit && state.mode === 'edit') { e.preventDefault(); undo(); }
    if (e.key === 'Escape') closePop();
  });
  window.addEventListener('resize', () => { fitStage(); placeFormatBar(); });
  document.addEventListener('fullscreenchange', fitStage);

  /* paste: keep it clean */
  document.addEventListener('paste', e => {
    const t = e.target.closest && e.target.closest('.rich[contenteditable="true"]'); if (!t) return;
    const html = e.clipboardData.getData('text/html'); const text = e.clipboardData.getData('text/plain');
    const files = [...(e.clipboardData.files || [])].filter(f => f.type.startsWith('image/'));
    const items = files.length ? files : [...(e.clipboardData.items || [])].filter(i => i.kind === 'file' && i.type.startsWith('image/')).map(i => i.getAsFile()).filter(Boolean);
    e.preventDefault();
    // A copied picture (screenshot, image from a web page or doc) arrives as a file: store it properly.
    // When the clipboard also has HTML that is only that picture, use the file rather than its link.
    if (items.length && (!html || !plain(html.replace(/<img[^>]*>/gi, '')))) { addPictures(t, items, saveRange(t)); return; }
    let clean = html ? sanitize(html) : esc(text).replace(/\n/g, '<br>');
    // A pasted bare image address becomes the picture itself.
    if (!html && isImageURL(text.trim())) { insertPicture(t, null, imageURL(text.trim()), '', 'm'); return; }
    // Inline images inside pasted HTML would bloat the course: drop them and say how to add them.
    if (/<img[^>]+src="data:/i.test(clean) && store.kind !== 'demo') { clean = clean.replace(/<img[^>]+src="data:[^>]*>/gi, ''); toast('Some pictures in what you pasted were left out. Copy each picture on its own and paste it, or use Image in the toolbar.'); }
    document.execCommand('insertHTML', false, clean);
  });



  /* Text size inside a section: wraps the selection (or the current line) in <span data-fs>. */
  const FS_SIZES = [['sm', 'Small'], ['normal', 'Normal'], ['lg', 'Large'], ['xl', 'Extra large'], ['xxl', 'Huge']];
  // Wraps the selection (or current line) in <span data-fs> to change its size.
  function applyTextSize(target, range, size) {
    placeAt(target, range);
    const sel = window.getSelection(); if (!sel.rangeCount) return;
    let r = sel.getRangeAt(0);
    if (r.collapsed) { // no selection: use the paragraph or list item the cursor is in
      let blk = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement;
      blk = blk && blk.closest('p,li,h3,blockquote');
      if (!blk || !target.contains(blk)) { blk = null; }
      r = document.createRange(); if (blk) r.selectNodeContents(blk); else r.selectNodeContents(target);
      sel.removeAllRanges(); sel.addRange(r);
    }
    document.execCommand('styleWithCSS', false, false);
    document.execCommand('fontSize', false, '7');
    target.querySelectorAll('font[size="7"]').forEach(f => {
      f.querySelectorAll('span[data-fs]').forEach(inner => inner.replaceWith(...inner.childNodes));
      if (size === 'normal') { f.replaceWith(...f.childNodes); return; }
      const sp = document.createElement('span'); sp.setAttribute('data-fs', size); sp.append(...f.childNodes); f.replaceWith(sp);
    });
    // Unwrap a size span whose parent already has the same size, and drop empty ones.
    target.querySelectorAll('span[data-fs]').forEach(sp => { if (!sp.textContent && !sp.querySelector('img,i')) sp.remove(); else if (sp.parentElement.closest('span[data-fs]') && sp.parentElement.closest('span[data-fs]').getAttribute('data-fs') === sp.getAttribute('data-fs')) sp.replaceWith(...sp.childNodes); });
    if (size === 'normal') target.querySelectorAll('span[data-fs]').forEach(sp => { if (sel.containsNode(sp, true)) sp.replaceWith(...sp.childNodes); });
    target.dispatchEvent(new Event('input', { bubbles: true }));
  }

  /* ---------------- pictures in sections ---------------- */
  const isImageURL = u => /^https:\/\/\S+$/i.test(u) && (/\.(png|jpe?g|gif|webp|svg|avif)(\?|#|$)/i.test(u) || /drive\.google\.com\/(file\/d\/|open\?id=|uc\?)|googleusercontent\.com\//i.test(u));
  // Google Drive share links point at a viewer page; this address returns the picture itself (the file must be shared as "Anyone with the link").
  function imageURL(u) {
    const m = u.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]{20,})/i);
    return m ? `https://lh3.googleusercontent.com/d/${m[1]}` : u;
  }
  // Remembers the cursor/selection in a section so a dialog can insert there later.
  function saveRange(target) {
    const sel = window.getSelection();
    if (sel.rangeCount && target.contains(sel.getRangeAt(0).startContainer)) return sel.getRangeAt(0).cloneRange();
    return null;
  }
  // Puts the cursor back at a saved range.
  function placeAt(target, range) {
    target.focus();
    let r = range && target.contains(range.startContainer) ? range : null;
    if (!r) { r = document.createRange(); r.selectNodeContents(target); r.collapse(false); }
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
  }
  const PIC_W = { s: 25, m: 50, l: 100 };
  // Inserts a picture at the cursor, with width (data-w) and inline/block placement.
  // credit (optional) adds a small line under the picture; a web address in it becomes a link.
  function insertPicture(target, range, src, alt, size, inline, credit) {
    if (!target.isConnected) { const again = document.querySelector('.rich[contenteditable="true"][data-sec="' + target.dataset.sec + '"]'); if (!again) return; target = again; range = null; }
    placeAt(target, range);
    const w = PIC_W[size] || (+size >= 10 && +size <= 100 ? Math.round(size / 5) * 5 : 50);
    const cr = (credit || '').trim();
    const crHTML = !cr ? '' : `<p><span data-fs="sm">${/^https?:\/\/\S+$/i.test(cr) ? `Source: <a href="${esc(cr)}">${esc(cr.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '').slice(0, 60))}</a>` : esc(cr)}</span></p>`;
    document.execCommand('insertHTML', false, `<img src="${esc(src)}" alt="${esc(alt || '')}" data-w="${w}"${inline ? ' data-inline="1"' : ''}>${inline ? (cr ? ` <span data-fs="sm">(${esc(cr)})</span>&nbsp;` : '&nbsp;') : crHTML + '<p><br></p>'}`);
    target.dispatchEvent(new Event('input', { bubbles: true }));
  }
  // Shrinks a photo before storing it: at most 1600 px on the long side (1000 in the preview), saved as WebP when the browser can.
  async function preparePicture(file) {
    if (!/^image\/(png|jpeg|gif|webp|avif|bmp)$/i.test(file.type)) throw new Error('That file isn’t a picture Classbook can use. Try a PNG, JPG, GIF or WebP.');
    if (file.size > 20 * 1024 * 1024) throw new Error('That picture is over 20 MB. Try a smaller one.');
    const demo = store.kind === 'demo', max = demo ? 1000 : 1600;
    if (file.type === 'image/gif') { // keep animation; GIFs can't be shrunk without losing it
      if (file.size > (demo ? 900000 : 4 * 1024 * 1024)) throw new Error(`That GIF is too large (${Math.round(file.size / 1024 / 1024 * 10) / 10} MB). Use one under ${demo ? '0.9' : '4'} MB.`);
      return { blob: file, ext: 'gif' };
    }
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('That file couldn’t be opened as a picture.')); i.src = url; });
      const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      if (scale === 1 && file.size < (demo ? 250000 : 600000) && /png|jpeg|webp/.test(file.type)) return { blob: file, ext: file.type.split('/')[1].replace('jpeg', 'jpg') };
      const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(img.naturalWidth * scale)); cv.height = Math.max(1, Math.round(img.naturalHeight * scale));
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      const enc = (type, q) => new Promise(res => cv.toBlob(res, type, q));
      let blob = await enc('image/webp', 0.84);
      if (!blob || blob.type !== 'image/webp') blob = await enc('image/jpeg', 0.85);
      if (demo && blob.size > 450000) blob = await enc(blob.type, 0.6);
      return { blob, ext: blob.type === 'image/webp' ? 'webp' : 'jpg' };
    } finally { URL.revokeObjectURL(url); }
  }
  // Shrinks a picture in the browser, then stores it (data URL in the preview, Supabase storage or Google Drive).
  async function storePicture(file) {
    const c = course(); if (!c) throw new Error('Open a course first.');
    const { blob, ext } = await preparePicture(file);
    if (store.kind !== 'demo' && dirty.has(c.id)) { clearTimeout(saveTimer); await flush(); } // the course must exist before its pictures
    return store.uploadImage(c.id, blob, ext);
  }
  // Stores and inserts several pictures (paste or drag-and-drop).
  async function addPictures(target, files, range, alt, size) {
    const list = [...files].slice(0, 6);
    toast(list.length > 1 ? `Adding ${list.length} pictures…` : 'Adding picture…');
    for (const f of list) {
      try { const src = await storePicture(f); insertPicture(target, range, src, alt || '', size || 'm'); range = null; }
      catch (e) { toast(e.message || 'Couldn’t add that picture'); return; }
    }
    toast(list.length > 1 ? `${list.length} pictures added. Click one to describe it or change its size.` : 'Picture added. Click it to describe it or change its size.');
  }
  // Add a picture from a file, a link or the clipboard.
  function pictureDialog(target, range) {
    let tab = 'upload', file = null, preview = '';
    const sizeSeg = cur => `<div class="seg" role="group" aria-label="Size">${[['s', 'Small'], ['m', 'Medium'], ['l', 'Full width']].map(([v, l]) => `<button type="button" data-psize="${v}" aria-pressed="${cur === v}">${l}</button>`).join('')}</div>`;
    let size = 'm', inline = false;
    const placeSeg = () => `<div class="seg" role="group" aria-label="Placement">${[['0', 'On its own line'], ['1', 'In line with text']].map(([v, l]) => `<button type="button" data-pplace="${v}" aria-pressed="${String(inline) === (v === '1' ? 'true' : 'false')}">${l}</button>`).join('')}</div>`;
    const body = () => `
      <div class="seg wide" role="tablist" aria-label="Add a picture from">${[['upload', 'Upload'], ['link', 'Link']].map(([v, l]) => `<button type="button" role="tab" data-ptab="${v}" aria-selected="${tab === v}" aria-pressed="${tab === v}">${l}</button>`).join('')}</div>
      <div class="pic-pane" data-pane="upload" ${tab === 'upload' ? '' : 'hidden'}>
        <label class="pic-drop" data-drop tabindex="0">${preview ? `<img src="${preview}" alt="">` : `<span class="pic-drop-icon" aria-hidden="true">🖼</span><span><b>Choose a picture</b> or drag one here</span><span class="pic-small">PNG, JPG, GIF or WebP. Large photos are shrunk automatically.</span>`}
          <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" data-f="file" hidden></label>
      </div>
      <div class="pic-pane" data-pane="link" ${tab === 'link' ? '' : 'hidden'}>
        <div class="field"><label for="pic-url">Picture address</label><input id="pic-url" type="url" data-f="url" placeholder="https://…/picture.jpg" autocomplete="off"></div>
        <p class="pic-small" data-urlnote>Use a link that opens the picture itself, or a Google Drive link to a picture shared as “Anyone with the link.”${store.kind === 'demo' ? ' This preview can’t show pictures from other websites, but your own Classbook site can.' : ''}</p>
        <div class="pic-linkprev" data-linkprev hidden></div>
      </div>
      <div class="field"><label for="pic-alt">Description <span class="pic-small">(read aloud by screen readers)</span></label><input id="pic-alt" type="text" data-f="alt" placeholder="e.g. Diagram of a firewall between two network segments"></div>
      <div class="field"><label for="pic-credit">Credit <span class="pic-small">(optional: shown under the picture, such as “Photo: Jane Doe, CC BY” or the page it came from)</span></label><input id="pic-credit" type="text" data-f="credit" placeholder="Photo: name, license, or https://… page"></div>
      <div class="field pic-two"><div><span class="lbl">Size</span>${sizeSeg(size)}</div><div><span class="lbl">Placement</span>${placeSeg()}</div></div>
      <p class="pic-small" style="margin:6px 0 0">After adding it, click the picture to fine-tune its size with a slider.</p>
      <p class="pic-small" style="margin:12px 0 0">Tip: you can also paste a picture (Ctrl+V or ⌘V) or drag one straight into a section.</p>`;
    const dlg = openDialog('Add a picture', body(), 'Add picture', async box => {
      const alt = box.querySelector('[data-f=alt]').value.trim(), credit = box.querySelector('[data-f=credit]').value.trim();
      if (tab === 'upload') {
        if (!file) { toast('Choose a picture first'); return false; }
        const ok = box.querySelector('[data-ok]'); ok.disabled = true; ok.textContent = 'Adding…';
        try { const src = await storePicture(file); insertPicture(target, range, src, alt, size, inline, credit); toast('Picture added'); }
        catch (e) { ok.disabled = false; ok.textContent = 'Add picture'; toast(e.message || 'Couldn’t add that picture'); return false; }
        return;
      }
      let u = box.querySelector('[data-f=url]').value.trim();
      if (!u) { toast('Paste the picture’s address first'); return false; }
      if (/^http:\/\//i.test(u)) u = 'https://' + u.slice(7);
      if (!/^https:\/\//i.test(u)) u = 'https://' + u;
      insertPicture(target, range, imageURL(u), alt, size, inline, credit); toast('Picture added');
    }, {
      onMount(box) {
        const setFile = f => {
          if (!f || !f.type.startsWith('image/')) { toast('That isn’t a picture file'); return; }
          file = f; const r = new FileReader(); r.onload = () => { preview = r.result; const d = box.querySelector('[data-drop]'); d.classList.add('has'); d.querySelector('span') && (d.innerHTML = `<img src="${preview}" alt=""><span class="pic-small">${esc(f.name)} · ${Math.round(f.size / 1024)} KB · click to change</span><input type="file" accept="image/png,image/jpeg,image/gif,image/webp" data-f="file" hidden>`); }; r.readAsDataURL(f);
        };
        box.addEventListener('click', e => {
          const t = e.target.closest('[data-ptab]'); if (t) { tab = t.dataset.ptab; box.querySelectorAll('[data-ptab]').forEach(b => { const on = b === t; b.setAttribute('aria-pressed', on); b.setAttribute('aria-selected', on); }); box.querySelectorAll('[data-pane]').forEach(p => p.hidden = p.dataset.pane !== tab); const f = box.querySelector(tab === 'link' ? '[data-f=url]' : '[data-drop]'); if (f) f.focus(); return; }
          const sz = e.target.closest('[data-psize]'); if (sz) { size = sz.dataset.psize; box.querySelectorAll('[data-psize]').forEach(b => b.setAttribute('aria-pressed', String(b === sz))); }
          const pl = e.target.closest('[data-pplace]'); if (pl) { inline = pl.dataset.pplace === '1'; box.querySelectorAll('[data-pplace]').forEach(b => b.setAttribute('aria-pressed', String(b === pl))); }
        });
        // Shows a pasted or dropped picture address in the Link tab.
        const useURL = u => { tab = 'link'; box.querySelector('[data-ptab=link]').click(); const inp = box.querySelector('[data-f=url]'); inp.value = u; inp.dispatchEvent(new Event('input', { bubbles: true })); };
        // Pictures dragged from another browser tab arrive as a file or as an address.
        box.addEventListener('dragover', e => { if (!e.target.closest('[data-drop]')) e.preventDefault(); });
        box.addEventListener('drop', e => {
          if (e.target.closest('[data-drop]')) return; e.preventDefault();
          const f = [...(e.dataTransfer.files || [])].find(x => x.type.startsWith('image/'));
          if (f) { tab = 'upload'; box.querySelector('[data-ptab=upload]').click(); setFile(f); return; }
          const html = e.dataTransfer.getData('text/html'), m = /<img[^>]+src="(https?:[^"]+)"/i.exec(html || '');
          const u = (m && m[1]) || (e.dataTransfer.getData('text/uri-list') || '').split('\n')[0].trim();
          if (/^https?:\/\//i.test(u)) useURL(u.replace(/&amp;/g, '&')); else toast('That didn’t come through as a picture. Try Copy image, then Ctrl+V here.');
        });
        box.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-drop]')) { e.preventDefault(); box.querySelector('[data-drop] input').click(); } });
        box.addEventListener('change', e => { if (e.target.matches('[data-f=file]')) setFile(e.target.files[0]); });
        const drop = box.querySelector('[data-drop]');
        ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
        ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, () => drop.classList.remove('over')));
        drop.addEventListener('drop', e => { e.preventDefault(); const f = [...(e.dataTransfer.files || [])].find(x => x.type.startsWith('image/')); if (f) setFile(f); });
        box.addEventListener('paste', e => {
          if (e.target.matches('[data-f=url],[data-f=alt]')) { const tx = e.clipboardData.getData('text/plain'); if (e.target.matches('[data-f=alt]') || !tx) return; }
          const f = [...(e.clipboardData.files || [])].find(x => x.type.startsWith('image/'));
          if (f) { e.preventDefault(); tab = 'upload'; box.querySelector('[data-ptab=upload]').click(); setFile(f); return; }
          // A copied picture address pasted anywhere but a text box goes to the Link tab.
          const tx = (e.clipboardData.getData('text/plain') || '').trim();
          if (!e.target.matches('input,textarea') && /^https?:\/\/\S+$/i.test(tx)) { e.preventDefault(); useURL(tx); }
        });
        let linkT;
        box.addEventListener('input', e => {
          if (!e.target.matches('[data-f=url]')) return;
          clearTimeout(linkT); linkT = setTimeout(() => {
            const pv = box.querySelector('[data-linkprev]'); let u = e.target.value.trim();
            if (!u) { pv.hidden = true; return; }
            if (!/^https?:\/\//i.test(u)) u = 'https://' + u; u = imageURL(u.replace(/^http:/i, 'https:'));
            const im = new Image(); pv.hidden = false; pv.textContent = 'Checking the link…';
            im.onload = () => { pv.innerHTML = ''; pv.appendChild(im); };
            im.onerror = () => { pv.textContent = store.kind === 'demo' ? 'The preview can’t load pictures from other websites, so this can’t be checked here. It will still be added.' : 'That link didn’t load as a picture. Check that it opens the picture itself, and that it’s shared publicly.'; };
            im.alt = ''; im.src = u;
          }, 400);
        });
      }
    });
    return dlg;
  }
  // Drag pictures from the computer straight into a section.
  document.addEventListener('dragover', e => { const t = e.target.closest && e.target.closest('.rich[contenteditable="true"]'); if (t && [...(e.dataTransfer.types || [])].includes('Files')) { e.preventDefault(); t.classList.add('drop-over'); } });
  document.addEventListener('dragleave', e => { const t = e.target.closest && e.target.closest('.rich[contenteditable="true"]'); if (t) t.classList.remove('drop-over'); });
  document.addEventListener('drop', e => {
    const t = e.target.closest && e.target.closest('.rich[contenteditable="true"]'); if (!t) return;
    t.classList.remove('drop-over');
    const files = [...(e.dataTransfer.files || [])].filter(f => f.type.startsWith('image/'));
    if (!files.length) {
      const u = (e.dataTransfer.getData('text/uri-list') || '').split('\n')[0].trim();
      if (u && isImageURL(u)) { e.preventDefault(); insertPicture(t, null, imageURL(u), '', 'm'); }
      return;
    }
    e.preventDefault();
    let range = null;
    if (document.caretRangeFromPoint) range = document.caretRangeFromPoint(e.clientX, e.clientY);
    else if (document.caretPositionFromPoint) { const pos = document.caretPositionFromPoint(e.clientX, e.clientY); if (pos) { range = document.createRange(); range.setStart(pos.offsetNode, pos.offset); range.collapse(true); } }
    addPictures(t, files, range);
  });
  // Click a picture while editing: a size slider, own line or in line, description, remove.
  function pictureWidth(im, t) {
    const w = +im.getAttribute('data-w'); if (w) return w;
    const box = t.getBoundingClientRect().width || 1;
    return Math.max(10, Math.min(100, Math.round(im.getBoundingClientRect().width / box * 20) * 5));
  }
  document.addEventListener('click', e => {
    const im = e.target.closest && e.target.closest('.rich[contenteditable="true"] img'); if (!im) return;
    const t = im.closest('.rich');
    document.querySelectorAll('.rich img.picked').forEach(x => x.classList.remove('picked')); im.classList.add('picked');
    const save = () => t.dispatchEvent(new Event('input', { bubbles: true }));
    const done = () => { im.classList.remove('picked'); save(); };
    const w0 = pictureWidth(im, t), inl = im.getAttribute('data-inline') === '1';
    setTimeout(() => {
      openPop(im, `<div class="pop-label">Picture</div>
        <div class="pic-pop">
          <label class="pic-slider"><span>Size</span><input type="range" min="10" max="100" step="5" value="${w0}" data-picw aria-label="Picture size, percent of the section width"><output data-picout>${w0}%</output></label>
          <div class="seg" role="group" aria-label="Size presets">${[[25, 'Small'], [50, 'Medium'], [100, 'Full width']].map(([v, l]) => `<button type="button" data-picq="${v}" aria-pressed="${w0 === v}">${l}</button>`).join('')}</div>
          <div class="seg" role="group" aria-label="Placement">${[['0', 'Own line'], ['1', 'In line with text']].map(([v, l]) => `<button type="button" data-picl="${v}" aria-pressed="${inl === (v === '1')}">${l}</button>`).join('')}</div>
        </div>
        <hr><button class="item" data-pop="alt">${im.alt ? 'Edit description' : 'Add a description'}</button>
        <button class="item" data-pop="del" style="color:var(--ui-danger)">Remove picture</button>`, act => {
        if (act === 'del') { im.remove(); done(); toast('Picture removed'); }
        else if (act === 'alt') {
          openDialog('Describe this picture', `<p class="look-help" style="margin-top:0">Screen readers read this aloud. Say what the picture shows and why it matters, in a sentence.</p><div class="field"><label for="pic-alt2">Description</label><input id="pic-alt2" type="text" data-f="alt" value="${esc(im.alt)}"></div>`, 'Save', box => { im.alt = box.querySelector('[data-f=alt]').value.trim(); done(); });
        }
      });
      const pop = popEl; if (!pop) return;
      const setW = v => { v = Math.max(10, Math.min(100, Math.round(v / 5) * 5)); im.setAttribute('data-w', v); im.removeAttribute('data-size'); pop.querySelector('[data-picw]').value = v; pop.querySelector('[data-picout]').textContent = v + '%'; pop.querySelectorAll('[data-picq]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.picq === v))); };
      pop.addEventListener('input', ev => { if (ev.target.matches('[data-picw]')) setW(+ev.target.value); });
      pop.addEventListener('change', ev => { if (ev.target.matches('[data-picw]')) save(); });
      pop.addEventListener('click', ev => {
        const q = ev.target.closest('[data-picq]'); if (q) { setW(+q.dataset.picq); save(); return; }
        const l = ev.target.closest('[data-picl]'); if (l) {
          if (l.dataset.picl === '1') im.setAttribute('data-inline', '1'); else im.removeAttribute('data-inline');
          pop.querySelectorAll('[data-picl]').forEach(b => b.setAttribute('aria-pressed', String(b === l))); save();
        }
      });
    }, 0);
  });

  /* formatting bar for the focused section */
  let fbar = null;
  // Positions the formatting toolbar above the focused section.
  function placeFormatBar() {
    const el = document.activeElement;
    if (!el || !el.matches || !el.matches('.rich[contenteditable="true"]')) { if (fbar) fbar.hidden = true; return; }
    if (!fbar) {
      fbar = document.createElement('div'); fbar.className = 'formatbar'; fbar.setAttribute('role', 'toolbar'); fbar.setAttribute('aria-label', 'Formatting');
      fbar.innerHTML = `<button data-cmd="bold" title="Bold (Ctrl+B)"><b>B</b></button><button data-cmd="italic" title="Italic (Ctrl+I)"><i>I</i></button><button data-cmd="underline" title="Underline"><u>U</u></button>
        <button data-cmd="mark" title="Highlight">H</button><button data-cmd="size" title="Text size" aria-haspopup="menu" class="fb-size">A<small>A</small> Size</button><span class="sep"></span>
        <button data-cmd="insertUnorderedList" title="Bulleted list">• List</button><button data-cmd="insertOrderedList" title="Numbered list">1. List</button>
        <span class="sep"></span><button data-cmd="link" title="Link">Link</button><button data-cmd="code" title="Code block">{ }</button><button data-cmd="icon" title="Insert an icon or emoji">☺ Icon</button><button data-cmd="image" title="Add a picture: upload, link, paste or drag it in">🖼 Picture</button><button data-cmd="removeFormat" title="Clear formatting">Clear</button>`;
      fbar.addEventListener('mousedown', e => e.preventDefault());
      fbar.addEventListener('click', e => {
        const b = e.target.closest('[data-cmd]'); if (!b) return; const cmd = b.dataset.cmd;
        if (cmd === 'icon') {
          const sel = window.getSelection(); const range = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
          const secId = fbar.dataset.sec;
          iconPicker({ title: 'Insert an icon', onPick: ref => {
            const target = document.querySelector('.rich[contenteditable="true"][data-sec="' + secId + '"]'); if (!target || !ref) return;
            target.focus();
            let r = range && target.contains(range.startContainer) ? range : null;
            if (!r) { r = document.createRange(); const last = target.lastElementChild && /^(P|LI|H3)$/.test(target.lastElementChild.tagName) ? target.lastElementChild : target; r.selectNodeContents(last); r.collapse(false); }
            r.deleteContents();
            const space = document.createTextNode('\u00a0');
            let node;
            if (ref[0] === 'e') node = document.createTextNode(ref.slice(2));
            else { node = document.createElement('i'); node.setAttribute('data-icon', ref); node.setAttribute('contenteditable', 'false'); node.innerHTML = iconHTML(ref); }
            r.insertNode(space); r.insertNode(node);
            const after = document.createRange(); after.setStartAfter(space); after.collapse(true);
            const sl = window.getSelection(); sl.removeAllRanges(); sl.addRange(after);
            target.dispatchEvent(new Event('input', { bubbles: true }));
          } });
          return;
        }
        if (cmd === 'size') {
          const target = document.querySelector('.rich[contenteditable="true"][data-sec="' + (fbar.dataset.sec || '') + '"]'); if (!target) return;
          const range = saveRange(target);
          setTimeout(() => openPop(b, `<div class="pop-label">Text size</div>${FS_SIZES.map(([v, l]) => `<button class="item fs-opt" data-pop="${v}"><span class="fs-demo" ${v !== 'normal' ? `data-fs="${v}"` : ''}>${l}</span></button>`).join('')}<p class="pop-hint">Select words first, or the whole line you’re on changes.</p>`, v => { applyTextSize(target, range, v); }), 0); // after this click, so it isn't closed by it
          return;
        }
        if (cmd === 'image') {
          const target = document.querySelector('.rich[contenteditable="true"][data-sec="' + (fbar.dataset.sec || '') + '"]'); if (!target) return;
          pictureDialog(target, saveRange(target)); return;
        }
        if (cmd === 'link') {
          const sel = window.getSelection(); const range = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
          openDialog('Add a link', `<label class="field"><span>Web address</span><input type="text" data-f="url" placeholder="https://"></label><label class="field"><span>Text to show (optional)</span><input type="text" data-f="text" value="${esc(sel.toString())}"></label>`, 'Add link', box => {
            let url = box.querySelector('[data-f=url]').value.trim(); if (!url) return false; if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
            const text = box.querySelector('[data-f=text]').value.trim() || url;
            const target = document.querySelector('.rich[contenteditable="true"][data-sec="' + (fbar.dataset.sec || '') + '"]');
            if (target) { target.focus(); if (range) { sel.removeAllRanges(); sel.addRange(range); } document.execCommand('insertHTML', false, `<a href="${esc(url)}">${esc(text)}</a>`); target.dispatchEvent(new Event('input', { bubbles: true })); }
          });
          return;
        }
        if (cmd === 'mark') { const s = window.getSelection().toString(); if (s) document.execCommand('insertHTML', false, `<mark>${esc(s)}</mark>`); }
        else if (cmd === 'code') { const s = window.getSelection().toString(); document.execCommand('insertHTML', false, `<pre><code>${esc(s || '# code')}</code></pre><p><br></p>`); }
        else document.execCommand(cmd, false, null);
        document.activeElement.dispatchEvent(new Event('input', { bubbles: true }));
      });
      document.body.appendChild(fbar);
    }
    fbar.dataset.sec = el.dataset.sec;
    fbar.hidden = false; const r = el.getBoundingClientRect();
    fbar.style.left = Math.max(8, Math.min(r.left, innerWidth - fbar.offsetWidth - 8)) + 'px';
    fbar.style.top = Math.max(8, r.top - fbar.offsetHeight - 8) + 'px';
  }
  document.addEventListener('focusin', placeFormatBar);
  document.addEventListener('focusout', () => setTimeout(placeFormatBar, 0));
  document.addEventListener('scroll', placeFormatBar, true);

  /* ---------------- sign-in (cloud) ---------------- */
  function renderSignIn(msg) {
    if (store.kind === 'drive') {
      root.innerHTML = `<div class="empty" style="margin-top:14vh"><div class="brand" style="justify-content:center;margin-bottom:14px"><span class="brand-mark">${ICON.mark}</span><span>Classbook</span></div>
        <h2>Teacher sign-in</h2><p>Sign in with your school Google account. Your courses are kept in a Classbook folder in your Google Drive. Students don’t sign in; they use the link you share.</p>
        <p style="margin-top:16px"><button class="btn primary" data-act="drive-signin">Sign in with Google</button></p>
        <p data-msg style="margin-top:14px">${esc(msg || '')}</p>
        <p class="look-help" style="max-width:520px;margin:18px auto 0">Classbook asks only to see and change the files it makes itself, never the rest of your Drive.</p></div>`;
      return;
    }
    root.innerHTML = `<div class="empty" style="margin-top:14vh"><div class="brand" style="justify-content:center;margin-bottom:14px"><span class="brand-mark">${ICON.mark}</span><span>Classbook</span></div>
      <h2>Teacher sign-in</h2><p>We’ll email you a sign-in link. Students don’t sign in; they use the link you share.</p>
      <form data-signin style="display:flex;gap:8px;justify-content:center;margin-top:16px"><input type="email" required placeholder="you@school.org" aria-label="Email" style="border:1px solid var(--ui-line);border-radius:9px;padding:8px 10px;min-width:240px"><button class="btn primary">Email me a link</button></form>
      <p data-msg style="margin-top:14px">${esc(msg || '')}</p></div>`;
    root.querySelector('[data-signin]').addEventListener('submit', async e => {
      e.preventDefault(); const em = e.target.querySelector('input').value.trim(); const m = root.querySelector('[data-msg]');
      try { await store.signIn(em); m.textContent = 'Check your email for the sign-in link. You can close this tab.'; }
      catch (err) { m.textContent = /not allowed|signups/i.test(err.message) ? 'That email isn’t set up as a teacher yet. Ask your Classbook admin to invite you.' : 'Couldn’t send the link: ' + err.message; }
    });
  }

  /* ---------------- render + boot ---------------- */
  function render() {
    closePop();
    state.courses.forEach(c => registerLogos(c.logos));
    if (state.shareToken) {
      if (state.sharedError) { root.innerHTML = `<div class="empty"><h2>This link isn’t working</h2><p>${esc(state.sharedError)}</p></div>`; return; }
      if (!state.shared) { root.innerHTML = '<div class="empty">Loading…</div>'; return; }
      renderStudentPage(state.shared, { preview: false }); return;
    }
    document.body.removeAttribute('style');
    if (store.kind !== 'demo' && !state.user) { renderSignIn(); return; }
    const keep = document.querySelector('.look-panel .look-body'); const top = keep ? keep.scrollTop : 0;
    renderTeacher();
    if (state.panel && course()) {
      root.insertAdjacentHTML('beforeend', lookPanelHTML(course()));
      const b = root.querySelector('.look-panel .look-body'); if (b) b.scrollTop = top;
    }
    if (state.present) renderPresent();
    refreshTimerUI(); paintDrive();
  }

  // Student page: loads the shared course (by its link token) and renders it; re-checked every minute.
  async function loadShared() {
    try {
      const data = await store.loadShared(state.shareToken);
      if (!data) { state.sharedError = 'Ask your teacher for a new link. This one was turned off or replaced.'; }
      else state.shared = data;
    } catch (e) { state.sharedError = 'Couldn’t load the agenda: ' + e.message; }
    render();
  }

  // Starts the app: sign-in check, loads courses, picks the course and day, renders.
  async function boot() {
    const gas = window.CLASSBOOK_GAS;
    if (gas && gas.role === 'student' && !state.shareToken) {
      const list = gas.courses || [];
      if (list.length === 1) state.shareToken = list[0].id;
      else {
        root.innerHTML = `<div class="empty gas-pick"><h2>${list.length ? 'Choose your class' : 'Nothing to show yet'}</h2>${list.length ? `<div class="gas-list">${list.map(x => `<button class="btn" data-gaspick="${esc(x.id)}">${esc(x.title)}</button>`).join('')}</div>` : '<p>Your teacher hasn’t shared an agenda here yet. Check back soon.</p>'}</div>`;
        root.querySelectorAll('[data-gaspick]').forEach(b => b.addEventListener('click', () => { state.shareToken = b.dataset.gaspick; boot(); }));
        return;
      }
    }
    if (state.shareToken) {
      if (store.kind === 'demo') { state.sharedError = 'Student links work once Classbook is deployed.'; render(); return; }
      render(); await loadShared();
      setInterval(() => { if (document.visibilityState === 'visible') loadShared(); }, 60000);
      return;
    }
    try {
      const r = await store.init(); state.user = r.user;
      if (state.user) {
        state.courses = await store.listCourses();
        state.courses.forEach(c => { c.theme = c.theme || { preset: 'clean' }; sortDays(c); });
        const keep = state.courses.find(c => c.id === state.courseId);
        state.courseId = keep ? keep.id : (state.courses[0] || {}).id || null;
        const c = course(); state.dayId = c ? (currentDayOf(c.days) || {}).id : null;
      }
      if (store.kind === 'drive' && state.user && store.status().status === 'connect') setTimeout(() => toast('Connect to Google Drive to get your latest changes and keep syncing.', 'Connect', () => reconnectSync()), 400);
    } catch (e) { root.innerHTML = `<div class="empty"><h2>Classbook couldn’t start</h2><p>${esc(e.message)}</p><p>Check the settings in config.js (see the setup guide).</p></div>`; return; }
    render();
  }

  if (store.kind === 'drive') {
    store.on('status', () => paintDrive());
    // A newer version arrived from Drive (another computer, or a co-teacher): show it unless it's being edited right now.
    store.on('change', c => {
      if (dirty.has(c.id) || !state.user) return;
      c.theme = c.theme || { preset: 'clean' }; sortDays(c);
      const i = state.courses.findIndex(x => x.id === c.id); if (i >= 0) state.courses[i] = c; else state.courses.push(c);
      delete state.history[c.id];
      if (!state.courseId) state.courseId = c.id;
      if (state.courseId === c.id && !c.days.find(d => d.id === state.dayId)) state.dayId = (currentDayOf(c.days) || {}).id;
      const ae = document.activeElement; if (ae && ae.closest && ae.closest('[contenteditable],input,textarea,select,dialog')) return; // don't pull the page out from under someone typing
      render();
    });
  }
  window.Classbook = { onAuthChange(u) { state.user = u; boot(); } };
  boot();
})();
