/* Classbook: theme presets, fonts and section types.
   A theme is a set of CSS variables (--bg, --surface, --ink, --muted, --accent, --sec-donow, …) that the agenda,
   student page, present mode and Slides export all read. Every preset goes through readable() so text always
   meets contrast targets, and a custom accent color is adjusted the same way.
   SECTION_TYPES defines each section kind (Do Now, Today, Objectives, Assessment, …): label, color and icon. */
(function () {
  const ATK = '"Atkinson Hyperlegible", system-ui, sans-serif';
  const MONO = '"JetBrains Mono", ui-monospace, monospace';
  const GROT = '"Space Grotesk", "Atkinson Hyperlegible", sans-serif';
  const HAND = '"Kalam", "Atkinson Hyperlegible", system-ui, sans-serif';
  const LEX = '"Lexend", system-ui, sans-serif';

  const THEMES = {
    terminal: {
      name: 'Terminal', dark: true, blurb: 'Green on black, amber highlights',
      vars: {
        bg: '#0b1712', surface: '#0f1f18', 'label-bg': '#132a20', ink: '#d7f5df', muted: '#83a993', line: '#22402f',
        accent: '#4ee08a', 'accent-ink': '#06210f', amber: '#f2b84b', link: '#7ff0b0', lesson: '#f2b84b', mark: 'rgba(242,184,75,.28)',
        'head-font': MONO, 'body-font': ATK, 'code-bg': '#06110c',
        pattern: 'repeating-linear-gradient(0deg, rgba(78,224,138,.035) 0 1px, transparent 1px 3px)',
        'sec-donow': '#4ee08a', 'sec-today': '#5cc8ff', 'sec-readings': '#f2b84b', 'sec-nb': '#c38bff', 'sec-exit': '#ff7a7a',
        'sec-obj': '#5f8a71', 'sec-reminder': '#ffd84d', 'sec-activity': '#ff9e5c', 'sec-custom': '#9ad6b5', 'sec-note': '#83a993'
      }
    },
    blueprint: {
      name: 'Blueprint', dark: true, blurb: 'Drafting blue with a fine grid',
      vars: {
        bg: '#0c2a4c', surface: '#123a66', 'label-bg': 'rgba(9,36,68,.55)', ink: '#eaf3ff', muted: '#a3c0e4', line: 'rgba(160,200,255,.22)',
        accent: '#7fd3ff', 'accent-ink': '#05233f', amber: '#ffd166', link: '#a6e1ff', lesson: '#ffd166', mark: 'rgba(255,209,102,.3)',
        'head-font': GROT, 'body-font': ATK, 'code-bg': '#071b33',
        pattern: 'linear-gradient(rgba(160,200,255,.09) 1px, transparent 1px), linear-gradient(90deg, rgba(160,200,255,.09) 1px, transparent 1px)',
        'pattern-size': '24px 24px',
        'sec-donow': '#7fd3ff', 'sec-today': '#ffffff', 'sec-readings': '#ffd166', 'sec-nb': '#b8f2e6', 'sec-exit': '#ff8fa3',
        'sec-obj': '#6f93c0', 'sec-reminder': '#ffd166', 'sec-activity': '#a0e7ff', 'sec-custom': '#cfe3ff', 'sec-note': '#a3c0e4'
      }
    },
    chalkboard: {
      name: 'Chalkboard', dark: true, blurb: 'Slate green, chalk lettering',
      vars: {
        bg: '#212b27', surface: '#2c3934', 'label-bg': 'rgba(0,0,0,.14)', ink: '#f1efe6', muted: '#b6c0b3', line: 'rgba(241,239,230,.16)',
        accent: '#f6d365', 'accent-ink': '#2a2a14', amber: '#f4a261', link: '#9fdcf7', lesson: '#8fd3f4', mark: 'rgba(246,211,101,.3)',
        'head-font': HAND, 'body-font': ATK, 'code-bg': '#1a2320',
        pattern: 'radial-gradient(rgba(255,255,255,.04) 1px, transparent 1px)', 'pattern-size': '5px 5px',
        'sec-donow': '#f6d365', 'sec-today': '#f1efe6', 'sec-readings': '#8fd3f4', 'sec-nb': '#f29cb5', 'sec-exit': '#f4a261',
        'sec-obj': '#8f9a8c', 'sec-reminder': '#f29cb5', 'sec-activity': '#9ee09e', 'sec-custom': '#d8d3c4', 'sec-note': '#b6c0b3'
      }
    },
    notebook: {
      name: 'Notebook', dark: false, blurb: 'Lined paper, blue ink, red margin',
      vars: {
        bg: '#e7ecf4', surface: '#fdfdfb', 'label-bg': 'transparent', ink: '#1d2a44', muted: '#5d6b86', line: '#d5deec',
        accent: '#2b59c3', 'accent-ink': '#ffffff', amber: '#c0392b', link: '#2b59c3', lesson: '#c0392b', mark: 'rgba(255,230,0,.45)',
        'label-ink': '#2b59c3', 'head-font': HAND, 'body-font': ATK, 'code-bg': '#1d2a44',
        pattern: 'repeating-linear-gradient(180deg, transparent 0 31px, rgba(43,89,195,.13) 31px 32px)',
        'sec-donow': '#2b59c3', 'sec-today': '#1d2a44', 'sec-readings': '#e08a1e', 'sec-nb': '#c0392b', 'sec-exit': '#7d4fc4',
        'sec-obj': '#9aa7bd', 'sec-reminder': '#c0392b', 'sec-activity': '#1f9d8b', 'sec-custom': '#5d6b86', 'sec-note': '#9aa7bd'
      }
    },
    clean: {
      name: 'Clean', dark: false, blurb: 'White, one strong color',
      vars: {
        bg: '#eef1f6', surface: '#ffffff', 'label-bg': '#f5f7fa', ink: '#1b1e24', muted: '#5f6775', line: '#e1e5ec',
        accent: '#2f5bea', 'accent-ink': '#ffffff', amber: '#d98a00', link: '#2f5bea', lesson: '#2f5bea', mark: 'rgba(255,214,10,.4)',
        'head-font': ATK, 'body-font': ATK, 'code-bg': '#0d1117',
        pattern: 'none',
        'sec-donow': '#2f5bea', 'sec-today': '#0f9d76', 'sec-readings': '#d98a00', 'sec-nb': '#8b5cf6', 'sec-exit': '#e0445a',
        'sec-obj': '#a3acba', 'sec-reminder': '#e0445a', 'sec-activity': '#0ea5b7', 'sec-custom': '#64748b', 'sec-note': '#a3acba'
      }
    },
    night: {
      name: 'Night', dark: true, blurb: 'Dark slate with soft pastels',
      vars: {
        bg: '#131722', surface: '#1b2030', 'label-bg': '#1f2538', ink: '#e6e8f0', muted: '#9aa1b8', line: '#2c3349',
        accent: '#b8a6ff', 'accent-ink': '#1a1433', amber: '#ffd6a5', link: '#c9bcff', lesson: '#ffd6a5', mark: 'rgba(253,255,182,.25)',
        'head-font': LEX, 'body-font': LEX, 'code-bg': '#0f121b',
        pattern: 'none',
        'sec-donow': '#b8a6ff', 'sec-today': '#8fe3cf', 'sec-readings': '#ffd6a5', 'sec-nb': '#ffadc7', 'sec-exit': '#ff9b9b',
        'sec-obj': '#6f7690', 'sec-reminder': '#fdffb6', 'sec-activity': '#a0c4ff', 'sec-custom': '#cdb4db', 'sec-note': '#9aa1b8'
      }
    }
  };

  /* ---- 26 more presets, built from a few colors each ---- */
  const F = n => `"${n}", system-ui, sans-serif`;
  const SERIF = n => `"${n}", Georgia, serif`;
  const MONOF = n => `"${n}", ui-monospace, monospace`;
  const DARK_SECS = { today: '#5cc8ff', readings: '#f2b84b', nb: '#c38bff', exit: '#ff7a7a', reminder: '#ffd84d', activity: '#ff9e5c', custom: '#9ad6b5' };
  const LIGHT_SECS = { today: '#0f9d76', readings: '#d98a00', nb: '#8b5cf6', exit: '#e0445a', reminder: '#e0445a', activity: '#0ea5b7', custom: '#64748b' };
  const PATTERNS = {
    grid: (c) => [`linear-gradient(${c} 1px, transparent 1px), linear-gradient(90deg, ${c} 1px, transparent 1px)`, '22px 22px'],
    dots: (c) => [`radial-gradient(${c} 1.2px, transparent 1.3px)`, '16px 16px'],
    lines: (c) => [`repeating-linear-gradient(180deg, transparent 0 31px, ${c} 31px 32px)`, 'auto'],
    stars: (c) => [`radial-gradient(${c} 1px, transparent 1.5px), radial-gradient(${c} .8px, transparent 1.2px)`, '57px 61px, 31px 37px'],
    circuit: (c) => [`linear-gradient(90deg, transparent 47%, ${c} 47% 53%, transparent 53%), linear-gradient(transparent 47%, ${c} 47% 53%, transparent 53%)`, '64px 40px, 40px 64px'],
    scan: (c) => [`repeating-linear-gradient(0deg, ${c} 0 1px, transparent 1px 3px)`, 'auto']
  };
  // Black or white, whichever reads better on a background color.
  function inkOn(bg) { const L = luminance(bg); return (1.05 / (L + 0.05)) >= ((L + 0.05) / 0.0587) ? '#ffffff' : '#111522'; }
  // Builds a theme from a few base colors: fills in section colors, links, muted text and contrast-safe variants.
  function make(key, o) {
    const secs = Object.assign({}, o.dark ? DARK_SECS : LIGHT_SECS, o.secs || {});
    const v = {
      bg: o.bg, surface: o.surface, 'label-bg': o.label || o.surface, ink: o.ink, muted: o.muted, line: o.line,
      accent: o.accent, 'accent-ink': o.accentInk || inkOn(o.accent), amber: o.alt || secs.readings,
      link: o.link || o.accent, lesson: o.lesson || o.alt || o.accent, mark: o.dark ? 'rgba(255,214,10,.28)' : 'rgba(255,214,10,.42)',
      'head-font': o.head, 'body-font': o.body || ATK, 'code-bg': o.dark ? 'rgba(0,0,0,.35)' : '#0d1117', pattern: 'none',
      'sec-donow': o.accent, 'sec-obj': o.muted, 'sec-note': o.muted
    };
    if (o.labelInk) v['label-ink'] = o.labelInk;
    Object.keys(secs).forEach(k => { v['sec-' + k] = secs[k]; });
    if (o.pattern) { const [img, size] = PATTERNS[o.pattern](o.patternColor); v.pattern = img; v['pattern-size'] = size; }
    THEMES[key] = { name: o.name, blurb: o.blurb, dark: !!o.dark, vars: v };
  }
  make('ocean', { name: 'Midnight Ocean', blurb: 'Deep navy with sea-glass blue', dark: true, bg: '#081726', surface: '#0d2236', label: '#0b1c2e', ink: '#e3f0ff', muted: '#8fb0cf', line: '#1c3a57', accent: '#4fc3f7', alt: '#ffd166', head: F('Outfit') });
  make('synthwave', { name: 'Synthwave', blurb: 'Purple night, hot pink and cyan', dark: true, bg: '#160c2c', surface: '#211340', label: '#1b0f36', ink: '#f6ecff', muted: '#b39ddb', line: '#3a2466', accent: '#ff4fd8', alt: '#3ef0ff', head: F('Orbitron'), body: F('Outfit'), pattern: 'grid', patternColor: 'rgba(255,79,216,.07)', secs: { today: '#3ef0ff', readings: '#ffd166', nb: '#b388ff' } });
  make('forest', { name: 'Forest', blurb: 'Pine green with leaf highlights', dark: true, bg: '#0f1d15', surface: '#15281d', label: '#122218', ink: '#e7f3e9', muted: '#9bbba3', line: '#24402f', accent: '#8bd17c', alt: '#f2c76e', head: SERIF('Merriweather') });
  make('ember', { name: 'Ember', blurb: 'Charcoal with glowing orange', dark: true, bg: '#191210', surface: '#231915', label: '#1e1512', ink: '#fbeae2', muted: '#c4a397', line: '#3d2a22', accent: '#ff7a45', alt: '#ffc857', head: F('Montserrat') });
  make('redteam', { name: 'Red Team', blurb: 'Attack console: black and red', dark: true, bg: '#100a0c', surface: '#180f12', label: '#140c0f', ink: '#ffe4e8', muted: '#c28f98', line: '#3a1c23', accent: '#ff3b5c', alt: '#ffb4a2', head: MONOF('JetBrains Mono'), pattern: 'scan', patternColor: 'rgba(255,59,92,.04)' });
  make('blueteam', { name: 'Blue Team', blurb: 'Defense console: navy and blue', dark: true, bg: '#07122a', surface: '#0c1c3b', label: '#091733', ink: '#dce8ff', muted: '#8ea6d4', line: '#1d3463', accent: '#3d8bff', alt: '#7ee8fa', head: MONOF('JetBrains Mono'), pattern: 'scan', patternColor: 'rgba(61,139,255,.05)' });
  make('vampire', { name: 'Vampire', blurb: 'Popular code-editor purple', dark: true, bg: '#1e1f29', surface: '#282a36', label: '#232530', ink: '#f8f8f2', muted: '#a3a8c3', line: '#3b3e51', accent: '#bd93f9', alt: '#f1fa8c', head: MONOF('Fira Code'), secs: { today: '#8be9fd', readings: '#f1fa8c', nb: '#ff79c6', exit: '#ff5555', activity: '#ffb86c', custom: '#50fa7b' } });
  make('fjord', { name: 'Fjord', blurb: 'Cool arctic grays and ice blue', dark: true, bg: '#242933', surface: '#2e3440', label: '#2a303b', ink: '#eceff4', muted: '#a7b1c2', line: '#3b4252', accent: '#88c0d0', alt: '#ebcb8b', head: F('Inter'), body: F('Inter'), secs: { today: '#81a1c1', readings: '#ebcb8b', nb: '#b48ead', exit: '#bf616a', reminder: '#d08770', activity: '#a3be8c', custom: '#8fbcbb' } });
  make('eclipse', { name: 'Eclipse', blurb: 'Dark teal with solar gold', dark: true, bg: '#00212b', surface: '#002b36', label: '#00262f', ink: '#eee8d5', muted: '#93a1a1', line: '#0b4250', accent: '#e0b400', alt: '#2aa198', head: F('IBM Plex Sans'), body: F('IBM Plex Sans'), secs: { today: '#268bd2', readings: '#2aa198', nb: '#6c71c4', exit: '#dc322f', reminder: '#cb4b16', activity: '#d33682', custom: '#859900' } });
  make('graphite', { name: 'Graphite', blurb: 'Neutral dark gray, crisp blue', dark: true, bg: '#151618', surface: '#1e2023', label: '#1a1c1f', ink: '#ececee', muted: '#a0a4ab', line: '#2f3236', accent: '#9ad0ff', alt: '#ffd479', head: F('Inter'), body: F('Inter') });
  make('galaxy', { name: 'Galaxy', blurb: 'Starfield with violet glow', dark: true, bg: '#0a0a1c', surface: '#12122b', label: '#0f0f25', ink: '#ebe8ff', muted: '#a6a1d6', line: '#25244d', accent: '#9d7bff', alt: '#ffd36e', head: F('Space Grotesk'), pattern: 'stars', patternColor: 'rgba(255,255,255,.22)' });
  make('circuit', { name: 'Circuit Board', blurb: 'Green board with copper traces', dark: true, bg: '#0a1f15', surface: '#0e281c', label: '#0c2318', ink: '#e0f5e8', muted: '#93bfa6', line: '#1d4632', accent: '#e6b84a', alt: '#5fe0a0', head: MONOF('JetBrains Mono'), pattern: 'circuit', patternColor: 'rgba(230,184,74,.06)', secs: { today: '#5fe0a0' } });
  make('arcade', { name: 'Arcade', blurb: 'Retro game: yellow and magenta', dark: true, bg: '#0c0c12', surface: '#15151f', label: '#111119', ink: '#f2f2f7', muted: '#a5a5bd', line: '#2a2a3d', accent: '#ffe600', alt: '#ff3cac', head: F('Press Start 2P'), body: F('Nunito'), secs: { today: '#2bd9fe', readings: '#ff3cac', nb: '#a66cff' } });
  make('varsity', { name: 'Varsity', blurb: 'School colors: crimson and gold', dark: true, bg: '#3d0a12', surface: '#521019', label: '#470d16', ink: '#fff4e0', muted: '#e0b9ad', line: '#6e2230', accent: '#f2c14e', alt: '#ffe6a7', head: SERIF('Roboto Slab'), secs: { today: '#ffe6a7', readings: '#f2c14e', exit: '#ff9e8a' } });
  make('contrastdark', { name: 'High Contrast Dark', blurb: 'Black, white and yellow; easiest to read', dark: true, bg: '#000000', surface: '#000000', label: '#000000', ink: '#ffffff', muted: '#e6e6e6', line: '#ffffff', accent: '#ffd400', alt: '#00e5ff', head: ATK, secs: { today: '#00e5ff', readings: '#ffd400', nb: '#ff8cff', exit: '#ff6b6b', reminder: '#ffd400', activity: '#7dff7d', custom: '#ffffff' } });
  make('sunrise', { name: 'Sunrise', blurb: 'Soft peach with bright orange', bg: '#ffeedd', surface: '#ffffff', label: '#fff6ee', ink: '#2b1d16', muted: '#80655a', line: '#f2dccb', accent: '#f26b1d', alt: '#c2185b', head: F('Poppins'), body: F('Nunito') });
  make('mint', { name: 'Mint', blurb: 'Fresh mint with deep green', bg: '#e3f5ee', surface: '#ffffff', label: '#f1faf6', ink: '#12372a', muted: '#55786a', line: '#cfe9de', accent: '#0f9d76', alt: '#d98a00', lesson: '#b06a00', head: F('Outfit'), secs: { today: '#2f6fde' } });
  make('lavender', { name: 'Lavender', blurb: 'Pale lilac with violet', bg: '#eeeafb', surface: '#ffffff', label: '#f6f4fd', ink: '#2a2140', muted: '#6c6189', line: '#e0daf5', accent: '#7c5cff', alt: '#e0447a', head: F('Lexend'), body: F('Lexend') });
  make('breeze', { name: 'Ocean Breeze', blurb: 'Sky blue and white', bg: '#e2f1fb', surface: '#ffffff', label: '#f0f8fd', ink: '#0f2d44', muted: '#557a95', line: '#cfe5f4', accent: '#0a84c6', alt: '#f28c28', lesson: '#c25e00', head: F('Nunito'), body: F('Nunito') });
  make('citrus', { name: 'Citrus', blurb: 'Lemon and lime', bg: '#f8f6d8', surface: '#ffffff', label: '#fcfbea', ink: '#2c2a12', muted: '#76724a', line: '#ebe7b9', accent: '#5aa31a', alt: '#e0a800', lesson: '#8a5a00', head: F('Poppins'), secs: { today: '#e07a00' } });
  make('bubblegum', { name: 'Bubblegum', blurb: 'Pink and playful', bg: '#fde9f2', surface: '#ffffff', label: '#fef4f8', ink: '#3a1428', muted: '#8c5a74', line: '#f6d3e3', accent: '#e6449a', alt: '#6c5ce7', head: F('Comic Neue'), body: F('Nunito') });
  make('canyon', { name: 'Canyon', blurb: 'Sandstone with teal', bg: '#eee4d6', surface: '#fbf7f1', label: '#f5eee4', ink: '#3a2d22', muted: '#7d6a59', line: '#e2d4c1', accent: '#1f7a74', alt: '#c2622d', head: SERIF('DM Serif Display') });
  make('graph', { name: 'Graph Paper', blurb: 'Blue grid with red ink', bg: '#eef3f9', surface: '#ffffff', label: 'transparent', ink: '#1c2b3a', muted: '#5b6d80', line: '#d6e1ec', accent: '#e4572e', alt: '#2b59c3', head: F('Patrick Hand'), pattern: 'grid', patternColor: 'rgba(43,89,195,.09)' });
  make('sticky', { name: 'Sticky Note', blurb: 'Yellow note, marker colors', bg: '#f7ec8f', surface: '#fff8c4', label: '#fff3a8', ink: '#3b3200', muted: '#7a6c1f', line: '#eadf8a', accent: '#e85d04', alt: '#1d4ed8', head: F('Kalam'), secs: { today: '#1d4ed8', readings: '#c026d3' } });
  make('newsprint', { name: 'Newsprint', blurb: 'Gray paper, bold serif, red', bg: '#e6e5df', surface: '#f8f7f2', label: '#efeee8', ink: '#1a1a1a', muted: '#5c5c58', line: '#d6d4cc', accent: '#c1121f', alt: '#1a1a1a', head: SERIF('Merriweather'), body: SERIF('Source Serif 4') });
  make('contrastlight', { name: 'High Contrast Light', blurb: 'Black on white, strong blue', bg: '#ffffff', surface: '#ffffff', label: '#ffffff', ink: '#000000', muted: '#262626', line: '#000000', accent: '#0040ff', alt: '#b00020', head: ATK, secs: { today: '#007a33', readings: '#a35200', nb: '#6a00c9', exit: '#b00020', reminder: '#b00020', activity: '#005f8a', custom: '#000000' } });

  /* ---- Readability pass ----
     Every preset is checked here so text stays readable on a projector from the back row:
     body text at least 12:1 against its background, secondary text 6:1, links and lesson codes 6:1,
     section bars and icons 3:1. Colors that fall short are darkened (light themes) or lightened (dark themes)
     just enough, keeping their hue. Decorative fonts stay on the date heading; labels use a plain one.
     Background patterns are kept faint so they never compete with text. */
  const hexRGB = h => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return null; const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const rgbHex = c => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  // An rgba()/transparent color over a solid color → the solid hex you'd actually see.
  function flatten(color, under) { // rgba() or transparent over a solid color → hex
    if (!color || color === 'transparent') return under;
    const m = /rgba?\(([^)]+)\)/.exec(color); if (!m) return hexRGB(color) ? color : under;
    const p = m[1].split(',').map(Number); const a = p[3] == null ? 1 : p[3]; const u = hexRGB(under);
    return rgbHex(p.slice(0, 3).map((v, i) => v * a + u[i] * (1 - a)));
  }
  // WCAG contrast ratio between two colors.
  const ratio = (a, b) => { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  // RGB → HSL.
  function toHSL([r, g, b]) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0; const l = (mx + mn) / 2; const d = mx - mn;
    if (d) { s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; } return [h, s, l]; }
  // HSL → RGB.
  function fromHSL([h, s, l]) { if (!s) return [l * 255, l * 255, l * 255]; const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const f = t => { t = (t + 1) % 1; return 255 * (t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p); }; return [f(h + 1 / 3), f(h), f(h - 1 / 3)]; }
  // Moves a color's lightness away from the backgrounds until it reaches the ratio against all of them.
  function ensure(color, bgs, min) {
    if (!hexRGB(color)) return color;
    const ok = c => bgs.every(b => ratio(c, b) >= min); if (ok(color)) return color;
    const dark = bgs.reduce((a, b) => a + luminance(b), 0) / bgs.length < 0.25;
    const hsl = toHSL(hexRGB(color));
    for (let i = 1; i <= 100; i++) { const l = Math.max(0, Math.min(1, hsl[2] + (dark ? 1 : -1) * i / 100)); const c = rgbHex(fromHSL([hsl[0], hsl[1], l])); if (ok(c)) return c; }
    return dark ? '#ffffff' : '#000000';
  }
  const DECORATIVE = /Press Start 2P|Orbitron|Kalam|Patrick Hand|DM Serif Display|Comic Neue/;
  // The readability pass every theme gets: text ≥ 12:1, muted text and links ≥ 6:1, section colors ≥ 3:1, accent text ≥ 4.5:1.
  function readable(v) {
    const bg = flatten(v.bg, '#808080'), surf = flatten(v.surface, bg), lab = flatten(v['label-bg'], surf);
    const both = [surf, bg];
    v.ink = ensure(v.ink, [surf, bg, lab], 12);
    v.muted = ensure(v.muted, both, 6);
    ['link', 'lesson'].forEach(k => { if (hexRGB(v[k])) v[k] = ensure(v[k], both, 6); });
    if (v['label-ink']) v['label-ink'] = ensure(v['label-ink'], [lab], 7);
    Object.keys(v).filter(k => k.indexOf('sec-') === 0).forEach(k => { v[k] = ensure(v[k], [surf, lab], 3); });
    if (hexRGB(v['accent-ink'])) v.accent = ensure(v.accent, [v['accent-ink']], 4.5); // text on accent-colored buttons and chips
    v['accent-text'] = ensure(v.accent, both, 4.5);
    if (!v['sec-assessment']) v['sec-assessment'] = ensure(luminance(hexRGB(bg) ? bg : '#ffffff') < 0.25 ? '#ff6fae' : '#c2185b', [surf, lab], 3);
    v['label-font'] = DECORATIVE.test(v['head-font']) ? v['body-font'] : v['head-font'];
    if (v.pattern && v.pattern !== 'none') v.pattern = v.pattern.replace(/rgba\(([^)]+),\s*([\d.]+)\)/g, (m, rgb, a) => `rgba(${rgb},${(+a * 0.5).toFixed(3)})`);
    return v;
  }
  Object.values(THEMES).forEach(t => readable(t.vars));

  /* Fonts teachers can choose. All load from Google Fonts in one request. */
  const FONTS = {
    'Atkinson Hyperlegible': ATK, 'Inter': F('Inter'), 'Lexend': F('Lexend'), 'Nunito': F('Nunito'), 'Poppins': F('Poppins'),
    'Outfit': F('Outfit'), 'Montserrat': F('Montserrat'), 'Space Grotesk': F('Space Grotesk'), 'IBM Plex Sans': F('IBM Plex Sans'),
    'Comic Neue': F('Comic Neue'), 'Kalam': F('Kalam'), 'Patrick Hand': F('Patrick Hand'),
    'Merriweather': SERIF('Merriweather'), 'Source Serif 4': SERIF('Source Serif 4'), 'Roboto Slab': SERIF('Roboto Slab'), 'DM Serif Display': SERIF('DM Serif Display'),
    'JetBrains Mono': MONOF('JetBrains Mono'), 'Fira Code': MONOF('Fira Code'), 'Orbitron': F('Orbitron'), 'Press Start 2P': F('Press Start 2P')
  };

  const ACCENTS = ['#4ee08a', '#14b8a6', '#7fd3ff', '#2f5bea', '#8b5cf6', '#e6449a', '#e0445a', '#ff7a45', '#f2b84b', '#f6d365'];

  const SECTION_TYPES = {
    donow: { label: 'Do Now', open: true, color: 'donow' },
    today: { label: 'Today', open: true, color: 'today' },
    readings: { label: 'Readings', open: true, color: 'readings' },
    nb: { label: 'NB Entry', open: true, color: 'nb' },
    exit: { label: 'Exit Ticket', open: false, color: 'exit' },
    assessment: { label: 'Assessment', open: true, color: 'assessment' },
    content_obj: { label: 'Content Objective', open: false, color: 'obj', carry: true },
    lang_obj: { label: 'Language Objective', open: false, color: 'obj', carry: true },
    reminder: { label: 'Reminder', open: true, color: 'reminder' },
    forward: { label: 'Looking Forward', open: true, color: 'reminder' },
    vocab: { label: 'Vocabulary', open: false, color: 'nb' },
    activity: { label: 'Activity', open: false, color: 'activity' },
    slide: { label: 'Slide', open: true, color: 'activity' },
    custom: { label: 'New section', open: true, color: 'custom' },
    note: { label: 'Teacher note', open: true, color: 'note', teacher: true }
  };

  // WCAG relative luminance of a hex color.
  function luminance(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return 0.5;
    const n = parseInt(m[1], 16);
    const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }

  const ICON_SIZES = { small: 1, medium: 1.5, large: 2, xl: 2.7 };
  const DENSITY = { compact: 0.6, comfortable: 1, spacious: 1.5, roomy: 1 };
  // A course's theme (preset + accent + fonts + scale) → the inline CSS variables for the agenda.
  function themeStyle(theme) {
    theme = theme || {};
    const t = THEMES[theme.preset] || THEMES.clean;
    const v = Object.assign({}, t.vars);
    if (theme.accent) {
      const bg = flatten(v.bg, '#808080'), surf = flatten(v.surface, bg), lab = flatten(v['label-bg'], surf);
      v.accent = theme.accent;
      v['accent-ink'] = inkOn(theme.accent);
      v['sec-donow'] = ensure(theme.accent, [surf, lab], 3);
      v.link = v.lesson = ensure(theme.accent, [surf, bg], 6);
      v['accent-text'] = ensure(theme.accent, [surf, bg], 4.5);
    }
    if (theme.headFont && FONTS[theme.headFont]) { v['head-font'] = FONTS[theme.headFont]; v['label-font'] = FONTS[theme.headFont]; }
    if (theme.bodyFont && FONTS[theme.bodyFont]) v['body-font'] = FONTS[theme.bodyFont];
    v.scale = String(Math.max(0.8, Math.min(1.6, +theme.scale || 1)));
    v.space = String(DENSITY[theme.density] || 1);
    v['icon-scale'] = String(ICON_SIZES[theme.iconSize || 'medium'] || 1.5);
    return Object.entries(v).map(([k, val]) => `--${k}:${val}`).join(';');
  }

  // Clean first: it's the default for new courses.
  const ORDERED = Object.assign({ clean: THEMES.clean }, THEMES);
  window.ClassbookThemes = { THEMES: ORDERED, ACCENTS, SECTION_TYPES, FONTS, themeStyle };
})();
