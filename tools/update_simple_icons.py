"""Refresh Classbook's bundled copy of Simple Icons (https://github.com/simple-icons/simple-icons, CC0).

Classbook ships every Simple Icons logo in data/simple-icons.json.gz, so logos work on school networks that block
outside sites. Run this when you want newer logos:

    # either download the npm package (needs npm):
    npm pack simple-icons && tar -xzf simple-icons-*.tgz          # makes ./package
    python3 tools/update_simple_icons.py package

    # or use a clone or downloaded ZIP of the GitHub repository:
    python3 tools/update_simple_icons.py path/to/simple-icons

Then run build.py. The file holds, for each logo: slug, title, brand color, SVG path (24x24) and other names.
"""
import gzip, json, pathlib, re, sys

def main(src):
    src = pathlib.Path(src)
    data_file = next((p for p in [src / 'data' / 'simple-icons.json', src / '_data' / 'simple-icons.json'] if p.exists()), None)
    if not data_file: sys.exit(f'No data/simple-icons.json under {src}. Point this at the simple-icons package or repository folder.')
    raw = json.loads(data_file.read_text(encoding='utf-8'))
    raw = raw['icons'] if isinstance(raw, dict) else raw
    version = ''
    pkg = src / 'package.json'
    if pkg.exists(): version = json.loads(pkg.read_text())['version']
    icons, skipped = [], []
    for x in raw:
        slug = x.get('slug')
        svg_file = src / 'icons' / f'{slug}.svg'
        if not slug or not svg_file.exists(): skipped.append(x.get('title')); continue
        svg = svg_file.read_text(encoding='utf-8')
        m = re.search(r'<path d="([^"]+)"', svg)
        if not m or 'viewBox="0 0 24 24"' not in svg: skipped.append(slug); continue
        aka = ' '.join(((x.get('aliases') or {}).get('aka') or []))
        icons.append([slug, x['title'], x.get('hex', '000000'), m.group(1), aka])
    out = {'source': 'https://github.com/simple-icons/simple-icons', 'license': 'CC0-1.0', 'version': version, 'icons': icons}
    dest = pathlib.Path(__file__).resolve().parent.parent / 'data' / 'simple-icons.json.gz'
    dest.write_bytes(gzip.compress(json.dumps(out, separators=(',', ':'), ensure_ascii=False).encode('utf-8'), 9))
    print(f'Wrote {len(icons)} logos (Simple Icons {version or "unknown version"}) to {dest} ({dest.stat().st_size // 1024} KB).')
    if skipped: print(f'Skipped {len(skipped)}: {", ".join(map(str, skipped[:10]))}{"…" if len(skipped) > 10 else ""}')

if __name__ == '__main__':
    if len(sys.argv) != 2: sys.exit(__doc__)
    main(sys.argv[1])
