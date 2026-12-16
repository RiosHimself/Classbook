/* Classbook: free-form 16:9 slides (a section type), rendering and the editor.
   Coordinates live in a 1600 × 900 space; the page scales them with % and cqw (container query width) units,
   so the same slide looks right in the editor, the agenda, the student page and full-screen present mode.
   Elements: text boxes, rectangles, circles, lines and arrows, pictures and icons. */
(function () {
  window.ClassbookSlides = function create(deps) {
    const { esc, sanitize, iconHTML, iconPicker, FONTS, uid, toast, fontPicker } = deps;
    const W = 1600, H = 900;
    const SWATCHES = [['--ink', 'Theme text'], ['--muted', 'Theme muted'], ['--accent', 'Theme accent'], ['--surface', 'Theme panel'], ['--bg', 'Theme background'], ['--label-bg', 'Theme label'],
      ['#ffffff', 'White'], ['#111522', 'Black'], ['#e0445a', 'Red'], ['#ff7a45', 'Orange'], ['#f2b84b', 'Gold'], ['#ffd84d', 'Yellow'], ['#0f9d76', 'Green'], ['#14b8a6', 'Teal'], ['#2f5bea', 'Blue'], ['#8b5cf6', 'Purple'], ['#e6449a', 'Pink']];

    // Color value: a theme variable name ('--accent') or a literal color.
    const col = v => !v || v === 'none' ? 'transparent' : (v.startsWith('--') ? `var(${v})` : v);
    // Font choice → CSS font-family ('head', 'body' or a named font).
    const fontCSS = f => f === 'head' ? 'var(--head-font)' : f === 'body' || !f ? 'var(--body-font)' : (FONTS[f] || 'var(--body-font)');
    // Slide units → container-query width units, so slides scale with their box.
    const u = n => (n / 16).toFixed(3) + 'cqw';
    const clone = o => JSON.parse(JSON.stringify(o));

    // An empty slide.
    function blank() { return { bg: '--surface', els: [] }; }
    // A new slide with a title box.
    function starter(title) {
      return { bg: '--surface', els: [
        { id: uid('e'), t: 'text', x: 80, y: 60, w: 1440, h: 150, r: 0, text: `<p>${esc(title || 'Slide title')}</p>`, font: 'head', fs: 84, bold: true, color: '--ink', align: 'left', valign: 'middle', fill: 'none' },
        { id: uid('e'), t: 'text', x: 80, y: 250, w: 1440, h: 580, r: 0, text: '<p>Double-click to add your text.</p>', font: 'body', fs: 46, color: '--ink', align: 'left', valign: 'top', fill: 'none' }
      ] };
    }

    // Markup for one slide element (text box, shape, line/arrow, picture, icon), positioned in 1600×900 space.
    function elHTML(e, opts = {}) {
      const box = `left:${(e.x / 16).toFixed(3)}%;top:${(e.y / 9).toFixed(3)}%;width:${(e.w / 16).toFixed(3)}%;height:${(e.h / 9).toFixed(3)}%;${e.r ? `transform:rotate(${+e.r}deg);` : ''}`;
      const border = e.sw && e.stroke && e.stroke !== 'none' ? `border:${u(e.sw)} solid ${col(e.stroke)};` : '';
      const rad = e.radius ? `border-radius:${u(e.radius)};` : '';
      const id = opts.ids ? ` data-id="${e.id}"` : '';
      if (e.t === 'text') {
        const va = { top: 'flex-start', middle: 'center', bottom: 'flex-end' }[e.valign || 'top'];
        return `<div class="slide-el se-text"${id} style="${box}background:${col(e.fill)};${border}${rad}justify-content:${va};padding:${u(14)} ${u(18)};">
          <div class="slide-text"${opts.editing === e.id ? ' contenteditable="true"' : ''} style="font-family:${esc(fontCSS(e.font))};font-size:${u(e.fs || 40)};color:${col(e.color)};text-align:${e.align || 'left'};font-weight:${e.bold ? 700 : 400};font-style:${e.italic ? 'italic' : 'normal'}">${sanitize(e.text || '')}</div></div>`;
      }
      if (e.t === 'rect' || e.t === 'ellipse') {
        return `<div class="slide-el"${id} style="${box}background:${col(e.fill)};${border}${e.t === 'ellipse' ? 'border-radius:50%;' : rad}"></div>`;
      }
      if (e.t === 'line' || e.t === 'arrow') {
        const th = Math.max(1, e.sw || 6), c = col(e.stroke || '--ink');
        return `<div class="slide-el se-line"${id} style="${box}"><div class="ln" style="height:${u(th)};background:${c};${e.t === 'arrow' ? `margin-right:${u(th * 2.6)};` : ''}"></div>${e.t === 'arrow' ? `<div class="ah" style="border-left:${u(th * 3.2)} solid ${c};border-top:${u(th * 2.2)} solid transparent;border-bottom:${u(th * 2.2)} solid transparent"></div>` : ''}</div>`;
      }
      if (e.t === 'image') {
        const safe = /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(e.src || '') ? e.src : '';
        return `<div class="slide-el se-img"${id} style="${box}${border}${rad}overflow:hidden">${safe ? `<img src="${safe}" alt="${esc(e.alt || '')}" style="object-fit:${e.fit === 'contain' ? 'contain' : 'cover'}">` : ''}</div>`;
      }
      if (e.t === 'icon') {
        return `<div class="slide-el se-icon"${id} style="${box}color:${col(e.color || '--accent')};background:${col(e.fill)};${rad}">${iconHTML(e.icon)}</div>`;
      }
      return '';
    }
    // Renders a slide (read-only) for the agenda, student page and present mode.
    function render(slide, opts = {}) {
      slide = slide || blank();
      return `<div class="slide-frame${opts.cls ? ' ' + opts.cls : ''}" style="background:${col(slide.bg || '--surface')}"${opts.attrs || ''}>${(slide.els || []).map(e => elHTML(e, opts)).join('')}${opts.extra || ''}</div>`;
    }
    const hasContent = slide => !!(slide && slide.els && slide.els.length);
    const textOf = slide => (slide && slide.els || []).filter(e => e.t === 'text').map(e => (e.text || '').replace(/<[^>]*>/g, ' ')).join(' ').replace(/\s+/g, ' ').trim();

    /* ---------------- editor ---------------- */
    function openEditor(slideIn, { title, themeStyle, lookClass, onSave }) {
      let slide = clone(slideIn || blank());
      let sel = null, editing = null, dirty = false, drawing = false;
      const past = [], future = [];
      const snap = () => { past.push(JSON.stringify(slide)); if (past.length > 100) past.shift(); future.length = 0; dirty = true; };
      const get = id => slide.els.find(e => e.id === id);

      const ov = document.createElement('div'); ov.className = 'se-overlay'; ov.setAttribute('style', themeStyle); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Slide editor');
      ov.innerHTML = `<header class="se-head"><h2>Slide: ${esc(title || '')}</h2>
          <div class="se-tools" role="toolbar" aria-label="Add to slide">
            <button data-add="text" title="Text box">T<span>Text</span></button><button data-add="rect" title="Rectangle">▭<span>Box</span></button>
            <button data-add="ellipse" title="Circle">◯<span>Circle</span></button><button data-add="line" title="Line">╱<span>Line</span></button>
            <button data-add="arrow" title="Arrow">➜<span>Arrow</span></button><button data-add="image" title="Image from your computer">🖼<span>Image</span></button>
            <button data-add="icon" title="Icon or logo">☺<span>Icon</span></button>
            <span class="se-sep"></span><button data-do="undo" title="Undo (Ctrl+Z)">↶<span>Undo</span></button><button data-do="redo" title="Redo (Ctrl+Shift+Z)">↷<span>Redo</span></button>
          </div>
          <div class="se-end"><button class="btn" data-do="cancel">Cancel</button><button class="btn primary" data-do="done">Done</button></div></header>
        <div class="se-main"><div class="se-area"><div class="se-stage themed ${lookClass}" style="${esc(themeStyle)}"></div></div><aside class="se-panel" aria-label="Properties"></aside></div>`;
      document.body.appendChild(ov);
      const stage = ov.querySelector('.se-stage'), panel = ov.querySelector('.se-panel'), area = ov.querySelector('.se-area');

      function fit() {
        const r = area.getBoundingClientRect(); const w = Math.max(320, Math.min(r.width - 48, (r.height - 48) * 16 / 9));
        stage.style.width = w + 'px';
      }
      function selBox(e) {
        if (!e) return '';
        const h = ['nw', 'ne', 'sw', 'se'].map(k => `<span class="se-h ${k}" data-h="${k}"></span>`).join('');
        return `<div class="se-sel" style="left:${e.x / 16}%;top:${e.y / 9}%;width:${e.w / 16}%;height:${e.h / 9}%;${e.r ? `transform:rotate(${e.r}deg);` : ''}">${editing ? '' : h}</div>`;
      }
      function drawCanvas() {
        drawing = true;
        try { stage.innerHTML = render(slide, { ids: true, editing, cls: 'se-frame', extra: selBox(get(sel)) }); } finally { drawing = false; }
        if (window.ClassbookSlidesDecorate) window.ClassbookSlidesDecorate(stage);
        if (editing) {
          const t = stage.querySelector(`[data-id="${editing}"] .slide-text`);
          if (t) {
            t.focus(); const r = document.createRange(); r.selectNodeContents(t);
            if (!/^(Double-click to (edit|add your text\.)|Slide title|Left column|Right column)$/.test(t.textContent.trim())) r.collapse(false);
            const s = window.getSelection(); s.removeAllRanges(); s.addRange(r); t.addEventListener('blur', () => finishText(t), { once: true });
          }
        }
      }
      // Keep whatever is typed in the open text box before any setting change redraws the slide.
      function saveEditing() {
        if (!editing) return; const e = get(editing); const t = stage.querySelector('[contenteditable="true"]');
        if (e && t) { const html = sanitize(t.innerHTML); if (html !== e.text) { past.push(JSON.stringify(slide)); future.length = 0; dirty = true; e.text = html; } }
      }
      function finishText(t) {
        const e = get(editing); if (!e) { editing = null; return; }
        const html = sanitize(t.innerHTML);
        if (html !== e.text) { snap(); e.text = html; }
        editing = null;
        // Redraw only the slide, not the side panel, so the control that was just clicked keeps working.
        if (!drawing) setTimeout(drawCanvas, 0);
      }
      const sw = (name, cur, allowNone) => `<div class="se-sw">${allowNone ? `<button data-set="${name}" data-v="none" aria-pressed="${!cur || cur === 'none'}" title="None" class="none">⃠</button>` : ''}${SWATCHES.map(([v, l]) => `<button data-set="${name}" data-v="${v}" aria-pressed="${cur === v}" title="${l}" style="background:${col(v)}"></button>`).join('')}<input type="color" data-setc="${name}" value="${/^#[0-9a-f]{6}$/i.test(cur || '') ? cur : '#2f5bea'}" title="Any color"></div>`;
      const num = (name, val, label, min, max, step = 1) => `<label class="se-num"><span>${label}</span><input type="number" data-num="${name}" value="${Math.round(val * 10) / 10}" min="${min}" max="${max}" step="${step}"></label>`;
      const segs = (name, cur, opts) => `<div class="seg wide">${opts.map(([v, l]) => `<button data-set="${name}" data-v="${v}" aria-pressed="${String(cur) === String(v)}">${l}</button>`).join('')}</div>`;
      function drawPanel() {
        const e = get(sel);
        if (!e) {
          panel.innerHTML = `<div class="look-group"><div class="look-label">Slide background</div>${sw('bg', slide.bg)}</div>
            <div class="look-group"><div class="look-label">Starting points</div><button class="btn small" data-do="tpl-title">Title and text</button> <button class="btn small" data-do="tpl-two">Two columns</button> <button class="btn small" data-do="clear">Clear slide</button></div>
            <p class="look-help">Add things with the buttons at the top. Double-click a text box (or click it once when it’s selected) to type. Drag to move, drag a corner to resize (hold Shift to keep the shape). Delete removes the selected item, Ctrl+D duplicates it, arrow keys nudge it.</p>`;
          return;
        }
        const names = { text: 'Text box', rect: 'Box', ellipse: 'Circle', line: 'Line', arrow: 'Arrow', image: 'Image', icon: 'Icon' };
        let html = `<div class="look-group"><div class="look-label">${names[e.t]}</div><div class="se-grid">${num('x', e.x, 'X', -800, 2400)}${num('y', e.y, 'Y', -450, 1350)}${num('w', e.w, 'Width', 8, 3200)}${num('h', e.h, 'Height', 4, 1800)}${num('r', e.r || 0, 'Rotate°', -360, 360)}</div></div>`;
        if (e.t === 'text') {
          html += `<div class="look-group"><div class="look-label">Text</div>
            ${fontPicker('data-sel="font"', e.font || 'body', [['head', 'Theme heading font', 'var(--head-font)'], ['body', 'Theme body font', 'var(--body-font)']])}
            <div class="se-row">${num('fs', e.fs || 40, 'Size', 8, 400)}<button class="btn small" data-do="fs-" title="Smaller">A−</button><button class="btn small" data-do="fs+" title="Bigger">A+</button>
              <button class="btn small" data-set="bold" data-v="${!e.bold}" aria-pressed="${!!e.bold}"><b>B</b></button><button class="btn small" data-set="italic" data-v="${!e.italic}" aria-pressed="${!!e.italic}"><i>I</i></button></div>
            ${segs('align', e.align || 'left', [['left', 'Left'], ['center', 'Center'], ['right', 'Right']])}
            ${segs('valign', e.valign || 'top', [['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']])}
            <div class="look-sub">Text color</div>${sw('color', e.color)}</div>`;
        }
        if (e.t === 'icon') html += `<div class="look-group"><div class="look-label">Icon</div><button class="btn small" data-do="icon">Change icon</button><div class="look-sub">Color (education icons)</div>${sw('color', e.color)}</div>`;
        if (e.t === 'image') html += `<div class="look-group"><div class="look-label">Image</div>${segs('fit', e.fit || 'cover', [['cover', 'Fill box'], ['contain', 'Fit inside']])}<button class="btn small" data-do="replace">Replace image</button>
          <label class="field" style="margin-top:10px"><span>Description for screen readers</span><input type="text" data-text="alt" value="${esc(e.alt || '')}"></label></div>`;
        if (e.t === 'line' || e.t === 'arrow') html += `<div class="look-group"><div class="look-label">Line</div>${num('sw', e.sw || 6, 'Thickness', 1, 60)}<div class="look-sub">Color</div>${sw('stroke', e.stroke || '--ink')}</div>`;
        if (['text', 'rect', 'ellipse', 'icon'].includes(e.t)) html += `<div class="look-group"><div class="look-label">Fill</div>${sw('fill', e.fill, true)}</div>`;
        if (['text', 'rect', 'ellipse', 'image'].includes(e.t)) html += `<div class="look-group"><div class="look-label">Border</div><div class="se-row">${num('sw', e.sw || 0, 'Width', 0, 40)}${e.t !== 'ellipse' ? num('radius', e.radius || 0, 'Corners', 0, 400) : ''}</div>${sw('stroke', e.stroke, true)}</div>`;
        html += `<div class="look-group"><div class="look-label">Arrange</div><div class="se-row"><button class="btn small" data-do="front">Bring to front</button><button class="btn small" data-do="back">Send to back</button></div>
          <div class="se-row"><button class="btn small" data-do="dup">Duplicate</button><button class="btn small danger" data-do="del">Delete</button></div></div>`;
        panel.innerHTML = html;
      }
      const redraw = () => { drawCanvas(); drawPanel(); };

      function add(t, extra) {
        snap();
        const base = { id: uid('e'), t, x: 600, y: 330, w: 400, h: 240, r: 0 };
        const e = Object.assign(base, {
          text: { text: '<p>Double-click to edit</p>', w: 800, x: 400, h: 160, y: 370, font: 'body', fs: 56, color: '--ink', align: 'center', valign: 'middle', fill: 'none' },
          rect: { fill: '--accent', radius: 24 }, ellipse: { fill: '--accent', w: 300, h: 300, x: 650, y: 300 },
          line: { stroke: '--ink', sw: 8, w: 600, h: 40, x: 500, y: 430 }, arrow: { stroke: '--accent', sw: 10, w: 600, h: 60, x: 500, y: 420 },
          image: { fit: 'cover', w: 640, h: 400, x: 480, y: 250, radius: 16 }, icon: { color: '--accent', w: 220, h: 220, x: 690, y: 340, fill: 'none' }
        }[t] || {}, extra || {});
        slide.els.push(e); sel = e.id; redraw();
        if (t === 'text') { editing = e.id; drawCanvas(); }
      }
      function pickImage(cb) {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/png,image/jpeg,image/gif,image/webp';
        inp.onchange = () => {
          const f = inp.files[0]; if (!f) return;
          const img = new Image(); const url = URL.createObjectURL(f);
          img.onload = () => {
            const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
            const cv = document.createElement('canvas'); cv.width = Math.round(img.width * scale); cv.height = Math.round(img.height * scale);
            cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
            const png = f.type === 'image/png' || f.type === 'image/gif';
            let data = cv.toDataURL(png ? 'image/png' : 'image/jpeg', 0.85);
            if (data.length > 1400000) data = cv.toDataURL('image/jpeg', 0.75);
            if (data.length > 2000000) { toast('That image is too large even after shrinking it. Try a smaller picture.'); return; }
            cb(data, img.width / img.height);
          };
          img.onerror = () => { URL.revokeObjectURL(url); toast('That file couldn’t be opened as an image.'); };
          img.src = url;
        };
        inp.click();
      }

      ov.addEventListener('pointerdown', e => { if (e.target.closest('.se-panel, .se-tools')) saveEditing(); }, true);
      ov.addEventListener('click', e => {
        const a = e.target.closest('[data-add]');
        if (a) {
          const t = a.dataset.add;
          if (t === 'image') pickImage((src, ratio) => { const w = ratio >= 1 ? 800 : Math.round(500 * ratio); const h = ratio >= 1 ? Math.round(800 / ratio) : 500; add('image', { src, w, h, x: Math.round((W - w) / 2), y: Math.round((H - h) / 2) }); });
          else if (t === 'icon') iconPicker({ title: 'Add an icon', onPick: ref => { if (!ref || ref === 'none') return; if (ref[0] === 'e') add('text', { text: `<p>${esc(ref.slice(2))}</p>`, fs: 160, w: 260, h: 240, x: 670, y: 330, align: 'center', valign: 'middle' }); else add('icon', { icon: ref }); } });
          else add(t);
          return;
        }
        const d = e.target.closest('[data-do]');
        if (d) {
          const k = d.dataset.do, el = get(sel);
          if (k === 'done') { close(true); return; }
          if (k === 'cancel') { close(false); return; }
          if (k === 'undo') { if (past.length) { future.push(JSON.stringify(slide)); slide = JSON.parse(past.pop()); if (!get(sel)) sel = null; redraw(); } return; }
          if (k === 'redo') { if (future.length) { past.push(JSON.stringify(slide)); slide = JSON.parse(future.pop()); redraw(); } return; }
          if (k === 'tpl-title') { snap(); slide.els = slide.els.concat(starter().els); redraw(); return; }
          if (k === 'tpl-two') { snap(); slide.els.push(Object.assign(starter().els[0]), { id: uid('e'), t: 'text', x: 80, y: 250, w: 690, h: 580, text: '<p>Left column</p>', font: 'body', fs: 44, color: '--ink', align: 'left', valign: 'top', fill: 'none' }, { id: uid('e'), t: 'text', x: 830, y: 250, w: 690, h: 580, text: '<p>Right column</p>', font: 'body', fs: 44, color: '--ink', align: 'left', valign: 'top', fill: 'none' }); redraw(); return; }
          if (k === 'clear') { if (slide.els.length) { snap(); slide.els = []; sel = null; redraw(); } return; }
          if (!el) return;
          snap();
          if (k === 'fs+') el.fs = Math.min(400, Math.round((el.fs || 40) * 1.15));
          if (k === 'fs-') el.fs = Math.max(8, Math.round((el.fs || 40) / 1.15));
          if (k === 'front') { slide.els = slide.els.filter(x => x !== el).concat(el); }
          if (k === 'back') { slide.els = [el].concat(slide.els.filter(x => x !== el)); }
          if (k === 'dup') { const c = Object.assign(clone(el), { id: uid('e'), x: el.x + 30, y: el.y + 30 }); slide.els.push(c); sel = c.id; }
          if (k === 'del') { slide.els = slide.els.filter(x => x !== el); sel = null; }
          if (k === 'icon') { past.pop(); iconPicker({ title: 'Change icon', current: el.icon, onPick: ref => { if (ref && ref[0] !== 'e' && ref !== 'none') { snap(); el.icon = ref; redraw(); } } }); return; }
          if (k === 'replace') { past.pop(); pickImage(src => { snap(); el.src = src; redraw(); }); return; }
          redraw(); return;
        }
        const s = e.target.closest('[data-set]');
        if (s) {
          const k = s.dataset.set; let v = s.dataset.v; if (v === 'true') v = true; if (v === 'false') v = false;
          snap();
          if (k === 'bg') slide.bg = v; else { const el = get(sel); if (el) el[k] = v; if (el && k === 'stroke' && v !== 'none' && !el.sw) el.sw = 4; }
          redraw();
        }
      });
      ov.addEventListener('change', e => {
        saveEditing();
        const el = get(sel); const t = e.target;
        if (t.dataset.setc) { snap(); if (t.dataset.setc === 'bg') slide.bg = t.value; else if (el) { el[t.dataset.setc] = t.value; if (t.dataset.setc === 'stroke' && !el.sw) el.sw = 4; } redraw(); }
        else if (t.dataset.num && el) { const v = parseFloat(t.value); if (!isNaN(v)) { snap(); el[t.dataset.num] = v; drawCanvas(); } }
        else if (t.dataset.sel && el) { snap(); el[t.dataset.sel] = t.value; redraw(); }
        else if (t.dataset.text && el) { snap(); el[t.dataset.text] = t.value; }
      });

      /* drag, resize, select, edit text */
      let drag = null, lastDown = { id: null, t: 0 };
      const startEdit = el => { sel = el.id; editing = el.id; drawCanvas(); drawPanel(); };
      stage.addEventListener('pointerdown', e => {
        if (editing && e.target.closest('[contenteditable="true"]')) return;
        const frame = stage.querySelector('.slide-frame'); const rect = frame.getBoundingClientRect();
        const h = e.target.closest('[data-h]'); const node = e.target.closest('.slide-el[data-id]');
        if (editing) { const t = stage.querySelector('[contenteditable="true"]'); if (t) t.blur(); }
        if (h && sel) { const el = get(sel); drag = { mode: h.dataset.h, el, sx: e.clientX, sy: e.clientY, o: { x: el.x, y: el.y, w: el.w, h: el.h }, rect, moved: false, before: JSON.stringify(slide) }; }
        else if (node) {
          const id = node.dataset.id, el = get(id); const now = Date.now();
          const wasSelected = sel === id;
          sel = id; drag = { mode: 'move', el, sx: e.clientX, sy: e.clientY, o: { x: el.x, y: el.y, w: el.w, h: el.h }, rect, moved: false, before: JSON.stringify(slide), wasSelected, downAt: now };
          if (!wasSelected) { drawCanvas(); drawPanel(); }
        }
        else { sel = null; redraw(); return; }
        stage.setPointerCapture(e.pointerId); e.preventDefault();
      });
      stage.addEventListener('pointermove', e => {
        if (!drag) return;
        const k = W / drag.rect.width; const dx = (e.clientX - drag.sx) * k, dy = (e.clientY - drag.sy) * k;
        if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
        drag.moved = true; const el = drag.el, o = drag.o; const r4 = n => Math.round(n / 4) * 4;
        if (drag.mode === 'move') {
          el.x = r4(o.x + dx); el.y = r4(o.y + dy);
          if (Math.abs(el.x + el.w / 2 - W / 2) < 12) el.x = Math.round(W / 2 - el.w / 2);
          if (Math.abs(el.y + el.h / 2 - H / 2) < 12) el.y = Math.round(H / 2 - el.h / 2);
        } else {
          let x1 = o.x, y1 = o.y, x2 = o.x + o.w, y2 = o.y + o.h;
          if (drag.mode.includes('w')) x1 = o.x + dx; if (drag.mode.includes('e')) x2 = o.x + o.w + dx;
          if (drag.mode.includes('n')) y1 = o.y + dy; if (drag.mode.includes('s')) y2 = o.y + o.h + dy;
          if (e.shiftKey && o.h) { const ratio = o.w / o.h; const nw = Math.abs(x2 - x1); const nh = nw / ratio; if (drag.mode.includes('n')) y1 = y2 - nh; else y2 = y1 + nh; }
          el.x = r4(Math.min(x1, x2)); el.y = r4(Math.min(y1, y2)); el.w = Math.max(8, r4(Math.abs(x2 - x1))); el.h = Math.max(4, r4(Math.abs(y2 - y1)));
        }
        if (!drag.raf) drag.raf = requestAnimationFrame(() => { if (drag) drag.raf = null; drawCanvas(); });
      });
      const endDrag = () => {
        if (!drag) return;
        const d0 = drag; drag = null;
        if (d0.moved) { past.push(d0.before); future.length = 0; dirty = true; drawCanvas(); drawPanel(); return; }
        // A plain click on a text box that was already selected starts typing, like most slide apps.
        if (d0.mode === 'move' && d0.wasSelected && d0.el.t === 'text' && Date.now() - d0.downAt < 600) { lastDown = { id: null, t: 0 }; startEdit(d0.el); }
      };
      stage.addEventListener('pointerup', endDrag); stage.addEventListener('pointercancel', endDrag);
      stage.addEventListener('dblclick', e => {
        const node = e.target.closest('.slide-el[data-id]'); if (!node) return; const el = get(node.dataset.id);
        if (el && el.t === 'text') { sel = el.id; editing = el.id; drawCanvas(); drawPanel(); }
        if (el && el.t === 'icon') iconPicker({ title: 'Change icon', current: el.icon, onPick: ref => { if (ref && ref[0] !== 'e' && ref !== 'none') { snap(); el.icon = ref; redraw(); } } });
      });

      function onKey(e) {
        if (!document.body.contains(ov)) return;
        if (document.querySelector('.scrim, .fp-list')) return;
        const typing = e.target.closest && e.target.closest('[contenteditable="true"],input,select,textarea');
        const mod = e.ctrlKey || e.metaKey;
        if (e.key === 'Escape') { e.stopPropagation(); if (editing) { const t = stage.querySelector('[contenteditable="true"]'); if (t) t.blur(); } else if (sel) { sel = null; redraw(); } else close(false); return; }
        if (typing) { e.stopPropagation(); return; }
        const el = get(sel);
        if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.stopPropagation(); ov.querySelector(`[data-do="${e.shiftKey ? 'redo' : 'undo'}"]`).click(); return; }
        if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); e.stopPropagation(); ov.querySelector('[data-do="redo"]').click(); return; }
        if (!el) { e.stopPropagation(); return; }
        if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); snap(); slide.els = slide.els.filter(x => x !== el); sel = null; redraw(); }
        else if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); ov.querySelector('[data-do="dup"]').click(); }
        else if (e.key === 'Enter' && el.t === 'text') { e.preventDefault(); editing = el.id; drawCanvas(); }
        else if (e.key.startsWith('Arrow')) {
          e.preventDefault(); snap(); const n = e.shiftKey ? 20 : 4;
          if (e.key === 'ArrowLeft') el.x -= n; if (e.key === 'ArrowRight') el.x += n; if (e.key === 'ArrowUp') el.y -= n; if (e.key === 'ArrowDown') el.y += n;
          drawCanvas(); drawPanel();
        }
        e.stopPropagation();
      }
      document.addEventListener('keydown', onKey, true);
      window.addEventListener('resize', fit);

      function close(save) {
        if (editing) { const t = stage.querySelector('[contenteditable="true"]'); if (t) { const e = get(editing); if (e) e.text = sanitize(t.innerHTML); } }
        if (!save && dirty && past.length) {
          if (!ov.querySelector('.se-confirm')) {
            const bar = document.createElement('div'); bar.className = 'se-confirm';
            bar.innerHTML = '<span>Discard your changes to this slide?</span><button class="btn small" data-keep>Keep editing</button><button class="btn small danger" data-discard>Discard</button>';
            ov.appendChild(bar);
            bar.querySelector('[data-keep]').onclick = () => bar.remove();
            bar.querySelector('[data-discard]').onclick = () => { dirty = false; close(false); };
          }
          return;
        }
        document.removeEventListener('keydown', onKey, true); window.removeEventListener('resize', fit);
        ov.remove();
        if (save && dirty) onSave(slide);
      }
      fit(); redraw();
      setTimeout(fit, 0);
    }

    return { render, blank, starter, openEditor, hasContent, textOf };
  };
})();
