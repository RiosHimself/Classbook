"""Classbook smoke test.

Builds the single-file preview and drives it in headless Chromium with Playwright, checking the main flows
end to end. No Google or Supabase account is needed: the preview uses browser storage and sample data.

Setup (once):   pip install playwright && python -m playwright install chromium
Run:            python3 build.py && python3 tests/smoke_test.py
Exit code 0 means every check passed.
"""
import asyncio, datetime, pathlib, sys
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
PREVIEW = (ROOT / 'dist' / 'preview.html').as_uri()
ICS = str(ROOT / 'tests' / 'fixtures' / 'sample-district.ics')
failures = []

def check(name, ok, detail=''):
    print(('PASS ' if ok else 'FAIL ') + name + (f'  ({detail})' if detail and not ok else ''))
    if not ok: failures.append(name)

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page(viewport={'width': 1400, 'height': 900})
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        # Freeze the clock so dates and countdowns are predictable.
        await page.clock.install(time=datetime.datetime(2026, 12, 15, 9, 30, 0))
        await page.goto(PREVIEW); await page.wait_for_timeout(1200)

        async def menu(item):
            await page.click('[data-act="course-menu"]'); await page.click(f'[data-pop="{item}"]'); await page.wait_for_timeout(250)

        # 1. The sample course loads with its units and days.
        check('sample course loads', await page.locator('.day-item').count() > 5)

        # 2. Editing: add a day, type in its first section, undo.
        before = await page.locator('.day-item').count()
        await page.click('.side-head [data-act="new-day"]'); await page.wait_for_timeout(500)
        check('new day added', await page.locator('.day-item').count() == before + 1)
        await page.click('.main .rich[contenteditable="true"] >> nth=0'); await page.keyboard.type('Smoke test text'); await page.wait_for_timeout(900)
        check('typing is saved', 'Smoke test text' in await page.evaluate("localStorage.getItem('classbook.demo.v1') || ''"))

        # 3. School calendar from an .ics file marks the right days off.
        await menu('calendar')
        await page.set_input_files('.dialog [data-calfile]', ICS); await page.wait_for_timeout(300)
        await page.click('.dialog .cal-card summary')
        off = await page.eval_on_selector_all('.dialog .cal-card .cal-ev', 'e => e.filter(x => x.querySelector("input").checked).map(x => x.querySelector(".cal-t").textContent)')
        check('calendar: holidays marked no school', any('Winter Recess' in t for t in off) and any('Martin Luther King' in t for t in off), off)
        check('calendar: early release is a school day', not any('Early Release' in t for t in off), off)
        # A second calendar (Google's US holidays, simulated in the preview) adds to the first instead of replacing it.
        await page.click('.dialog [data-gcal]'); await page.wait_for_timeout(300)
        await page.click('.dialog [data-gcalname="Holidays in the United States"]'); await page.wait_for_timeout(300)
        check('calendars: two calendars kept', await page.locator('.dialog .cal-card').count() == 2)
        await page.click('.dialog [data-ok]'); await page.wait_for_timeout(300)

        # 4. Countdown to MLK Day counts school days around winter recess.
        await menu('countdowns')
        await page.fill('.dialog [data-f=q]', 'king'); await page.click('.dialog [data-pickev]'); await page.wait_for_timeout(100)
        left = await page.inner_text('.dialog [data-out]')
        check('countdown: 16 school days to MLK Day', left.startswith('16 school days'), left)
        await page.click('.dialog [data-ok]'); await page.wait_for_timeout(300)

        # 5. Present mode: day navigation, countdown spotlight, typing in a dialog.
        await page.click('[data-act="present"]'); await page.wait_for_timeout(500)
        d0 = await page.inner_text('.stage .agenda-head h2')
        await page.keyboard.press('ArrowLeft'); await page.wait_for_timeout(200)
        check('present: ← goes to the previous day', await page.inner_text('.stage .agenda-head h2') != d0)
        await page.click('.present-hud .hud-cd'); await page.wait_for_timeout(1800)
        check('present: countdown spotlight opens', await page.locator('.cd-spot').count() == 1)
        await page.keyboard.press('Escape'); await page.wait_for_timeout(400)
        check('present: Esc closes only the spotlight', await page.locator('.cd-spot').count() == 0 and await page.locator('.present').count() == 1)
        await page.keyboard.press('t'); await page.wait_for_timeout(200)
        await page.click('.dialog [data-f=label]'); await page.keyboard.type('Do Now work')
        check('present: Space types in dialogs', await page.input_value('.dialog [data-f=label]') == 'Do Now work')
        await page.keyboard.press('Escape'); await page.wait_for_timeout(200)

        # 6. Name picker and groups (rosters stay in this browser only).
        await page.keyboard.press('r'); await page.wait_for_timeout(200)
        await page.fill('.dialog [data-f=names]', '\n'.join(['Avery', 'Blake', 'Carmen', 'Dante', 'Elena', 'Farah', 'Gabe']))
        await page.click('.dialog [data-nsave]'); await page.click('.dialog [data-nt="groups"]'); await page.click('.dialog [data-gs="3"]'); await page.wait_for_timeout(200)
        sizes = await page.eval_on_selector_all('.dialog .nm-group', 'e => e.map(g => g.querySelectorAll("span").length)')
        check('groups: 7 students in groups of 3', sorted(sizes) == [3, 4] or sorted(sizes) == [2, 2, 3], sizes)
        course = await page.evaluate("localStorage.getItem('classbook.demo.v1') || ''")
        check('rosters are not saved with the course', 'Carmen' not in course)
        await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.wait_for_timeout(300)

        # 7. Standards coverage dashboard: sample tags, then every view renders and ‹ › cycles through them.
        await menu('standards'); await page.click('.dialog [data-stab="coverage"]'); await page.click('.dialog [data-covsample]'); await page.wait_for_timeout(300)
        seen = []
        for _ in range(6):
            seen.append(await page.get_attribute('.dialog [data-covview][aria-selected="true"]', 'data-covview'))
            await page.click('.dialog [data-covstep="1"]'); await page.wait_for_timeout(100)
        check('coverage: six views cycle', len(set(seen)) == 6, seen)
        kpi = await page.inner_text('.dialog .cov-kpis')
        check('coverage: some standards covered, some not', 'not yet' in kpi and not kpi.startswith('0%'), kpi)
        await page.keyboard.press('Escape'); await page.wait_for_timeout(200)

        # 8. Brand logos are bundled (no internet needed): insert one into a section and check it's saved with the course.
        await page.click('.main .rich[contenteditable="true"] >> nth=0'); await page.keyboard.press('End')
        await page.click('.formatbar [data-cmd="icon"]'); await page.click('.dialog [data-tab="brands"]'); await page.wait_for_timeout(1500)
        await page.fill('.dialog [data-q]', 'wireshark'); await page.wait_for_timeout(200)
        await page.click('.dialog [data-ref="c:wireshark"]'); await page.wait_for_timeout(1200)
        check('logos: inserted and drawn', await page.locator('.main i[data-icon="c:wireshark"] svg path').count() == 1)
        check('logos: saved with the course', '"wireshark":["Wireshark"' in await page.evaluate("localStorage.getItem('classbook.demo.v1') || ''"))

        # 9. Student view hides drafts and teacher-only sections.
        await page.click('text=Student view'); await page.wait_for_timeout(500)
        check('student view renders', await page.locator('[contenteditable="true"]').count() == 0)

        check('no JavaScript errors', not errors, errors[:3])

        # 10. Setup wizard: an unconfigured site opens it, and it hands back the site with config.js filled in.
        import functools, http.server, io, threading, zipfile
        class Quiet(http.server.SimpleHTTPRequestHandler):
            def log_message(self, *a): pass
        srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT / 'dist' / 'site')))
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        site = f'http://127.0.0.1:{srv.server_address[1]}/'
        ctx = await browser.new_context(accept_downloads=True); w = await ctx.new_page(); werr = []; w.on('pageerror', lambda e: werr.append(str(e)))
        await ctx.route('https://www.googleapis.com/**', lambda r: r.fulfill(status=404, content_type='application/json', body='{"error":{"code":404}}'))
        await w.goto(site); await w.wait_for_timeout(600)
        check('setup: unconfigured site opens the wizard', w.url.endswith('setup.html'), w.url)
        await w.click('[data-path=drive]')
        await w.fill('[data-f=projectId]', 'classbook-482913'); await w.click('[data-act=next]')
        check('setup: links open the right project', 'project=classbook-482913' in (await w.get_attribute('.step .go', 'href') or ''))
        await w.check('[data-done=apis]'); await w.click('[data-act=next]'); await w.check('[data-done=consent]'); await w.click('[data-act=next]')
        await w.fill('[data-f=clientId]', '123456789012-abc.apps.googleusercontent.com'); await w.wait_for_timeout(600); await w.click('[data-act=next]')
        await w.fill('[data-f=apiKey]', 'AIza' + 'B' * 35); await w.wait_for_timeout(900)
        check('setup: API key checked live', 'accepted' in await w.inner_text('[data-check=apiKey]'))
        await w.click('[data-act=next]'); await w.click('[data-act=next]')  # skip the sign-in test
        async with w.expect_download() as d: await w.click('[data-act=zip]')
        z = zipfile.ZipFile(await (await d.value).path()); cfg = z.read('config.js').decode()
        check('setup: zip has the whole site', 'index.html' in z.namelist() and 'data/simple-icons.bin' in z.namelist())
        check('setup: config.js filled in', "GOOGLE_APP_ID: '123456789012'" in cfg and 'AIza' + 'B' * 35 in cfg)
        check('setup: no JavaScript errors', not werr, werr[:3])
        srv.shutdown(); await browser.close()

asyncio.run(main())
print(f"\n{'All checks passed.' if not failures else str(len(failures)) + ' check(s) failed: ' + ', '.join(failures)}")
sys.exit(1 if failures else 0)
