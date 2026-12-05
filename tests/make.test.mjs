// "Make your own map" in a real browser:  npm i --no-save playwright-core   (once)  then  node --test tests/*.test.mjs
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
    let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
    if (p.endsWith('/')) p += 'index.html';
    const b = await readFile(join(ROOT, p));
    res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); res.end(b);
  } catch (e) { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port + '/';
let browser = null;
if (chromium) { try { browser = await chromium.launch({ channel: 'chrome' }); } catch (e) { try { browser = await chromium.launch(); } catch (e2) { } } }
const skip = browser ? false : 'playwright-core or Chrome is not available';
test.after(async () => { if (browser) await browser.close(); server.close(); });

const DESKTOP = { viewport: { width: 1280, height: 800 }, acceptDownloads: true };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const ready = page => page.waitForFunction(() => window.__been && window.__been.map && document.querySelector('#load').hidden).then(() => page.waitForTimeout(300));
async function open(opts, path) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)|ERR_/.test(m.text())) errors.push(m.text()); });
  await page.goto(base + path); await ready(page);
  return { page, ctx, errors, go: async p => { await page.goto(base + p); await ready(page); } };
}
const bits = (page, id) => page.evaluate(id => window.__been.mine().marks.get(id) || 0, id);
const spot = (page, id) => page.evaluate(id => {
  const { scenes, S, map } = window.__been, f = scenes[S.view].byPid.get(id), st = map.state(), b = document.querySelector('#map').getBoundingClientRect();
  return { x: b.x + f.c[0] * st.k + st.tx, y: b.y + f.c[1] * st.k + st.ty };
}, id);
const tapOn = async (page, touch, id) => { const p = await spot(page, id); if (touch) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y); await page.waitForTimeout(350); };
// where everything is: marking a place may change colours, numbers and the bar over the list, never where anything sits
const layout = page => page.evaluate(() => {
  const q = n => Math.round(n * 10) / 10, st = window.__been.map.state();
  const r = s => [...document.querySelectorAll(s)].slice(0, 12).map(e => { const b = e.getBoundingClientRect(); return [s, q(b.x), q(b.y), q(b.width), q(b.height)].join(' '); });
  return { boxes: ['#top', '#head', '#stage', '#map', '#side', '#mk', '#pick', '#find', '#legend', '#acts', '#list li'].flatMap(r), scroll: [scrollX, scrollY, document.querySelector('#side').scrollTop, document.documentElement.scrollHeight], view: [st.k.toFixed(4), Math.round(st.tx), Math.round(st.ty)] };
});
const SHARED = 'make/?still=1#m=1.AAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAIDAAAAAAAAM.gAAAAAAQ&a=%E5%B0%8F%E6%98%8E&b=Kate';

test('no # in the address: the map of visited.js, as before; the link under the list opens the maker', { skip }, async () => {
  const { page, ctx, errors } = await open(DESKTOP, '?still=1&lang=zh');
  assert.equal(await page.evaluate(() => window.__been.MODE), 'own');
  assert.ok(await page.evaluate(() => !document.body.classList.contains('mine') && document.querySelector('#mk').hidden && !document.querySelector('#acts') && location.hash === ''));
  assert.equal(await page.getAttribute('#srca', 'href'), '#make');
  await page.click('#srca'); await ready(page);
  assert.equal(await page.evaluate(() => window.__been.MODE), 'make');
  assert.deepEqual(errors, []); await ctx.close();
});

for (const [name, opts] of [['desktop', DESKTOP], ['phone', PHONE]]) {
  const touch = !!opts.hasTouch;
  test(`${name}: each tap moves a place on one kind (me, the other, both, not yet), and nothing on the page moves`, { skip }, async () => {
    for (const lang of ['zh', 'en']) for (const [v, id] of [['world', 'MEX'], ['us', 'US-TX'], ['cn', 'CN-SC']]) {
      const { page, ctx, errors } = await open(opts, `?still=1&theme=light&lang=${lang}&v=${v}#make`);
      const before = await layout(page), seen = [];
      for (let i = 0; i < 4; i++) { await tapOn(page, touch, id); seen.push(await bits(page, id)); assert.deepEqual(await layout(page), before, `${lang} ${v}: tap ${i + 1} moved something`); }
      assert.deepEqual(seen, [1, 2, 3, 0], `${lang} ${v}`);
      await page.$eval('#list .mrow .pk button[data-b="3"]', b => b.click()); await page.waitForTimeout(150); // (a direct click: page.click would scroll it into view itself)
      assert.deepEqual(await layout(page), before, `${lang} ${v}: a button in the list moved something`);
      await page.$eval('#pick .x', b => b.click()); await page.waitForTimeout(150);
      assert.deepEqual(await layout(page), before, `${lang} ${v}: closing the bar moved something`);
      assert.deepEqual(errors, []); await ctx.close();
    }
  });
}

test('numbers, a state marks its country, search, the draft survives a reload', { skip }, async () => {
  const { page, ctx, errors, go } = await open(DESKTOP, '?still=1&lang=zh&v=us#make');
  await tapOn(page, false, 'US-TX'); await tapOn(page, false, 'US-TX');
  assert.deepEqual([await bits(page, 'US-TX'), await bits(page, 'USA')], [2, 3], 'marking Texas (me, then the other) marks the United States for both');
  await page.click('#t-world'); await page.waitForTimeout(300);
  for (const [id, b] of [['JPN', 3], ['FRA', 1], ['ITA', 2], ['MEX', 3]]) await page.click(`#list .mrow[data-id="${id}"] .pk button[data-b="${b}"]`);
  const n = await page.evaluate(() => ({ n: document.querySelector('#num').textContent, lg: [...document.querySelectorAll('#legend .lg b')].map(b => b.textContent).join(' '), sub: document.querySelector('#sub').textContent }));
  assert.equal(n.n, '5'); assert.equal(n.lg, '3 1 1'); assert.match(n.sub, /合起来去过 5 个国家和地区，占联合国 193 个会员国的 2.6%/);
  assert.equal(await page.locator('#list .mrow[data-id="TWN"]').count(), 0, 'Taiwan is part of China, not a place of its own');
  await page.fill('#findq', 'monaco'); await page.waitForTimeout(100);
  assert.deepEqual(await page.$$eval('#list .mrow', r => r.map(e => e.dataset.id)), ['MCO'], 'a small country is found by name');
  await page.fill('#findq', '摩纳'); await page.waitForTimeout(100);
  assert.deepEqual(await page.$$eval('#list .mrow', r => r.map(e => e.dataset.id)), ['MCO'], '…in Chinese too');
  await go('?still=1&lang=zh#make');
  assert.deepEqual([await bits(page, 'JPN'), await bits(page, 'US-TX')], [3, 2], 'the draft is still there after a reload');
  assert.deepEqual(errors, []); await ctx.close();
});

test('a name with markup in it is only ever text', { skip }, async () => {
  const { page, ctx, errors } = await open(DESKTOP, '?still=1&lang=zh#make');
  await page.evaluate(() => { window.__x = 0; });
  await page.fill('#name-a', '<img src=x onerror="window.__x=1">'); await page.waitForTimeout(300);
  await page.click('#aboutb'); await page.waitForTimeout(200);
  const r = await page.evaluate(() => ({ x: window.__x, img: document.querySelectorAll('#head img, #about img, #legend img, #pick img:not(.flag), #list img').length, h: document.querySelector('#h').textContent, a: window.__been.mine().a }));
  assert.equal(r.x, 0); assert.equal(r.img, 0); assert.ok(r.h.startsWith('<img src=x o'), r.h); assert.equal([...r.a].length, 12);
  assert.deepEqual(errors, []); await ctx.close();
});

test('copy the link, post to X, save the picture, open the link: the same map, read-only; edit this one', { skip }, async () => {
  const { page, ctx, errors, go } = await open(DESKTOP, '?still=1&lang=zh#make');
  await page.evaluate(() => { window.__tracked = []; addEventListener('been:track', e => window.__tracked.push(e.detail)); });
  for (const [id, b] of [['JPN', 3], ['FRA', 1], ['ITA', 2], ['MEX', 3]]) await page.click(`#list .mrow[data-id="${id}"] .pk button[data-b="${b}"]`);
  await page.fill('#name-a', '小明'); await page.fill('#name-b', 'Kate'); await page.waitForTimeout(200);
  await page.evaluate(() => { window.__copied = null; navigator.clipboard.writeText = t => { window.__copied = t; return Promise.resolve(); }; window.open = u => { window.__opened = u; }; });
  await page.click('#actcopy'); await page.waitForTimeout(100);
  const link = await page.evaluate(() => window.__copied), want = await page.evaluate(() => window.__been.M.shareUrl(window.__been.mine()));
  assert.equal(link, want); assert.match(link, /\/make\/#m=1\.[^?]*&a=%E5%B0%8F%E6%98%8E&b=Kate$/);
  await page.click('#actx');
  const x = new URL(await page.evaluate(() => window.__opened));
  assert.equal(x.origin + x.pathname, 'https://x.com/intent/post'); assert.equal(x.searchParams.get('url'), want);
  assert.equal(x.searchParams.get('text'), '我们俩去过 4 个国家和地区，其中 2 个两个人都去过。做一张你们俩的旅行地图：', 'and no handle: this copy is not on the author\'s site');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#actimg')]);
  const png = await readFile(await dl.path());
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [2400, 1260], 'a 1200x630 picture at twice the pixels');
  assert.equal(dl.suggestedFilename(), '旅行地图.png');
  assert.deepEqual(await page.evaluate(() => window.__tracked), [{ name: 'share_copy' }, { name: 'share_x' }, { name: 'share_image' }], 'only the name of the action, never a place or a name');
  // a new tab, with the link
  const mine = await page.evaluate(() => [...window.__been.mine().marks].sort().join());
  const tab = await ctx.newPage(); await tab.goto(link.replace(/^.*\/make\//, base + 'make/?still=1&lang=zh')); await ready(tab);
  const v = await tab.evaluate(() => ({ mode: window.__been.MODE, m: [...window.__been.mine().marks].sort().join(), h: document.querySelector('#h').textContent, pk: document.querySelectorAll('.pk').length, mk: document.querySelector('#mk').hidden, cta: [...document.querySelectorAll('#cta button')].map(b => b.textContent), tabs: document.querySelector('#tabs').hidden, rows: document.querySelectorAll('#list .row').length, num: document.querySelector('#num').textContent }));
  assert.deepEqual(v, { mode: 'view', m: mine, h: '小明和Kate去过的地方', pk: 0, mk: true, cta: ['做一张自己的', '在这张基础上改'], tabs: true, rows: 4, num: '4' }, 'the same map, read-only, no tabs for the empty US and China maps');
  const p = await spot(tab, 'JPN'); await tab.mouse.click(p.x, p.y); await tab.waitForTimeout(300);
  assert.equal(await bits(tab, 'JPN'), 3, 'a tap on a shared map changes nothing');
  assert.match(await tab.textContent('#pick'), /日本两人都去过/);
  // edit this one: it becomes the draft; the draft before it comes back with one tap
  await tab.evaluate(() => localStorage.setItem('been.mine', JSON.stringify({ duo: true, a: '', b: '', marks: { BRA: 1 } })));
  await tab.click('#ctaremix'); await ready(tab);
  assert.equal(await tab.evaluate(() => window.__been.MODE), 'make');
  assert.equal(await tab.evaluate(() => [...window.__been.mine().marks].sort().join()), mine);
  await tab.click('#pick .go'); await tab.waitForTimeout(300);
  assert.equal(await tab.evaluate(() => [...window.__been.mine().marks].join()), 'BRA,1', 'the old draft is back');
  assert.deepEqual(errors, []); await ctx.close();
});

test('one person: two kinds, one colour, and no word for a second person anywhere', { skip }, async () => {
  for (const lang of ['zh', 'en']) {
    const { page, ctx, errors } = await open(DESKTOP, `?still=1&lang=${lang}#make`);
    await page.click('#mk .segs button:not([data-duo="1"])'); await page.waitForTimeout(200);
    const before = await layout(page), seen = [];
    for (let i = 0; i < 3; i++) { await tapOn(page, false, 'MEX'); seen.push(await bits(page, 'MEX')); }
    assert.deepEqual(seen, [1, 0, 1]); assert.deepEqual(await layout(page), before);
    assert.equal(await page.locator('#legend .lg').count(), 2); assert.equal(await page.locator('#list .mrow:first-child .pk button').count(), 2);
    await page.evaluate(() => { window.open = u => { window.__opened = u; }; }); await page.click('#actx');
    const text = new URL(await page.evaluate(() => window.__opened)).searchParams.get('text');
    const all = await page.evaluate(() => document.body.innerText) + text;
    assert.ok(!/另一半|都去过|俩|Partner|partner|Both|both|two of/.test(all), all.match(/.{0,20}(另一半|都去过|俩|Partner|partner|Both|both|two of).{0,20}/)?.[0]);
    assert.deepEqual(errors, []); await ctx.close();
  }
});

test('two people, no names typed or names typed: no partner or couple wording on the page, the same plain figure for both people, nothing moves', { skip }, async () => {
  const COUPLE = /partner|couple|wife|husband|spouse|伴侣|另一半|太太|老婆|情侣|夫妻|女友|男友/i;
  for (const lang of ['zh', 'en']) for (const hash of ['#make', '#m=1.AAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAIDAAAAAAAAM.gAAAAAAQ&a=%E5%B0%8F%E6%98%8E&b=Kate', '#m=1.AAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAIDAAAAAAAAM.gAAAAAAQ']) {
    const { page, ctx, errors } = await open(PHONE, `?still=1&lang=${lang}${hash}`.replace('?still', hash.startsWith('#m=') ? 'make/?still' : '?still'));
    if (hash === '#make') { const b = await layout(page); await page.fill('#name-a', 'Ann'); await page.fill('#name-b', ''); await page.fill('#name-a', ''); assert.deepEqual(await layout(page), b, 'typing and clearing a name moves nothing'); }
    if (hash === '#make') { const d = lang === 'zh' ? ['我', 'Ta'] : ['Me', 'My +1'];
      assert.deepEqual(await page.evaluate(() => [document.querySelector('#name-a').placeholder, document.querySelector('#name-b').placeholder]), d, 'default names in the boxes');
      assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#legend .lw')].map(e => e.textContent)), lang === 'zh' ? ['都去过', '我', 'Ta'] : ['Both', 'Me', 'My +1'], 'the short key on a phone'); }
    await page.evaluate(() => { document.querySelector('#aboutb').click(); });
    const text = await page.evaluate(() => [document.title, document.body.innerText, document.querySelector('#about').innerText, ...[...document.querySelectorAll('[aria-label],[title],[placeholder]')].map(e => [e.getAttribute('aria-label'), e.title, e.getAttribute('placeholder')].join(' '))].join('\n'));
    assert.ok(!COUPLE.test(text), lang + ' ' + hash + ': ' + text.match(/.{0,20}(partner|couple|wife|husband|伴侣|另一半|太太).{0,20}/i)?.[0]);
    if (hash.startsWith('#m=') ) assert.equal(await page.evaluate(() => document.querySelector('#p-me svg').innerHTML === document.querySelector('#p-wife svg').innerHTML), true, 'one plain figure for both people');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no sideways scroll');
    assert.deepEqual(errors, []); await ctx.close();
  }
});

test('the words: English is all English, Chinese has no English sentences, nothing says scratch, the About says nothing is uploaded', { skip }, async () => {
  const han = /[㐀-鿿　-〿＀-￯]/;
  const words = page => page.evaluate(() => {
    const l = document.querySelector('#lang'), t = l.textContent; l.textContent = '';
    document.querySelector('#aboutb').click();
    const s = [document.title, document.body.innerText, document.querySelector('#about').innerText, ...[...document.querySelectorAll('[aria-label],[title],[placeholder]')].map(e => [e.getAttribute('aria-label'), e.title, e.getAttribute('placeholder')].join(' '))].join('\n');
    document.querySelector('#about').close(); l.textContent = t; return s.replace(/https?:\/\/\S+/g, '');
  });
  const { page, ctx, errors, go } = await open(DESKTOP, '?still=1&lang=en#make');
  for (const hash of ['#make', '#m=1.AAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAIDAAAAAAAAM.gAAAAAAQ&a=Alex&b=Sam']) for (const v of ['world', 'us', 'cn']) {
    await go(`?still=1&lang=en&v=${v}${hash}`);
    if (hash === '#make') await tapOn(page, false, { world: 'MEX', us: 'US-TX', cn: 'CN-SC' }[v]);
    const en = await words(page);
    assert.deepEqual(en.split('\n').filter(l => han.test(l)), [], `English ${hash.slice(0, 5)} ${v}`);
    assert.ok(!/scratch|foil/i.test(en));
    await go(`?still=1&lang=zh&v=${v}${hash}`);
    const zh = await words(page);
    assert.deepEqual(zh.split('\n').filter(l => /[A-Za-z]{3,}\s+[A-Za-z]{3,}\s+[A-Za-z]{3,}/.test(l.replace(/Natural Earth|world-atlas|flag-icons|GitHub/g, ''))), [], `Chinese ${hash.slice(0, 5)} ${v}`);
    assert.ok(!/scratch|刮|涂层/i.test(zh));
    assert.match(zh, /什么都不上传/);
  }
  assert.deepEqual(errors, []); await ctx.close();
});

test('the share address: /make/ starts a map, /make/#m=… opens one; its link preview is the general one', { skip }, async () => {
  const { page, ctx, errors, go } = await open(PHONE, 'make/?still=1');
  assert.equal(await page.evaluate(() => location.pathname + location.hash + ' ' + window.__been.MODE), '/#make make');
  await go(SHARED);
  assert.equal(await page.evaluate(() => window.__been.MODE + ' ' + window.__been.mine().marks.get('FRA')), 'view 1');
  const html = await readFile(join(ROOT, 'make/index.html'), 'utf8');
  assert.match(html, /<!-- site:head[\s\S]*cover-make\.jpg[\s\S]*<!-- \/site:head -->/, 'a site:head block, as in index.html, for the address of the general preview picture');
  assert.ok(!/<meta[^>]+content="https?:/.test(html.replace(/<!-- site:head[\s\S]*?<!-- \/site:head -->/, '')), 'the template names no address of its own');
  const jpg = await readFile(join(ROOT, 'cover-make.jpg')), sof = jpg.indexOf(Buffer.from([0xff, 0xc0]));
  assert.deepEqual([jpg.readUInt16BE(sof + 7), jpg.readUInt16BE(sof + 5)], [1200, 630]);
  assert.deepEqual(errors, []); await ctx.close();
});
