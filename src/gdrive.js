/* Classbook: Google Drive backups and exports.
   Uses the "drive.file" permission: Classbook can only see and change files it created itself, never the rest of
   the teacher's Drive. Everything goes in one "Classbook" folder: a backup file per course (Drive keeps its earlier
   versions), plus any Google Docs and Sheets exported from the app.
   In the offline preview there is no Google, so a stand-in keeps "Drive" in this tab's memory to show how it works. */
window.ClassbookDrive = (function () {
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const API = 'https://www.googleapis.com/drive/v3', UP = 'https://www.googleapis.com/upload/drive/v3';
  const FOLDER = 'application/vnd.google-apps.folder';
  const G = () => window.ClassbookGoogle;

  // The real Drive client (used when a Google client ID is configured).
  function real() {
    let folderId = null;
    // Drive API request with the teacher's token; maps errors to plain messages (reconnect, API off, Drive full).
    async function call(url, opts = {}, interactive) {
      const token = interactive ? await G().getToken(SCOPE) : G().tokenNow(SCOPE);
      if (!token) { const e = new Error('Google Drive needs you to reconnect.'); e.code = 'reconnect'; throw e; }
      const r = await fetch(url, Object.assign({}, opts, { headers: Object.assign({ Authorization: 'Bearer ' + token }, opts.headers || {}) }));
      if (r.ok) return r.status === 204 ? null : (opts.raw ? r.text() : r.json());
      let msg = ''; try { msg = ((await r.json()).error || {}).message || ''; } catch (e) { /* not JSON */ }
      if (r.status === 401) { G().forget(SCOPE); const e = new Error('Google Drive needs you to reconnect.'); e.code = 'reconnect'; throw e; }
      if (r.status === 403 && /has not been used|is disabled/i.test(msg)) throw new Error('The Google Drive API isn’t turned on for this Classbook’s Google Cloud project. See “Google Drive backup” in the setup guide.');
      if (r.status === 403 && /storage quota|quota/i.test(msg)) throw new Error('Your Google Drive is full, so the backup couldn’t be saved.');
      if (r.status === 404) { const e = new Error('That file is no longer in your Drive.'); e.code = 'missing'; throw e; }
      throw new Error('Google Drive returned an error (' + r.status + (msg ? ': ' + msg : '') + ').');
    }
    const q = s => encodeURIComponent(s);
    // Builds a multipart/related upload body (JSON metadata + file content).
    function multipart(meta, body, type) {
      const b = 'cb' + Math.random().toString(36).slice(2);
      return { headers: { 'Content-Type': 'multipart/related; boundary=' + b },
        body: `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: ${type}\r\n\r\n${body}\r\n--${b}--` };
    }
    // Finds or creates the 'Classbook' folder (tagged with appProperties so a renamed folder is still found).
    async function folder(interactive) {
      if (folderId) return folderId;
      const found = await call(`${API}/files?q=${q("mimeType='" + FOLDER + "' and appProperties has { key='classbook' and value='folder' } and trashed=false")}&fields=files(id)&spaces=drive`, {}, interactive);
      if (found.files && found.files.length) return (folderId = found.files[0].id);
      const made = await call(`${API}/files?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Classbook', mimeType: FOLDER, appProperties: { classbook: 'folder' } }) }, interactive);
      return (folderId = made.id);
    }
    return {
      kind: 'google',
      connect: () => G().getToken(SCOPE),
      connected: () => !!G().tokenNow(SCOPE),
      async folderUrl(interactive) { return 'https://drive.google.com/drive/folders/' + await folder(interactive); },
      // One file per course, found again by its course id even if this browser forgot it.
      async saveBackup(course, interactive) {
        const parent = await folder(interactive);
        const name = `${course.title || 'Course'} (Classbook backup).json`;
        const body = JSON.stringify(Object.assign({ classbookBackup: 1, savedAt: new Date().toISOString() }, course));
        const found = await call(`${API}/files?q=${q(`appProperties has { key='classbookCourse' and value='${String(course.id).replace(/'/g, '')}' } and trashed=false`)}&fields=files(id)&spaces=drive`, {}, interactive);
        const meta = { name, mimeType: 'application/json', appProperties: { classbook: 'backup', classbookCourse: String(course.id) } };
        if (found.files && found.files.length) {
          const id = found.files[0].id; const m = multipart({ name }, body, 'application/json');
          await call(`${UP}/files/${id}?uploadType=multipart&fields=id`, { method: 'PATCH', headers: m.headers, body: m.body }, interactive);
          return id;
        }
        const m = multipart(Object.assign(meta, { parents: [parent] }), body, 'application/json');
        return (await call(`${UP}/files?uploadType=multipart&fields=id`, { method: 'POST', headers: m.headers, body: m.body }, interactive)).id;
      },
      async listBackups() {
        const r = await call(`${API}/files?q=${q("appProperties has { key='classbook' and value='backup' } and trashed=false")}&fields=files(id,name,modifiedTime,size,appProperties)&orderBy=modifiedTime desc&pageSize=100&spaces=drive`, {}, true);
        return (r.files || []).map(f => ({ id: f.id, name: f.name.replace(/ \(Classbook backup\)\.json$/, ''), modified: f.modifiedTime, size: +f.size || 0, courseId: (f.appProperties || {}).classbookCourse }));
      },
      async listVersions(fileId) {
        const r = await call(`${API}/files/${fileId}/revisions?fields=revisions(id,modifiedTime,size)&pageSize=200`, {}, true);
        return (r.revisions || []).map(v => ({ id: v.id, modified: v.modifiedTime, size: +v.size || 0 })).reverse();
      },
      async read(fileId, revId) {
        const text = await call(revId ? `${API}/files/${fileId}/revisions/${revId}?alt=media` : `${API}/files/${fileId}?alt=media`, { raw: true }, true);
        return JSON.parse(text);
      },
      // Exports: Drive converts uploaded HTML into a Google Doc and CSV into a Google Sheet.
      async createDoc(name, html) {
        const m = multipart({ name, mimeType: 'application/vnd.google-apps.document', parents: [await folder(true)] }, html, 'text/html; charset=UTF-8');
        return call(`${UP}/files?uploadType=multipart&fields=id,webViewLink`, { method: 'POST', headers: m.headers, body: m.body }, true);
      },
      // A Google Slides deck, one slide per day, laid out like an agenda deck (so it can be imported back).
      async createSlides(name, days, colors) {
        const made = await call(`${API}/files?fields=id,webViewLink`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.presentation', parents: [await folder(true)] }) }, true);
        const SL = 'https://slides.googleapis.com/v1/presentations/' + made.id;
        const pres = await call(`${SL}?fields=${q('slides.objectId,pageSize')}`, {}, true);
        const W = ((pres.pageSize || {}).width || {}).magnitude ? pres.pageSize.width.magnitude / 12700 : 720, H = ((pres.pageSize || {}).height || {}).magnitude ? pres.pageSize.height.magnitude / 12700 : 405;
        const reqs = slideRequests(days, colors, W, H);
        (pres.slides || []).forEach(sl => reqs[0].push({ deleteObject: { objectId: sl.objectId } })); // the blank slide every new deck starts with
        for (const chunk of reqs) if (chunk.length) await call(`${SL}:batchUpdate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ requests: chunk }) }, true);
        return made;
      },
      async createSheet(name, csv) {
        const m = multipart({ name, mimeType: 'application/vnd.google-apps.spreadsheet', parents: [await folder(true)] }, csv, 'text/csv; charset=UTF-8');
        return call(`${UP}/files?uploadType=multipart&fields=id,webViewLink`, { method: 'POST', headers: m.headers, body: m.body }, true);
      }
    };
  }

  /* Builds the Slides API requests for an agenda deck. days: [{ title, footer, rows: [{ label, text }] }].
     Returned in chunks of a few days, so no single request gets too large. */
  function slideRequests(days, c, W, H) {
    const rgb = hex => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || '') || [0, '000000']; const n = parseInt(m[1], 16); return { red: (n >> 16) / 255, green: ((n >> 8) & 255) / 255, blue: (n & 255) / 255 }; };
    const solid = hex => ({ solidFill: { color: { rgbColor: rgb(hex) } } });
    const pt = v => ({ magnitude: Math.round(v * 100) / 100, unit: 'PT' });
    const box = (pageObjectId, x, y, w, h) => ({ pageObjectId, size: { width: pt(w), height: pt(h) }, transform: { scaleX: 1, scaleY: 1, translateX: x, translateY: y, unit: 'PT' } });
    const text = (objectId, style, extra = {}) => ({ updateTextStyle: Object.assign({ objectId, textRange: { type: 'ALL' }, style, fields: Object.keys(style).join(',') }, extra) });
    const colorOf = hex => ({ opaqueColor: { rgbColor: rgb(hex) } });
    const LESSON = /\b(\d{1,2}\.\d{1,2}(?:\.\d{1,2})?)(?=[:\s)]|$)/g;
    const body = c.font || 'Arial', head = c.headFont || body, labelF = c.labelFont || body;
    const chunks = []; let cur = [];
    const M = Math.round(W * 0.045), tableW = W - 2 * M, labelW = Math.round(tableW * 0.24);
    days.forEach((d, i) => {
      const sid = 'cb_s' + i, tid = 'cb_t' + i, gid = 'cb_g' + i, fid = 'cb_f' + i, bid = 'cb_b' + i, uid = 'cb_u' + i;
      const chars = d.rows.reduce((n, r) => n + r.label.length + r.text.length, 0) + d.rows.length * 40;
      const size = chars > 1400 ? 9 : chars > 1050 ? 10 : chars > 800 ? 12 : chars > 560 ? 14 : chars > 360 ? 16 : 18;
      const titleH = H * 0.11, titleY = H * 0.035;
      cur.push(
        { createSlide: { objectId: sid, insertionIndex: i, slideLayoutReference: { predefinedLayout: 'BLANK' } } },
        { updatePageProperties: { objectId: sid, pageProperties: { pageBackgroundFill: solid(c.bg || c.surface) }, fields: 'pageBackgroundFill.solidFill.color' } },
        // Date heading with the accent bar under it, then the unit · course · blocks line, as on the agenda
        { createShape: { objectId: tid, shapeType: 'TEXT_BOX', elementProperties: box(sid, M - 7, titleY, tableW, titleH) } },
        { insertText: { objectId: tid, text: d.title } },
        text(tid, { fontSize: pt(Math.round(H * 0.075)), bold: true, fontFamily: head, foregroundColor: colorOf(c.ink) }),
        { createShape: { objectId: bid, shapeType: 'RECTANGLE', elementProperties: box(sid, M, titleY + titleH * 0.92, Math.max(24, W * 0.05), 3.5) } },
        { updateShapeProperties: { objectId: bid, shapeProperties: { shapeBackgroundFill: solid(c.accent || c.ink), outline: { propertyState: 'NOT_RENDERED' } }, fields: 'shapeBackgroundFill.solidFill.color,outline.propertyState' } }
      );
      if (d.subtitle) cur.push(
        { createShape: { objectId: uid, shapeType: 'TEXT_BOX', elementProperties: box(sid, M - 7, titleY + titleH + 4, tableW, H * 0.06) } },
        { insertText: { objectId: uid, text: d.subtitle } },
        text(uid, { fontSize: pt(Math.max(9, Math.round(H * 0.028))), bold: true, fontFamily: body, foregroundColor: colorOf(c.muted) }));
      if (d.rows.length) {
        const top = titleY + titleH + (d.subtitle ? H * 0.075 : H * 0.03);
        cur.push(
          { createTable: { objectId: gid, elementProperties: box(sid, M, top, tableW, Math.min(H * 0.66, d.rows.length * size * 2.2)), rows: d.rows.length, columns: 2 } },
          { updateTableColumnProperties: { objectId: gid, columnIndices: [0], tableColumnProperties: { columnWidth: pt(labelW) }, fields: 'columnWidth' } },
          { updateTableColumnProperties: { objectId: gid, columnIndices: [1], tableColumnProperties: { columnWidth: pt(tableW - labelW) }, fields: 'columnWidth' } },
          { updateTableCellProperties: { objectId: gid, tableRange: { location: { rowIndex: 0, columnIndex: 0 }, rowSpan: d.rows.length, columnSpan: 1 }, tableCellProperties: { tableCellBackgroundFill: solid(c.labelBg) }, fields: 'tableCellBackgroundFill.solidFill.color' } },
          { updateTableCellProperties: { objectId: gid, tableRange: { location: { rowIndex: 0, columnIndex: 1 }, rowSpan: d.rows.length, columnSpan: 1 }, tableCellProperties: { tableCellBackgroundFill: solid(c.surface) }, fields: 'tableCellBackgroundFill.solidFill.color' } },
          { updateTableBorderProperties: { objectId: gid, borderPosition: 'ALL', tableBorderProperties: { tableBorderFill: solid(c.line), weight: pt(1) }, fields: 'tableBorderFill.solidFill.color,weight' } },
          { updateTableBorderProperties: { objectId: gid, borderPosition: 'OUTER', tableBorderProperties: { tableBorderFill: solid(c.line), weight: pt(1) }, fields: 'tableBorderFill.solidFill.color,weight' } }
        );
        d.rows.forEach((r, k) => {
          // the section's color bar down the left edge, like the agenda
          if (r.color) cur.push({ updateTableBorderProperties: { objectId: gid, tableRange: { location: { rowIndex: k, columnIndex: 0 }, rowSpan: 1, columnSpan: 1 }, borderPosition: 'LEFT', tableBorderProperties: { tableBorderFill: solid(r.color), weight: pt(6) }, fields: 'tableBorderFill.solidFill.color,weight' } });
          const label = (r.icon ? r.icon + '  ' : '') + r.label;
          [[0, label, true, c.labelInk || c.ink, labelF], [1, r.text, false, c.ink, body]].forEach(([col, t, bold, color, family]) => {
            if (!t) return; // an empty cell has no text to style
            const cellLocation = { rowIndex: k, columnIndex: col };
            cur.push({ insertText: { objectId: gid, cellLocation, text: t } }, text(gid, { fontSize: pt(size), bold, fontFamily: family, foregroundColor: colorOf(color) }, { cellLocation }));
            if (col === 1 && c.lesson) { LESSON.lastIndex = 0; let m; while ((m = LESSON.exec(t))) cur.push(text(gid, { bold: true, foregroundColor: colorOf(c.lesson) }, { cellLocation, textRange: { type: 'FIXED_RANGE', startIndex: m.index, endIndex: m.index + m[0].length } })); }
          });
        });
      }
      cur.push(
        { createShape: { objectId: fid, shapeType: 'TEXT_BOX', elementProperties: box(sid, M - 7, H * 0.915, tableW, H * 0.06) } },
        { insertText: { objectId: fid, text: d.footer } },
        text(fid, { fontSize: pt(8), fontFamily: body, foregroundColor: colorOf(c.muted) })
      );
      if ((i + 1) % 8 === 0) { chunks.push(cur); cur = []; }
    });
    chunks.push(cur);
    return chunks;
  }

  // Preview stand-in: same calls, kept in memory for this tab only.
  function memory() {
    const files = {}; let n = 0;
    const later = v => new Promise(r => setTimeout(() => r(v), 120));
    return {
      kind: 'memory',
      connect: () => later('ok'), connected: () => true,
      async folderUrl() { return null; },
      async saveBackup(course) {
        let f = Object.values(files).find(x => x.courseId === course.id);
        if (!f) { f = files['f' + (++n)] = { id: 'f' + n, courseId: course.id, versions: [] }; }
        f.name = course.title || 'Course';
        f.versions.push({ id: 'v' + (++n), modified: new Date().toISOString(), data: JSON.stringify(course) });
        if (f.versions.length > 8) f.versions.shift();
        return later(f.id);
      },
      async listBackups() { return later(Object.values(files).map(f => { const v = f.versions[f.versions.length - 1]; return { id: f.id, name: f.name, modified: v.modified, size: v.data.length, courseId: f.courseId }; }).sort((a, b) => b.modified.localeCompare(a.modified))); },
      async listVersions(id) { return later(files[id].versions.map(v => ({ id: v.id, modified: v.modified, size: v.data.length })).reverse()); },
      async read(id, rev) { const f = files[id]; const v = rev ? f.versions.find(x => x.id === rev) : f.versions[f.versions.length - 1]; return later(JSON.parse(v.data)); },
      async createDoc() { throw new Error('preview'); }, async createSheet() { throw new Error('preview'); }, async createSlides() { throw new Error('preview'); }
    };
  }
  return { real, memory, SCOPE, slideRequests };
})();
