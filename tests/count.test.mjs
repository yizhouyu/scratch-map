// The count: "1 country or territory" (never "1 countries"), and on a phone the key and the big count never touch the buttons or the map.
//   node --test tests/count.test.mjs   (the page part needs  npm i --no-save playwright-core  and Chrome; skipped without)
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { T } from '../i18n.js';
import { encode } from '../mine.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
let chromium = null;
try { ({ chromium } = await import('playwright-core')); } catch (e) { }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
const server = http.createServer(async (req, res) => {
  try {
    const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
    const f = p.endsWith('/') ? p + 'index.html' : p, b = await readFile(join(ROOT, f));
    res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); res.end(b);
  } catch (e) { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port + '/';
let browser = null;
if (chromium) { try { browser = await chromium.launch({ channel: 'chrome', downloadsPath: `/tmp/scratch-map-test-dl-${process.pid}` }); } catch (e) { try { browser = await chromium.launch({ downloadsPath: `/tmp/scratch-map-test-dl-${process.pid}` }); } catch (e2) { } } }
const skip = browser ? false : 'playwright-core or Chrome is not available';
test.after(async () => { if (browser) await browser.close(); server.close(); });

const BAD = /\b1 (countries|states|provinces|divisions|territories|country or territories)\b/i;

test('words: a count of one is never plural, in the line under the number, the post and the key note', () => {
  const en = T.en;
  for (const v of ['world', 'us', 'cn']) {
    const s = { n: 1, both: 1, me: 0, wife: 0, shownBoth: 1, together: 1, pct: 1, land: '<1', extra: [] };
    for (const view of ['all', 'mine', 'hers', 'both', 'me', 'wife']) {
      for (const text of [en.sub(v, { ...s, view }, '', false), en.sub(v, { ...s, view }, '', true), en.xText(v, { ...s, view }, '')]) assert.ok(!BAD.test(text) && /\b1 [a-z-]+/.test(text) && !/ 1 (countries|states|provinces|divisions)/.test(text), v + ' ' + view + ': ' + text);
    }
    assert.ok(!/ 1 (states|divisions)/.test(en.summary(v === 'world' ? 'cn' : v, 1, 0, 0, false)), en.summary(v, 1, 0, 0, false));
    assert.ok(!BAD.test(en.mine.sub(v, { ...s, n: 1 }, false)), en.mine.sub(v, { ...s, n: 1 }, false));
  }
  assert.equal(en.unit1.world, 'country or territory'); // the big count of exactly one
  assert.equal(T.zh.unit1, undefined); // Chinese has no plural
});

const unit = page => page.evaluate(() => document.querySelector('#num').textContent + ' ' + document.querySelector('#unit').textContent);
const ready = async page => { await page.waitForFunction(() => window.__been && document.querySelector('#load').hidden); await page.waitForTimeout(250); };

test('a map with one place: "1 country or territory" on the page (a shared map) and the plural for two', { skip }, async () => {
  const hash = n => '#' + encode({ duo: false, a: '', b: '', marks: new Map(['JPN', 'FRA'].slice(0, n).map(id => [id, 1])) }).replace(/^#/, '');
  for (const [n, want] of [[1, /^1 country or territory$/], [2, /^2 countries & territories$/]]) {
    const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true }), page = await ctx.newPage();
    await page.goto(base + 'make/?still=1&theme=light&lang=en' + hash(n)); await ready(page);
    const u = await unit(page); assert.match(u, want, u);
    assert.ok(!BAD.test(await page.evaluate(() => document.body.innerText)), 'page text');
    await ctx.close();
  }
});

// The key (the three kinds and their counts) has the whole first row of the bar; the buttons are in the second: the counts never run under them
test('phone, the owner\'s map, 320 to 400 wide, en and zh: the key, the big count and the map never touch the buttons; nothing makes the page wider', { skip }, async () => {
  for (const width of [320, 340, 360, 375, 390, 400]) for (const lang of ['en', 'zh']) for (const height of [640, 740, 844]) {
    const ctx = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true }), page = await ctx.newPage();
    await page.goto(base + '?still=1&theme=light&lang=' + lang); await ready(page);
    const r = await page.evaluate(() => {
      const b = s => { const r = document.querySelector(s).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
      const hit = (a, c) => a.l < c.r && c.l < a.r && a.t < c.b && c.t < a.b;
      const btn = [...document.querySelectorAll('#zoom button')].filter(e => getComputedStyle(e).display !== 'none').map(e => e.getBoundingClientRect());
      const items = [...document.querySelectorAll('#legend .l1 > *')].map(e => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); }); // (what is drawn: swatch, name and count, not the taller box a finger may press)
      const num = b('#stat'), map = b('#map'), tabs = b('#trow');
      return {
        doc: document.documentElement.scrollWidth, w: innerWidth,
        keyHitsButtons: items.some(i => btn.some(z => hit({ l: i.left, r: i.right, t: i.top, b: i.bottom }, { l: z.left, r: z.right, t: z.top, b: z.bottom }))),
        keyOut: items.some(i => i.right > innerWidth - 8 + 0.5),
        numHitsMap: hit(num, map), numHitsTabs: hit(num, tabs), numOut: num.r > innerWidth - 16 + 0.5 || num.l < 0,
        zoomInMap: btn.every(z => z.left >= map.l && z.right <= map.r && z.top >= map.t && z.bottom <= map.b),
        n: items.length,
      };
    });
    const tag = `${width}x${height} ${lang}`;
    assert.equal(r.doc, r.w, tag + ': the page is wider than the screen');
    assert.equal(r.n, 3, tag);
    assert.ok(!r.keyHitsButtons, tag + ': a kind of the key runs under + or the whole-map button');
    assert.ok(!r.keyOut, tag + ': the key runs past the edge');
    assert.ok(!r.numHitsMap && !r.numHitsTabs && !r.numOut, tag + ': the big count touches the map or the tabs ' + JSON.stringify(r));
    assert.ok(r.zoomInMap, tag + ': the buttons are not whole inside the map');
    await ctx.close();
  }
});

test('the big number is the final one from the start: no counting up past numbers the line under it does not say', { skip }, async () => {
  for (const q of ['', '?v=us', '?v=cn']) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.addInitScript(() => {
      window.__nums = [];
      new MutationObserver(() => { const n = document.querySelector('#num'); if (n && n.textContent && window.__nums[window.__nums.length - 1] !== n.textContent) window.__nums.push(n.textContent); })
        .observe(document, { subtree: true, childList: true, characterData: true });
    });
    await page.goto(base + q);
    await ready(page);
    await page.waitForTimeout(3200); // the colours come in for about 2.6 s
    if (!q) { await page.click('#t-us'); await page.waitForTimeout(3200); }
    const seen = await page.evaluate(() => window.__nums);
    const final = await page.evaluate(() => document.querySelector('#num').textContent);
    const sub = await page.evaluate(() => document.querySelector('#sub').textContent);
    assert.ok(sub.includes(final), q + ': the line under the number says ' + final + ': ' + sub);
    assert.ok(seen.every(n => Number(n) > 0), q + ': never 0 or a part of the way: ' + seen.join(', '));
    assert.ok(seen.length <= (q ? 1 : 2), q + ': one number per map: ' + seen.join(', '));
    await page.close();
  }
});
