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
  return { boxes: ['#top', '#head', '#brush', '#brush button', '#stage', '#map', '#side', '#mk', '#pick', '#find', '#legend', '#acts', '#list li'].flatMap(r), scroll: [scrollX, scrollY, document.querySelector('#side').scrollTop, document.documentElement.scrollHeight], view: [st.k.toFixed(4), Math.round(st.tx), Math.round(st.ty)] };
});
// the bar above the map: what a tap does (0 just looking, 1 the first person, 2 the second, 3 both)
const brush = async (page, b) => { await page.$eval(`#brush button[data-b="${b}"]`, x => x.click()); await page.waitForTimeout(100); }; // (a direct click: page.click would scroll it into view itself)
const chosen = page => page.$$eval('#brush button', bs => bs.map(b => (b.classList.contains('on') ? '*' : '') + b.dataset.b + (b.getAttribute('aria-checked') === 'true' ? '!' : '')).join(' '));
const SHARED = 'make/?still=1#m=1.AAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAIDAAAAAAAAM.gAAAAAAQ&a=%E5%B0%8F%E6%98%8E&b=Kate';

test('no # in the address: the map of visited.js, as before; the link under the list opens the maker', { skip }, async () => {
  const { page, ctx, errors } = await open(DESKTOP, '?still=1&lang=zh');
  assert.equal(await page.evaluate(() => window.__been.MODE), 'own');
  assert.ok(await page.evaluate(() => !document.body.classList.contains('mine') && document.querySelector('#mk').hidden && document.querySelector('#brush').hidden && !document.querySelector('#acts') && location.hash === ''));
  assert.equal(await page.getAttribute('#srca', 'href'), '#make');
  await page.click('#srca'); await ready(page);
  assert.equal(await page.evaluate(() => window.__been.MODE), 'make');
  assert.deepEqual(errors, []); await ctx.close();
});

for (const [name, opts] of [['desktop', DESKTOP], ['phone', PHONE]]) {
  const touch = !!opts.hasTouch;
  test(`${name}: "just looking" by default, so a tap only shows a place; with someone chosen above the map a tap marks them, a second tap takes them off; nothing on the page moves`, { skip }, async () => {
    for (const lang of ['zh', 'en']) for (const [v, id] of [['world', 'MEX'], ['us', 'US-TX'], ['cn', 'CN-SC']]) {
      const { page, ctx, errors } = await open(opts, `?still=1&theme=light&lang=${lang}&v=${v}#make`);
      const before = await layout(page), still = async what => assert.deepEqual(await layout(page), before, `${lang} ${v}: ${what} moved something`);
      assert.equal(await chosen(page), '*0! 1 2 3', 'four choices, "just looking" chosen');
      if (touch) for (const b of await page.$$eval('#brush button', bs => bs.map(b => b.getBoundingClientRect()))) assert.ok(b.height >= 44 && b.width >= 44, JSON.stringify(b));
      // just looking: the place is shown (its name, who has been, its capital), nothing is marked, no note over the map
      await tapOn(page, touch, id);
      assert.equal(await bits(page, id), 0, `${lang} ${v}: a tap while just looking marked the place`);
      assert.equal(await page.evaluate(() => window.__been.mine().marks.size), 0);
      assert.equal(await page.evaluate(() => window.__been.S.sel), id);
      const bar = await page.textContent('#pick');
      assert.ok(bar.includes(await page.evaluate(id => window.__been.P.get(id)[window.__been.S.lang], id)) && /★/.test(bar), bar);
      assert.ok(await page.evaluate(() => document.querySelector('#mktoast').hidden));
      assert.equal(await page.locator('#pick .pk').count(), 0, 'no buttons pop up for the place');
      await still('a tap while just looking');
      await tapOn(page, touch, id);
      assert.deepEqual([await bits(page, id), await page.evaluate(() => window.__been.S.sel)], [0, null], 'a second tap puts the place away again');
      // the first person: a tap marks, a note says so, the next tap takes it off
      await brush(page, 1); assert.equal(await chosen(page), '0 *1! 2 3', 'the choice stays highlighted');
      await still('choosing a person');
      await tapOn(page, touch, id);
      assert.equal(await bits(page, id), 1, `${lang} ${v}: a tap with the first person chosen`);
      // what the tap did: a note over the map on a computer; on a phone the bar right above the map says it (and lights up once)
      const said = touch ? '#pick' : '#mktoast';
      if (!touch) assert.ok(await page.evaluate(() => { const n = document.querySelector('#mktoast'); return !n.hidden && getComputedStyle(n).position === 'absolute'; }));
      assert.ok((await page.textContent(said)).includes(await page.evaluate(id => window.__been.P.get(id)[window.__been.S.lang], id)));
      assert.ok((await page.textContent(said)).includes(await page.evaluate(id => window.__been.mine && document.querySelector('#pick .pst').textContent, id)));
      await still('marking');
      await tapOn(page, touch, id);
      assert.equal(await bits(page, id), 0, 'the same choice again takes it off');
      // the second person, then both; a person's tap takes only that person off
      await brush(page, 2); await tapOn(page, touch, id); assert.equal(await bits(page, id), 2);
      await brush(page, 1); await tapOn(page, touch, id); assert.equal(await bits(page, id), 3, 'the first person joins the second: both');
      await tapOn(page, touch, id); assert.equal(await bits(page, id), 2, 'and leaves again, the second stays');
      await brush(page, 3); await tapOn(page, touch, id); assert.equal(await bits(page, id), 3);
      await tapOn(page, touch, id); assert.equal(await bits(page, id), 0, 'both, again: cleared');
      await still('marking and unmarking');
      // back to just looking: taps mark nothing again
      await brush(page, 0); await tapOn(page, touch, id); await tapOn(page, touch, id); // (the place was still shown: the first tap puts it away)
      assert.deepEqual([await bits(page, id), await page.evaluate(() => window.__been.S.sel)], [0, id]);
      await page.$eval('#list .mrow .pk button[data-b="3"]', b => b.click()); await page.waitForTimeout(150); // (a direct click: page.click would scroll it into view itself)
      await still('a button in the list');
      await page.$eval('#pick .x', b => b.click()); await page.waitForTimeout(150);
      await still('closing the bar');
      assert.deepEqual(errors, []); await ctx.close();
    }
  });
}

test('phone (360 and 390, zh and en): the place just tapped shows whole, right above the map, without scrolling and not under the buttons at the bottom', { skip }, async () => {
  for (const w of [360, 390]) for (const lang of ['zh', 'en']) for (const [v, id] of [['us', 'US-TX'], ['world', 'BRA'], ['cn', 'CN-HI']]) {
    const { page, ctx, errors } = await open(Object.assign({}, PHONE, { viewport: { width: w, height: w === 360 ? 740 : 844 } }), `?still=1&theme=light&lang=${lang}&v=${v}#make`);
    const before = await layout(page);
    for (const scroll of [0, 700]) {
      await page.evaluate(y => scrollTo(0, y), scroll); await page.waitForTimeout(150);
      const was = await page.evaluate(() => scrollY);
      await tapOn(page, true, id);
      const r = await page.evaluate(() => {
        const box = s => document.querySelector(s).getBoundingClientRect(), p = box('#pick'), lines = [...document.querySelectorAll('#pick .pline, #pick .pcap')].map(e => [e.scrollWidth <= e.clientWidth + 1, e.getBoundingClientRect().bottom <= p.bottom + 0.5]);
        return { p: [p.top, p.bottom], brush: box('#brush').bottom, stage: box('#stage').top, acts: box('#acts').top, y: scrollY, text: document.querySelector('#pick').textContent, lines };
      });
      assert.equal(r.y, was, 'the page did not scroll');
      assert.ok(Math.abs(r.p[0] - r.brush) < 1.5 && Math.abs(r.p[1] - r.stage) < 1.5 && r.p[1] < r.acts, `${w} ${lang} ${v} ${scroll}: ${JSON.stringify(r)}`);
      assert.ok(r.text.includes(await page.evaluate(id => window.__been.P.get(id)[window.__been.S.lang], id)) && r.text.includes('★'), r.text);
      assert.deepEqual(r.lines.flat().every(Boolean), true, `${w} ${lang} ${v}: the name and the capital line are whole: ${JSON.stringify(r.lines)}`);
      await tapOn(page, true, id); // (put it away again)
    }
    await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(150);
    assert.deepEqual(await layout(page), before, `${w} ${lang} ${v}: something moved`);
    assert.deepEqual(errors, []); await ctx.close();
  }
});

test('phone: the choice stays in sight above the map while the page scrolls', { skip }, async () => {
  const { page, ctx, errors } = await open(PHONE, '?still=1&theme=light&lang=en#make');
  await brush(page, 2);
  await page.evaluate(() => scrollTo(0, 900)); await page.waitForTimeout(200);
  const r = await page.evaluate(() => { const b = document.querySelector('#brush').getBoundingClientRect(), s = document.querySelector('#stage').getBoundingClientRect(), t = document.querySelector('#top').getBoundingClientRect(); return { b: [b.top, b.bottom], s: s.top, t: t.bottom, y: scrollY }; });
  assert.ok(r.y > 0, 'the page scrolled');
  assert.ok(Math.abs(r.b[0] - r.t) < 2 && r.s > r.b[1] && r.s - r.b[1] < 46, JSON.stringify(r)); // (between them only the 44px bar that names the place)
  await tapOn(page, true, 'USA'); assert.equal(await bits(page, 'USA'), 2);
  assert.deepEqual(errors, []); await ctx.close();
});

test('numbers, a state marks its country, search, the draft survives a reload', { skip }, async () => {
  const { page, ctx, errors, go } = await open(DESKTOP, '?still=1&lang=zh&v=us#make');
  await brush(page, 1); await tapOn(page, false, 'US-TX'); await brush(page, 2); await tapOn(page, false, 'US-TX');
  await brush(page, 1); await tapOn(page, false, 'US-TX');
  assert.deepEqual([await bits(page, 'US-TX'), await bits(page, 'USA')], [2, 3], 'marking Texas (me, the other, then me off again) marks the United States for both, and never takes it off');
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
  assert.equal(await chosen(page), '*0! 1 2 3', 'and the page opens just looking again');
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
  await page.evaluate(() => { navigator.clipboard.write = async items => { window.__clip = await Promise.all(items.map(async i => ({ types: i.types, size: (await i.getType('image/png')).size }))); }; });
  await page.click('#actx'); await page.waitForFunction(() => window.__opened);
  const x = new URL(await page.evaluate(() => window.__opened));
  assert.equal(x.origin + x.pathname, 'https://x.com/intent/post'); assert.equal(x.searchParams.get('url'), base + 'make/', 'the page to make one, not this map');
  assert.equal(x.searchParams.get('text'), '我做了一张地图，标出我们俩去过的地方。你也做一张：'); assert.equal(x.searchParams.get('via'), null, 'no handle: this copy is not on the author\'s site');
  assert.ok(!/#|m=1/.test(decodeURIComponent(x.href)) && decodeURIComponent(x.href).length < 150, x.href);
  const clip = await page.evaluate(() => window.__clip);
  assert.equal(clip.length, 1); assert.deepEqual(clip[0].types, ['image/png']); assert.ok(clip[0].size > 20000, 'the picture of the map is on the clipboard');
  assert.match(await page.textContent('#toast'), /^图片已复制，在 X 里粘贴（(⌘|Ctrl\+)V）打开 X ↗×$/, 'window.open gave nothing back here (as when a browser stops a new tab): the note carries the link');
  await page.click('#toast .x'); assert.ok(await page.isHidden('#toast'));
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
    assert.equal(await chosen(page), '*0! 1', 'just looking, or been there');
    const before = await layout(page), seen = [];
    await tapOn(page, false, 'MEX'); assert.equal(await bits(page, 'MEX'), 0, 'just looking marks nothing');
    await brush(page, 1);
    for (let i = 0; i < 3; i++) { await tapOn(page, false, 'MEX'); seen.push(await bits(page, 'MEX')); }
    assert.deepEqual(seen, [1, 0, 1]); assert.deepEqual(await layout(page), before);
    assert.equal(await page.locator('#legend .lg').count(), 2); assert.equal(await page.locator('#list .mrow:first-child .pk button').count(), 2);
    await page.evaluate(() => { window.open = u => { window.__opened = u; }; navigator.clipboard.write = () => Promise.resolve(); }); await page.click('#actx');
    await page.waitForFunction(() => window.__opened);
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

test('Post on X on a computer, in English: a short line and the address of the maker; where the clipboard takes no picture, it is downloaded; nothing moves', { skip }, async () => {
  const { page, ctx, errors } = await open(DESKTOP, '?still=1&lang=en#make');
  for (const [id, b] of [['JPN', 3], ['FRA', 1], ['ITA', 2]]) await page.click(`#list .mrow[data-id="${id}"] .pk button[data-b="${b}"]`);
  await page.fill('#name-a', 'Alex'); await page.fill('#name-b', 'Sam'); await page.waitForTimeout(200);
  // a browser that will not put a picture on the clipboard (Firefox before 127, a page without the permission), and opens the new tab
  await page.evaluate(() => { navigator.clipboard.write = () => Promise.reject(new DOMException('no', 'NotAllowedError')); window.open = u => { window.__opened = u; return {}; }; });
  const before = await layout(page);
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#actx')]);
  await page.waitForFunction(() => window.__opened);
  const png = await readFile(await dl.path());
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [2400, 1260]); assert.equal(dl.suggestedFilename(), 'travel-map.png');
  const x = new URL(await page.evaluate(() => window.__opened));
  assert.equal(x.searchParams.get('text'), 'I made a map of the places the two of us have been. Make yours:');
  assert.equal(x.searchParams.get('url'), base + 'make/');
  assert.ok(!/Alex|Sam|partner|couple|#|m=1/i.test(decodeURIComponent(x.href)), x.href);
  assert.equal(await page.textContent('#toast'), 'Image downloaded: attach it to your post×', 'the tab opened: no link to open it again');
  assert.deepEqual(await layout(page), before, 'the note is over the page: nothing moves');
  // one person: the line is about one
  await page.click('#mk .segs button:not([data-duo="1"])'); await page.waitForTimeout(200);
  await Promise.all([page.waitForEvent('download'), page.click('#actx')]); await page.waitForTimeout(300);
  assert.equal(new URL(await page.evaluate(() => window.__opened)).searchParams.get('text'), "I made a map of the places I've been. Make yours:");
  assert.deepEqual(errors, []); await ctx.close();
});

test('Post on X on a phone: the share sheet gets the picture and the words with the short address; if the press ran out, one more tap shares', { skip }, async () => {
  for (const lang of ['zh', 'en']) {
    const { page, ctx, errors } = await open(PHONE, `?still=1&lang=${lang}#make`);
    await tapOn(page, true, 'MEX');
    await page.evaluate(() => {
      window.__shared = []; window.__refuse = 1;
      navigator.canShare = d => !!(d && d.files && d.files.every(f => f instanceof File));
      navigator.share = async d => { window.__shared.push({ text: d.text, url: d.url, files: d.files.map(f => [f.name, f.type, f.size]) }); if (window.__refuse-- > 0) throw new DOMException('late', 'NotAllowedError'); };
      window.open = u => { window.__opened = u; };
    });
    const before = await layout(page);
    await page.tap('#actx'); await page.waitForSelector('#toast:not([hidden])');
    assert.equal(await page.textContent('#toast'), lang === 'zh' ? '图片已准备好分享图片×' : 'Image readyShare image×');
    await page.tap('#toast .go'); await page.waitForTimeout(200);
    const sh = await page.evaluate(() => window.__shared);
    assert.equal(sh.length, 2); assert.deepEqual(sh[0], sh[1]);
    const line = lang === 'zh' ? '我做了一张地图，标出我们俩去过的地方。你也做一张：' : 'I made a map of the places the two of us have been. Make yours:';
    assert.equal(sh[0].text, line + ' ' + base + 'make/'); assert.equal(sh[0].url, undefined);
    assert.equal(sh[0].files.length, 1); assert.deepEqual(sh[0].files[0].slice(0, 2), [lang === 'zh' ? '旅行地图.png' : 'travel-map.png', 'image/png']); assert.ok(sh[0].files[0][2] > 20000);
    assert.equal(await page.evaluate(() => window.__opened), undefined, 'no X tab on a phone: the share sheet has X');
    assert.ok(await page.isHidden('#toast'));
    await page.tap('#actx'); await page.waitForTimeout(400);
    assert.equal((await page.evaluate(() => window.__shared)).length, 3, 'the next time it shares at once');
    assert.deepEqual(await layout(page), before);
    // a phone that cannot share files: the computer's way (the clipboard, then X)
    await page.evaluate(() => { navigator.canShare = () => false; navigator.clipboard.write = () => Promise.resolve(); });
    await page.tap('#actx'); await page.waitForFunction(() => window.__opened);
    assert.match(await page.textContent('#toast'), lang === 'zh' ? /^图片已复制/ : /^Image copied/);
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
    if (hash === '#make') { await brush(page, 3); await tapOn(page, false, { world: 'MEX', us: 'US-TX', cn: 'CN-SC' }[v]); }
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
