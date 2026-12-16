/* Classbook: import agenda days from a Google Slides deck.
   Reads the deck through the Google Slides API with the teacher's own Google sign-in (read-only scope),
   then turns it into a course: units, days and sections. Nothing is stored at Google's end and no student data is involved.
   Two modes: parse() for agenda decks laid out like the AP Cybersecurity deck, parseSimple() for any other deck.
   The app compares each imported day with a fingerprint of what was imported last time (importSig), so
   re-importing a growing deck adds new days and updates changed ones without overwriting the teacher's edits. */
window.ClassbookGoogleSlides = (function () {
  const SCOPE = 'https://www.googleapis.com/auth/presentations.readonly';
  const TEXT = 'text(textElements(paragraphMarker(style(lineSpacing,spaceAbove,spaceBelow)),textRun(content,style(fontSize,fontFamily,bold))))';
  const ELEM = `shape(${TEXT}),table(rows,columns,tableColumns(columnWidth),tableRows(tableCells(${TEXT})))`;
  // Groups nest one level of page elements; deeper nesting is rare in agenda decks.
  const FIELDS = `title,slides(objectId,pageElements(${ELEM},elementGroup(children(${ELEM}))))`;

  /* ---------- reaching Google ---------- */
  function deckId(input) {
    const s = String(input || '').trim();
    const m = s.match(/\/presentation\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]{20,})/) || s.match(/^([a-zA-Z0-9_-]{25,})$/);
    return m ? m[1] : null;
  }
  const getToken = () => window.ClassbookGoogle.getToken(SCOPE);
  // Reads a deck through the Slides API (only the fields the importer needs).
  async function fetchDeck(id, token) {
    const r = await fetch(`https://slides.googleapis.com/v1/presentations/${encodeURIComponent(id)}?fields=${encodeURIComponent(FIELDS)}`, { headers: { Authorization: 'Bearer ' + token } });
    if (r.ok) return r.json();
    if (r.status === 401) { window.ClassbookGoogle.forget(SCOPE); throw new Error('Your Google sign-in expired. Try again.'); }
    if (r.status === 403) {
      let msg = ''; try { msg = ((await r.json()).error || {}).message || ''; } catch (e) { /* ignore */ }
      if (/has not been used|is disabled/i.test(msg)) throw new Error('The Google Slides API isn’t turned on for this Classbook’s Google Cloud project. See “Import from Google Slides” in the setup guide.');
      throw new Error('Google says this account can’t open that deck. Sign in with an account that can view it, or ask the owner to share it with you.');
    }
    if (r.status === 404) throw new Error('No deck found at that link. Check the link, and that it’s a Google Slides deck (not a PowerPoint file in Drive).');
    throw new Error('Google returned an error (' + r.status + '). Try again in a minute.');
  }

  /* ---------- reading the deck ---------- */
  const EMU_PT = 12700;
  // Slides text → paragraphs with bullet/indent info.
  function paragraphs(textObj) {
    const out = []; let cur = null;
    ((textObj || {}).textElements || []).forEach(te => {
      if (te.paragraphMarker) {
        const ps = te.paragraphMarker.style || {};
        cur = { text: '', size: 0, runs: [], ls: ps.lineSpacing || 100, sa: (ps.spaceAbove || {}).magnitude || 0, sb: (ps.spaceBelow || {}).magnitude || 0 }; out.push(cur); return;
      }
      if (!te.textRun) return;
      if (!cur) { cur = { text: '', size: 0, runs: [], ls: 100, sa: 0, sb: 0 }; out.push(cur); }
      const c = te.textRun.content || ''; const st = te.textRun.style || {}; cur.text += c;
      const fs = ((st.fontSize) || {}).magnitude;
      if (fs && (c.trim() || !cur.size)) cur.size = Math.max(cur.size, fs);
      cur.runs.push({ t: c.replace(/\n$/, '').replace(/\u000b/g, '\n'), size: fs, font: st.fontFamily, bold: st.bold });
    });
    return out.map(p => ({ text: p.text.replace(/\n$/, '').replace(/\u000b/g, ' ').trim(), size: p.size || 18, runs: p.runs, ls: p.ls, sa: p.sa, sb: p.sb }));
  }
  // Slides text → plain text.
  function plain(textObj) { return paragraphs(textObj).map(p => p.text).join('\n').trim(); }
  // Works out where each paragraph sits so content lines can be matched to the label beside them.
  // In a browser it lays the cell out for real (same width, sizes, fonts and spacing) and measures;
  // elsewhere it estimates from text length.
  let measurer = null;
  // Measures where each paragraph sits on the slide, using the browser to wrap text at the box's real width.
  function layout(paras, width) {
    if (typeof document !== 'undefined' && document.body) {
      if (!measurer) { measurer = document.createElement('div'); measurer.setAttribute('aria-hidden', 'true'); measurer.style.cssText = 'position:absolute;left:-10000px;top:0;visibility:hidden;contain:layout'; }
      document.body.appendChild(measurer);
      measurer.innerHTML = ''; const box = document.createElement('div');
      box.style.cssText = `width:${width}pt;font-family:Arial,'Liberation Sans',Helvetica,sans-serif;font-size:18pt;white-space:pre-wrap;overflow-wrap:break-word;color:#000`;
      paras.forEach(p => {
        const el = document.createElement('div');
        el.style.cssText = `padding:${p.sa || 0}pt 0 ${p.sb || 0}pt;line-height:${1.15 * (p.ls || 100) / 100};font-size:${p.size}pt;min-height:${1.15 * p.size * (p.ls || 100) / 100}pt`;
        (p.runs && p.runs.length ? p.runs : [{ t: p.text }]).forEach(r => { const sp = document.createElement('span'); sp.textContent = r.t; if (r.size) sp.style.fontSize = r.size + 'pt'; if (r.font) sp.style.fontFamily = `'${String(r.font).replace(/'/g, '')}',Arial,sans-serif`; if (r.bold) sp.style.fontWeight = '700'; el.appendChild(sp); });
        box.appendChild(el);
      });
      measurer.appendChild(box);
      const top = box.getBoundingClientRect().top, PT = 0.75; // px → pt
      const out = paras.map((p, i) => ({ text: p.text, y: (box.children[i].getBoundingClientRect().top - top) * PT + (p.sa || 0), size: p.size }));
      measurer.remove(); return out;
    }
    let y = 0;
    return paras.map(p => {
      const perLine = Math.max(4, width / (0.52 * p.size));
      const lines = p.text ? Math.max(1, Math.ceil(p.text.length / perLine)) : 1;
      const out = { text: p.text, y, size: p.size }; y += lines * p.size * 1.2; return out;
    });
  }
  // Matches content paragraphs to the labels beside them. Order is kept (text never jumps above an earlier label),
  // each section's first line should sit close to its label, and leaving a label empty costs extra, so when wrapped
  // text pushes lines down, a lower label still gets its own text instead of losing it to the one above.
  function align(labels, contents) {
    const n = labels.length, m = contents.length; if (!n || !m) return contents.map(() => 0);
    const EMPTY = 34; // cost of a label with no text, in points (about one line at 24 pt)
    // Text usually starts level with or a little below its label, so starting above it counts double.
    const start = (j, k) => { const d = contents[j].y - labels[k].y; return d >= 0 ? d : -2 * d; };
    const f = Array.from({ length: m }, () => new Array(n).fill(Infinity)), from = Array.from({ length: m }, () => new Array(n).fill(-1));
    for (let k = 0; k < n; k++) f[0][k] = EMPTY * k + start(0, k);
    for (let j = 1; j < m; j++) for (let k = 0; k < n; k++) {
      // same label continues: small cost if this line starts well below the next label (it probably belongs there)
      const nextY = k + 1 < n ? labels[k + 1].y : Infinity;
      let best = f[j - 1][k] + (contents[j].y > nextY + 6 ? (contents[j].y - nextY) * 0.5 : 0), arg = k;
      for (let p = 0; p < k; p++) { const c = f[j - 1][p] + EMPTY * (k - p - 1) + start(j, k); if (c < best) { best = c; arg = p; } }
      f[j][k] = best; from[j][k] = arg;
    }
    let k = 0, bestEnd = Infinity;
    for (let q = 0; q < n; q++) { const c = f[m - 1][q] + EMPTY * (n - 1 - q); if (c < bestEnd) { bestEnd = c; k = q; } }
    const out = new Array(m);
    for (let j = m - 1; j >= 0; j--) { out[j] = k; k = from[j][k]; }
    return out;
  }
  const OPEN = { exit: false, content_obj: false, lang_obj: false, activity: false };
  // Guesses a section type from its label (Do Now, Today, Objective, Assessment, Notebook…).
  function typeFor(label) {
    const l = label.toLowerCase();
    if (l.startsWith('do now')) return 'donow';
    if (l.startsWith('nb')) return 'nb';
    if (l.includes('exit')) return 'exit';
    if (/\b(assessment|quiz|test|exam)\b/.test(l)) return 'assessment';
    if (l.includes('content objective')) return 'content_obj';
    if (l.includes('language objective')) return 'lang_obj';
    if (l.includes('reminder')) return 'reminder';
    if (l.includes('looking forward')) return 'forward';
    if (l.includes('reading') || l === 'read' || l === 'jm' || l === 'juicemind') return 'readings';
    if (l.includes('kahoot')) return 'activity';
    if (l.startsWith('today') || l.includes('complete today')) return 'today';
    return 'custom';
  }
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const html = lines => lines.map(l => '<p>' + esc(l) + '</p>').join('');
  const pad = n => String(n).padStart(2, '0');
  // Flattens grouped page elements.
  function flat(els) { const out = []; (els || []).forEach(pe => { if (pe.elementGroup) out.push(...flat(pe.elementGroup.children)); else out.push(pe); }); return out; }

  // An agenda slide has a table with section labels on the left and a footer like
  // "Agenda - U3 Securing Networks   AP Cybersecurity   12/11/2026   AB".
  function parse(pres) {
    const days = [], units = {}, unitOrder = []; let courseTitle = '', initials = '', skipped = 0, attached = 0;
    (pres.slides || []).forEach((slide, i) => {
      let footer = null, table = null; const texts = [];
      flat(slide.pageElements).forEach(pe => {
        if (pe.table && !table) table = pe.table;
        if (pe.shape && pe.shape.text) { const s = plain(pe.shape.text); if (s) { texts.push(s); if (/^Agenda\s*-/i.test(s)) footer = s; } }
      });
      const m = footer && footer.match(/(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})\b/);
      if (footer && m && table && (table.columns || 0) >= 2) {
        const year = m[3].length === 2 ? '20' + m[3] : m[3];
        const date = `${year}-${pad(m[1])}-${pad(m[2])}`;
        const before = footer.slice(0, m.index).replace(/^Agenda\s*-\s*/i, '');
        const parts = before.split(/\t|\s{2,}| - /).map(x => x.trim()).filter(Boolean);
        const unitText = parts[0] || 'Unit';
        if (parts[1]) courseTitle = courseTitle || parts[parts.length - 1];
        const after = footer.slice(m.index + m[0].length).trim().split(/\s+/);
        if (after[0]) initials = initials || after[0];
        const um = unitText.match(/^(U\d+|Unit\s*\d+)\s*-?\s*(.*)$/i);
        const code = um ? um[1].replace(/Unit\s*/i, 'U').toUpperCase() : 'U?';
        const utitle = um ? (um[2] || '') : unitText;
        if (!units[code]) { units[code] = {}; unitOrder.push(code); }
        units[code][utitle] = (units[code][utitle] || 0) + 1;

        const row = (table.tableRows || [])[0] || {}; const cells = row.tableCells || [];
        const widths = (table.tableColumns || []).map(c => (((c.columnWidth || {}).magnitude) || 0) / EMU_PT);
        const labels = layout(paragraphs((cells[0] || {}).text), (widths[0] || 126) - 14).filter(p => p.text);
        const contents = layout(paragraphs((cells[1] || {}).text), (widths[1] || 478) - 14).filter(p => p.text);
        labels.forEach(l => { l.text = l.text.replace(/^[^\p{L}\p{N}]+/u, '').trim(); }); // a leading icon (emoji) isn't part of the name
        const secs = labels.map((l, k) => { const type = typeFor(l.text); return { id: `s${i}_${k}`, type, label: l.text, lines: [], open: OPEN[type] !== false, audience: 'all', carry: type === 'content_obj' || type === 'lang_obj' }; });
        align(labels, contents).forEach((k, j) => { if (secs[k]) secs[k].lines.push(contents[j].text); });
        // Extra rows (some decks use one row per section) become sections of their own.
        (table.tableRows || []).slice(1).forEach((r, k) => {
          const c = r.tableCells || []; const label = plain((c[0] || {}).text).replace(/^[^\p{L}\p{N}]+/u, '').trim(), body = plain((c[1] || {}).text);
          if (label) { const type = typeFor(label); secs.push({ id: `r${i}_${k}`, type, label, lines: body ? body.split('\n').filter(x => x.trim()) : [], open: OPEN[type] !== false, audience: 'all', carry: type === 'content_obj' || type === 'lang_obj' }); }
        });
        days.push({ id: 'd' + i, unitCode: code, date, status: 'published', publishAt: null, now: null,
          sections: secs.map(s => ({ id: s.id, type: s.type, label: s.label, html: html(s.lines), open: s.open, audience: s.audience, carry: s.carry })) });
      } else if (days.length && texts.length && !(texts.length === 1 && texts[0].length < 20)) {
        const title = texts[0].split('\n')[0];
        const body = texts.join('\n').split('\n').slice(1).filter(x => x.trim());
        const label = /^exit ticket/i.test(title) ? 'Exit Ticket' : /^do now/i.test(title) ? 'Do Now Prompt' : 'Activity';
        days[days.length - 1].sections.push({ id: 'x' + i, type: 'activity', label, html: '<h3>' + esc(title) + '</h3>' + html(body), open: false, audience: 'all', carry: false });
        attached++;
      } else if (i > 0) skipped++;
    });
    const unitList = unitOrder.sort((a, b) => (parseInt(a.slice(1), 10) || 0) - (parseInt(b.slice(1), 10) || 0)).map(code => {
      let best = '', n = -1; Object.keys(units[code]).forEach(t => { if (units[code][t] > n && t) { best = t; n = units[code][t]; } });
      return { id: 'u-' + code.toLowerCase().replace('?', 'x'), code, title: best || (code === 'U?' ? 'Imported' : 'Unit ' + code.slice(1)) };
    });
    days.forEach(d => { d.unitId = 'u-' + d.unitCode.toLowerCase().replace('?', 'x'); delete d.unitCode; });
    days.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    return { course: { title: courseTitle || pres.title || 'Imported course', subtitle: '', initials, blocks: '', theme: { preset: 'clean', accent: null, density: 'roomy' }, units: unitList, days },
      found: days.length, attached, skipped, slides: (pres.slides || []).length, deckTitle: pres.title || '' };
  }

  // For decks with a different layout: each slide with text becomes one school day, starting on a chosen date.
  // Table rows become sections (left cell = label); other text boxes become sections labelled by their first line.
  function parseSimple(pres, startDate) {
    const out = []; let d = new Date(startDate + 'T12:00:00');
    const nextSchoolDay = () => { while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1); const s = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; d.setDate(d.getDate() + 1); return s; };
    (pres.slides || []).forEach((slide, i) => {
      const secs = [];
      flat(slide.pageElements).forEach((pe, k) => {
        if (pe.table) (pe.table.tableRows || []).forEach((r, j) => {
          const c = r.tableCells || []; const label = plain((c[0] || {}).text), body = c.slice(1).map(x => plain(x.text)).filter(Boolean).join('\n');
          if (label || body) { const type = typeFor(label || ''); secs.push({ id: `t${i}_${k}_${j}`, type, label: label || 'Notes', html: html(body.split('\n').filter(x => x.trim())), open: OPEN[type] !== false, audience: 'all', carry: false }); }
        });
        else if (pe.shape && pe.shape.text) {
          const lines = plain(pe.shape.text).split('\n').filter(x => x.trim()); if (!lines.length) return;
          const first = lines[0]; const titled = first.length <= 40 && lines.length > 1;
          const label = titled ? first : secs.length ? 'Notes' : first.length <= 40 ? first : 'Agenda';
          const body = titled ? lines.slice(1) : (secs.length || first.length > 40 ? lines : lines.slice(1));
          const type = typeFor(label); secs.push({ id: `b${i}_${k}`, type, label, html: html(body), open: OPEN[type] !== false, audience: 'all', carry: false });
        }
      });
      if (secs.length) out.push({ id: 'd' + i, unitId: 'u-imported', date: nextSchoolDay(), status: 'published', publishAt: null, now: null, sections: secs });
    });
    return { course: { title: pres.title || 'Imported course', subtitle: '', initials: '', blocks: '', theme: { preset: 'clean', accent: null, density: 'roomy' }, units: [{ id: 'u-imported', code: 'U1', title: 'Imported' }], days: out },
      found: out.length, attached: 0, skipped: (pres.slides || []).length - out.length, slides: (pres.slides || []).length, deckTitle: pres.title || '' };
  }

  return { deckId, getToken, preload: () => window.ClassbookGoogle.preload(), fetchDeck, parse, parseSimple, FIELDS, SCOPE };
})();
