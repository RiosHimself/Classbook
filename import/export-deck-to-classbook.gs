/**
 * Classbook: export an agenda deck from Google Slides.
 *
 * How to use (about 2 minutes):
 *  1. Open your agenda deck in Google Slides.
 *  2. Extensions → Apps Script. Delete what's there, paste this whole file, click Save.
 *  3. Pick "exportToClassbook" in the function menu and click Run. Approve the permission prompt
 *     (it reads this deck and saves one file to your Drive).
 *  4. A file named "<deck name> - Classbook.json" appears in your Drive. Download it.
 *  5. In Classbook: course menu → Import course file → choose that file.
 *
 * It expects the same layout as the AP Cybersecurity deck: a two-column table with section labels on
 * the left (Do Now, Today, NB Entry…), and a footer like
 * "Agenda - U3 Securing Networks   AP Cybersecurity   12/11/2026   AB".
 * Slides without that footer (activity instructions) are attached to the agenda day before them.
 */
function exportToClassbook() {
  var deck = SlidesApp.getActivePresentation();
  var slides = deck.getSlides();
  var days = [], units = {}, unitOrder = [], courseTitle = '', initials = '', skipped = 0;

  slides.forEach(function (slide, i) {
    var footer = null, table = null, texts = [];
    slide.getPageElements().forEach(function (pe) {
      var t = pe.getPageElementType();
      if (t === SlidesApp.PageElementType.TABLE && !table) table = pe.asTable();
      if (t === SlidesApp.PageElementType.SHAPE) {
        var s = pe.asShape().getText().asString().trim();
        if (s) { texts.push(s); if (/^Agenda\s*-/.test(s)) footer = s; }
      }
    });

    if (footer && table && table.getNumColumns() >= 2) {
      var m = footer.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
      if (!m) { skipped++; return; }
      var date = m[3] + '-' + pad(m[1]) + '-' + pad(m[2]);
      var before = footer.slice(0, m.index).replace(/^Agenda\s*-\s*/, '');
      var parts = before.split(/\t|\s{2,}| - /).map(function (x) { return x.trim(); }).filter(String);
      var unitText = parts[0] || 'Unit';
      if (parts[1]) courseTitle = courseTitle || parts[parts.length - 1];
      var after = footer.slice(m.index + m[0].length).trim().split(/\s+/);
      if (after[0]) initials = initials || after[0];
      var um = unitText.match(/^(U\d+|Unit\s*\d+)\s*-?\s*(.*)$/i);
      var code = um ? um[1].replace(/Unit\s*/i, 'U') : 'U?';
      var utitle = um ? (um[2] || '') : unitText;
      if (!units[code]) { units[code] = {}; unitOrder.push(code); }
      units[code][utitle] = (units[code][utitle] || 0) + 1;

      var labelCell = table.getCell(0, 0), contentCell = table.getCell(0, 1);
      var labels = layout(paragraphs(labelCell), table.getColumn(0).getWidth() - 14).filter(function (p) { return p.text; });
      var contents = layout(paragraphs(contentCell), table.getColumn(1).getWidth() - 14).filter(function (p) { return p.text; });
      var sections = labels.map(function (l, k) {
        var type = typeFor(l.text);
        return { id: 's' + i + '_' + k, type: type, label: l.text, lines: [], open: OPEN[type] !== false, audience: 'all', carry: type === 'content_obj' || type === 'lang_obj' };
      });
      contents.forEach(function (c) {
        var idx = 0;
        labels.forEach(function (l, k) { if (l.y <= c.y + 0.6 * c.size * 1.2) idx = k; });
        if (sections[idx]) sections[idx].lines.push(c.text);
      });
      // A section left empty takes the last line of a crowded neighbour (objectives often share one block).
      sections.forEach(function (s, k) {
        if (s.lines.length) return;
        if (k > 0 && sections[k - 1].lines.length >= 2) s.lines.push(sections[k - 1].lines.pop());
        else if (sections[k + 1] && sections[k + 1].lines.length >= 2) s.lines.unshift(sections[k + 1].lines.shift());
      });
      days.push({ id: 'd' + i, unitCode: code, date: date, status: 'published', publishAt: null, now: null,
        sections: sections.map(function (s) { return { id: s.id, type: s.type, label: s.label, html: toHtml(s.lines), open: s.open, audience: s.audience, carry: s.carry }; }) });
    } else if (days.length && texts.length && !(texts.length === 1 && texts[0].length < 20)) {
      var title = texts[0].split('\n')[0];
      var body = texts.join('\n').split('\n').slice(1).filter(function (x) { return x.trim(); });
      var label = /^exit ticket/i.test(title) ? 'Exit Ticket' : /^do now/i.test(title) ? 'Do Now Prompt' : 'Activity';
      days[days.length - 1].sections.push({ id: 'x' + i, type: 'activity', label: label,
        html: '<h3>' + esc(title) + '</h3>' + toHtml(body), open: false, audience: 'all', carry: false });
    } else if (i > 0) skipped++;
  });

  var unitList = unitOrder.sort(function (a, b) { return (parseInt(a.slice(1), 10) || 0) - (parseInt(b.slice(1), 10) || 0); }).map(function (code) {
    var best = '', n = -1;
    Object.keys(units[code]).forEach(function (t) { if (units[code][t] > n && t) { best = t; n = units[code][t]; } });
    return { id: 'u-' + code.toLowerCase(), code: code, title: best || 'Unit ' + code.slice(1) };
  });
  days.forEach(function (d) { d.unitId = 'u-' + d.unitCode.toLowerCase(); delete d.unitCode; });
  days.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });

  var course = { title: courseTitle || deck.getName(), subtitle: '', initials: initials, blocks: '',
    theme: { preset: 'clean', accent: null, density: 'roomy' }, units: unitList, days: days };
  var file = DriveApp.createFile(deck.getName() + ' - Classbook.json', JSON.stringify(course), 'application/json');
  var msg = 'Exported ' + days.length + ' days in ' + unitList.length + ' units.' +
    (skipped ? ' Skipped ' + skipped + ' slides with no agenda table.' : '') + '\n\nFile in your Drive:\n' + file.getUrl();
  Logger.log(msg);
  try { SlidesApp.getUi().alert('Classbook export', msg, SlidesApp.getUi().ButtonSet.OK); } catch (e) { /* run from the editor: see the log */ }
}

var OPEN = { exit: false, content_obj: false, lang_obj: false, activity: false };

function paragraphs(cell) {
  return cell.getText().getParagraphs().map(function (p) {
    var r = p.getRange(), size = 0;
    r.getRuns().forEach(function (run) {
      var fs = run.getTextStyle().getFontSize();
      if (fs && (run.asString().trim() || !size)) size = Math.max(size, fs);
    });
    return { text: r.asString().replace(/\n$/, '').trim(), size: size || 18 };
  });
}

function layout(paras, width) {
  var y = 0;
  return paras.map(function (p) {
    var perLine = Math.max(4, width / (0.52 * p.size));
    var lines = p.text ? Math.max(1, Math.ceil(p.text.length / perLine)) : 1;
    var out = { text: p.text, y: y, size: p.size };
    y += lines * p.size * 1.2;
    return out;
  });
}

function typeFor(label) {
  var l = label.toLowerCase();
  if (l.indexOf('do now') === 0) return 'donow';
  if (l.indexOf('nb') === 0) return 'nb';
  if (l.indexOf('exit') >= 0) return 'exit';
  if (l.indexOf('content objective') >= 0) return 'content_obj';
  if (l.indexOf('language objective') >= 0) return 'lang_obj';
  if (l.indexOf('reminder') >= 0) return 'reminder';
  if (l.indexOf('looking forward') >= 0) return 'forward';
  if (l.indexOf('reading') >= 0 || l === 'read' || l === 'jm' || l === 'juicemind') return 'readings';
  if (l.indexOf('kahoot') >= 0) return 'activity';
  if (l.indexOf('today') === 0 || l.indexOf('complete today') >= 0) return 'today';
  return 'custom';
}

function toHtml(lines) { return lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join(''); }
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function pad(n) { n = String(n); return n.length < 2 ? '0' + n : n; }
