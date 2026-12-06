// The top bar in a real browser:  npm i --no-save playwright-core   (once)  then  node --test tests/*.test.mjs
// Skipped when playwright-core or Chrome is not there.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
let chromium = null;
try { ({ chromium } = await import('playwright-core')); } catch (e) { }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
const server = http.createServer(async (req, res) => {
  try {
    const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
    const b = await readFile(join(ROOT, p === '/' ? 'index.html' : p));
    res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); res.end(b);
  } catch (e) { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = process.env.TRIP_URL || 'http://127.0.0.1:' + server.address().port + '/index.html';
let browser = null;
if (chromium) { try { browser = await chromium.launch({ channel: 'chrome', downloadsPath: `/tmp/scratch-map-test-dl-${process.pid}` }); } catch (e) { try { browser = await chromium.launch({ downloadsPath: `/tmp/scratch-map-test-dl-${process.pid}` }); } catch (e2) { } } }
const skip = browser ? false : 'playwright-core or Chrome is not available';
test.after(async () => { if (browser) await browser.close(); server.close(); });

// Every button of the top bar is whole and on the screen: phones of 360, 375 and 390 points (and 320), both languages, the page
// as the template ships it (with "Post on X") and as it is where that button is switched off, with the address of a long site name.
test('top bar: every button is completely on the screen, on phones of 360, 375 and 390 wide, in both languages, with or without "Post on X"', { skip }, async () => {
  for (const width of [320, 360, 375, 390]) for (const lang of ['en', 'zh']) for (const x of [true, false]) for (const host of ['', 'a-long-site-name.example.com']) {
    const ctx = await browser.newContext({ viewport: { width, height: 740 }, isMobile: true, hasTouch: true }), page = await ctx.newPage();
    await page.goto(base + '?still=1&theme=light&lang=' + lang);
    await page.waitForFunction(() => window.__been && document.querySelector('#load').hidden);
    await page.evaluate(([x, host]) => { document.querySelector('#xpost').hidden = !x; if (host) document.querySelector('#home').textContent = '← ' + host; }, [x, host]);
    await page.waitForTimeout(150);
    const r = await page.evaluate(() => ({
      w: innerWidth, doc: document.documentElement.scrollWidth,
      items: [...document.querySelectorAll('#top > *')].filter(e => !e.hidden && e.getBoundingClientRect().width > 0 && !e.classList.contains('sp')).map(e => { const b = e.getBoundingClientRect(); return { id: e.id, l: b.left, r: b.right, w: b.width, cut: e.scrollWidth > e.clientWidth + 1, text: e.textContent }; }),
    }));
    const where = `${width} ${lang} xpost=${x} host=${host || 'default'}`;
    assert.ok(r.doc <= r.w, where + ': the page is wider than the screen');
    assert.deepEqual(r.items.map(i => i.id).filter(Boolean), ['home', 'aboutb', 'share'].concat(x ? ['xpost'] : [], ['theme', 'lang']), where + ': the buttons');
    for (const i of r.items) {
      assert.ok(i.l >= 0 && i.r <= r.w, `${where}: ${i.id} is off the screen (${Math.round(i.l)}..${Math.round(i.r)} of ${r.w})`);
      if (i.id !== 'home') assert.ok(!i.cut, `${where}: ${i.id} is cut`);
    }
    for (let k = 1; k < r.items.length; k++) assert.ok(r.items[k].l >= r.items[k - 1].r - 0.5, `${where}: ${r.items[k].id} overlaps ${r.items[k - 1].id}`);
    const home = r.items[0]; assert.ok(home.w >= 28, `${where}: the address is squeezed to nothing`);
    await ctx.close();
  }
});
