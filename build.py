"""Classbook build script. No dependencies: plain Python 3, no npm, no bundler.

Builds two outputs:
   dist/site/            the deployable static site (index.html + js/ + styles.css + data/ + config.js).
                         Upload this folder to any static host (Netlify, GitHub Pages, Cloudflare Pages…).
   dist/preview.html     a single-file offline preview: everything inlined, demo storage (localStorage),
                         and sample Google data so imports and calendars can be tried without Google.

Usage:  python3 build.py
If a config.js exists next to this file it is copied into the site; otherwise the empty config.example.js is.
Keep your real config.js out of git (see .gitignore): it holds your project's IDs, not secrets, but it's yours."""
import os, shutil, pathlib, json
R = pathlib.Path(__file__).parent; S = R / 'src'; D = R / 'dist'
head = (S / 'head.html').read_text()
css = (S / 'styles.css').read_text()
# Script order matters: later files use globals defined by earlier ones (icons → themes → slides → Google helpers → storage → app).
js = {n: (S / n).read_text() for n in ['icons.js', 'standards-lib.js', 'themes.js', 'slides.js', 'google.js', 'gas.js', 'gdrive.js', 'gslides.js', 'gslides-sample.js', 'drivestore.js', 'store.js', 'app.js']}
# The sample courses (AP Cybersecurity and Computer Science) that a new account can load with one click.
seed = (R / 'data' / 'seed.js').read_text()
shutil.rmtree(D, ignore_errors=True); (D / 'site' / 'js').mkdir(parents=True); (D / 'site' / 'data').mkdir()
# ---- the deployable site: separate files, loaded with <script src> ----
# A site that isn't set up yet (empty config.js) opens the setup wizard instead, unless it's a student link or ?demo.
SETUP_REDIRECT = ("(function(){var c=window.CLASSBOOK_CONFIG||{},ok=c.STORAGE==='supabase'?(c.SUPABASE_URL&&c.SUPABASE_ANON_KEY):c.GOOGLE_CLIENT_ID;"
                  "if(!ok&&/^https?:$/.test(location.protocol)&&!/[?&](demo|s)(=|&|$)/.test(location.search))location.replace('setup.html');})();")
site = f"""<!DOCTYPE html>
<html lang="en">
<head>
{head}<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
<link rel="stylesheet" href="styles.css">
</head>
<body>
<div id="app"></div>
<script src="config.js"></script>
<script>{SETUP_REDIRECT}</script>
<script src="data/seed.js"></script>
<script src="js/icons.js"></script>
<script src="js/standards-lib.js"></script>
<script src="js/themes.js"></script>
<script src="js/slides.js"></script>
<script src="js/google.js"></script>
<script src="js/gdrive.js"></script>
<script src="js/gslides.js"></script>
<script src="js/drivestore.js"></script>
<script src="js/store.js"></script>
<script src="js/app.js"></script>
</body>
</html>
"""
(D / 'site' / 'index.html').write_text(site)
(D / 'site' / 'styles.css').write_text(css)
# gslides-sample.js is preview-only sample data, so it isn't shipped with the site.
for n, t in js.items():
    if n != 'gslides-sample.js': (D / 'site' / 'js' / n).write_text(t)
(D / 'site' / 'data' / 'seed.js').write_text(seed)
# Simple Icons, bundled (tools/update_simple_icons.py refreshes it): the compressed set for modern browsers, and an
# uncompressed copy for browsers without DecompressionStream. The app loads them only when the logo picker needs them.
import base64, gzip
si_gz = (R / 'data' / 'simple-icons.json.gz').read_bytes()
(D / 'site' / 'data' / 'simple-icons.bin').write_bytes(si_gz)
(D / 'site' / 'data' / 'simple-icons.json').write_bytes(gzip.decompress(si_gz))
cfg = R / 'config.js'
(D / 'site' / 'config.js').write_text(cfg.read_text() if cfg.exists() else (S / 'config.example.js').read_text())
# ---- the single-file preview: everything inlined, empty config so it runs in demo mode ----
# Inlined scripts must not contain a literal </script, or the browser would end the tag early.
safe = lambda t: t.replace('</script', '<\\/script')
preview = f"""<!DOCTYPE html>
<html lang="en">
<head>
{head}<style>
{css}
</style>
</head>
<body>
<div id="app"></div>
<script>window.CLASSBOOK_CONFIG = {{}};</script>
<script type="text/plain" id="cb-simpleicons">{base64.b64encode(si_gz).decode()}</script>
<script>{safe(seed)}</script>
<script>{safe(js['icons.js'])}</script>
<script>{safe(js['standards-lib.js'])}</script>
<script>{safe(js['themes.js'])}</script>
<script>{safe(js['slides.js'])}</script>
<script>{safe(js['google.js'])}</script>
<script>{safe(js['gdrive.js'])}</script>
<script>{safe(js['gslides.js'])}</script>
<script>{safe(js['gslides-sample.js'])}</script>
<script>{safe(js['store.js'])}</script>
<script>{safe(js['app.js'])}</script>
</body>
</html>
"""
(D / 'preview.html').write_text(preview)
print('built', len(preview), 'bytes preview')

# ---- the setup wizard: setup.html on the site, plus a single-file copy to look at ----
setup_css = (S / 'setup.css').read_text(); setup_js = (S / 'setup.js').read_text()
sql = (R / 'supabase' / 'schema.sql').read_text()
setup_head = """<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Set up Classbook</title>
<meta name="robots" content="noindex">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&display=swap">"""
setup_body = '<header class="top"><span class="mark" aria-hidden="true">C</span>Classbook</header>\n<main id="setup"></main>'
(D / 'site' / 'setup.html').write_text(f"""<!DOCTYPE html>
<html lang="en">
<head>
{setup_head}
<link rel="stylesheet" href="setup.css">
</head>
<body>
{setup_body}
<script src="config.js"></script>
<script src="js/setup.js"></script>
</body>
</html>
""")
(D / 'site' / 'setup.css').write_text(setup_css)
(D / 'site' / 'js' / 'setup.js').write_text(setup_js)
(D / 'site' / 'data' / 'setup.sql').write_text(sql)
(D / 'setup-preview.html').write_text(f"""<!DOCTYPE html>
<html lang="en">
<head>
{setup_head}
<style>
{setup_css}
</style>
</head>
<body>
{setup_body}
<script>window.CLASSBOOK_CONFIG = {{}}; window.CLASSBOOK_SETUP_SQL = {json.dumps(sql)};</script>
<script>{safe(setup_js)}</script>
</body>
</html>
""")
# files.json: every file of the site, so the wizard can hand back the whole site as one zip.
site_files = sorted(str(f.relative_to(D / 'site')).replace(os.sep, '/') for f in (D / 'site').rglob('*') if f.is_file())
(D / 'site' / 'files.json').write_text(json.dumps(site_files + ['files.json']))


# ---- the Google Sites version: one HTML file that the Apps Script web app (apps-script/Code.gs) serves ----
# Code.gs puts window.CLASSBOOK_GAS where the marker is. No logo set inside (Code.gs fetches it when needed)
# and no outside scripts, so it works on school networks that block other sites. It's written into the
# repository's apps-script folder too, because Code.gs loads it from GitHub.
gas_order = ['icons.js', 'standards-lib.js', 'themes.js', 'slides.js', 'google.js', 'gas.js', 'gdrive.js', 'gslides.js', 'drivestore.js', 'store.js', 'app.js']
gas_html = f"""<!DOCTYPE html>
<html lang="en">
<head>
{head}<style>
{css}
</style>
</head>
<body>
<div id="app"></div>
<script>/*__CLASSBOOK_GAS__*/</script>
<script>window.CLASSBOOK_CONFIG = {{ STORAGE: 'drive', GOOGLE_CLIENT_ID: 'apps-script' }};</script>
<script>{safe(seed)}</script>
""" + ''.join(f'<script>{safe(js[n])}</script>\n' for n in gas_order) + """</body>
</html>
"""
(D / 'apps-script').mkdir(exist_ok=True)
for name in ['Code.gs', 'appsscript.json']: shutil.copy(R / 'apps-script' / name, D / 'apps-script' / name)
(D / 'apps-script' / 'Classbook.html').write_text(gas_html)
(R / 'apps-script' / 'Classbook.html').write_text(gas_html)
print('built', len(gas_html), 'bytes Google Sites version')