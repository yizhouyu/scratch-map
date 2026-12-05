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
  return { boxes: ['#top', '#head', '#stage', '#map', '#side', '#mk', '#find', '#legend', '#acts', '#mkfoot', '#list li'].flatMap(r), scroll: [scrollX, scrollY, document.querySelector('#side').scrollTop, document.documentElement.scrollHeight], view: [st.k.toFixed(4), Math.round(st.tx), Math.round(st.ty)] };
});
// the card over the map while making (#pop): open? its choices (data-k 1 the first person, 2 the second, 3 both, clear; q0/q1 the first question)
const popOpen = page => page.evaluate(() => !document.querySelector('#pop').hidden);
const choose = async (page, k) => { await page.$eval(`#pop button[data-k="${k}"]`, b => b.click()); await page.waitForTimeout(150); }; // (a direct click: page.click would scroll it into view itself)
const pressed = page => page.$$eval('#pop .po', bs => bs.filter(b => /^\d$/.test(b.dataset.k)).map(b => b.dataset.k + (b.getAttribute('aria-pressed') === 'true' ? '!' : '')).join(' '));
const DRAFT = { 'been.mine': JSON.stringify({ duo: true, a: '', b: '', marks: {} }) }; // a draft in this browser: the first question was answered (two people)
async function openWith(opts, path, storage) { // the same as open(), with things in this browser's storage before the page starts (once: a reload keeps what the page did)
  const ctx = await browser.newContext(opts), page = await ctx.newPage(), errors = [];
  await ctx.addInitScript(st => { if (!sessionStorage.getItem('__seeded')) { sessionStorage.setItem('__seeded', '1'); for (const [k, v] of Object.entries(st)) localStorage.setItem(k, v); } }, storage);
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)|ERR_/.test(m.text())) errors.push(m.text()); });
  await page.goto(base + path); await ready(page);
  return { page, ctx, errors, go: async p => { await page.goto(base + p); await ready(page); } };
}
const SHARED = 'make/?still=1#m=1.AAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAIDAAAAAAAAM.gAAAAAAQ&a=%E5%B0%8F%E6%98%8E&b=Kate';

test('no # in the address: the map of visited.js, as before; the link under the list opens the maker', { skip }, async () => {
  const { page, ctx, errors } = await open(DESKTOP, '?still=1&lang=zh');
  assert.equal(await page.evaluate(() => window.__been.MODE), 'own');
  assert.ok(await page.evaluate(() => !document.body.classList.contains('mine') && document.querySelector('#mk').hidden && !document.querySelector('#brush') && !document.querySelector('#pop') && !document.querySelector('#acts') && location.hash === ''));
  assert.equal(await page.getAttribute('#srca', 'href'), '#make');
  await page.click('#srca'); await ready(page);
  assert.equal(await page.evaluate(() => window.__been.MODE), 'make');
  assert.deepEqual(errors, []); await ctx.close();
});

test('first visit: one question (one person or two?) in the panel, in the same box as the switch that follows it; answered once, never asked again', { skip }, async () => {
  for (const [lang, ask, one, two] of [['en', 'Is it just you, or two of you?', 'Just me', 'Two of us'], ['zh', '就你一个，还是两个人？', '就我一个', '我们两个']]) for (const opts of [DESKTOP, PHONE]) {
    const { page, ctx, errors, go } = await open(opts, `?still=1&theme=light&lang=${lang}#make`);
    const q = () => page.evaluate(() => ({ q: !document.querySelector('#mkq').hidden, set: !document.querySelector('#mkset').hidden }));
    assert.deepEqual(await q(), { q: true, set: false }, 'the question, not the switch');
    assert.equal(await page.textContent('#mkq .q'), ask);
    assert.deepEqual(await page.$$eval('#mkq .qa button', bs => bs.map(b => b.textContent)), [one, two]);
    assert.equal(await page.evaluate(() => document.querySelectorAll('#brush, #pick:not([hidden]) .pk').length), 0, 'no bar for whom a tap marks');
    if (opts.hasTouch) for (const b of await page.$$eval('#mkq .qa button', bs => bs.map(b => b.getBoundingClientRect()))) assert.ok(b.height >= 44 && b.width >= 44, JSON.stringify(b));
    const before = await layout(page);
    await page.$eval('#mkq .qa button[data-duo="1"]', b => b.click()); await page.waitForTimeout(200);
    assert.deepEqual(await q(), { q: false, set: true }, 'answered: the switch, "Start over" and the names');
    assert.deepEqual(await layout(page), before, 'answering moves nothing');
    assert.deepEqual(await page.$$eval('#mk .segs button', bs => bs.map(b => b.textContent + (b.classList.contains('on') ? '*' : ''))), [one, two + '*']);
    assert.equal(await page.evaluate(() => window.__been.mine().marks.size), 0, 'the answer marks nothing');
    await go(`?still=1&theme=light&lang=${lang}#make`);
    assert.deepEqual(await q(), { q: false, set: true }, 'a returning visit: no question');
    // Start over: two taps, then everything goes and the question comes back
    await page.$eval('#list .mrow .pk button[data-b="1"]', b => b.click());
    await page.$eval('#mkclear', b => b.click()); assert.equal(await page.evaluate(() => window.__been.mine().marks.size), 1, 'one tap only asks');
    await page.$eval('#mkclear', b => b.click()); await page.waitForTimeout(200);
    assert.deepEqual([await page.evaluate(() => window.__been.mine().marks.size), await q()], [0, { q: true, set: false }]);
    assert.deepEqual(await layout(page), before, 'starting over moves nothing');
    assert.deepEqual(errors, []); await ctx.close();
  }
});

test('links with a map in them never ask: an old share link with names opens straight into the map; "Edit this one" opens the maker with its people', { skip }, async () => {
  const { page, ctx, errors } = await open(PHONE, SHARED.replace('?still=1', '?still=1&lang=en'));
  assert.equal(await page.evaluate(() => window.__been.MODE), 'view');
  assert.deepEqual(await page.evaluate(() => ({ mk: document.querySelector('#mk').hidden, q: !!document.querySelector('#mkq'), pop: !!document.querySelector('#pop'), h: document.querySelector('#h').textContent })), { mk: true, q: false, pop: false, h: 'Where 小明 & Kate have been' });
  await page.click('#ctaremix'); await ready(page);
  assert.equal(await page.evaluate(() => window.__been.MODE), 'make');
  assert.deepEqual(await page.evaluate(() => ({ q: document.querySelector('#mkq').hidden, a: document.querySelector('#name-a').value, b: document.querySelector('#name-b').value })), { q: true, a: '小明', b: 'Kate' }, 'no question: the people of the map');
  assert.deepEqual(errors, []); await ctx.close();
});

for (const [name, opts] of [['desktop', DESKTOP], ['phone', PHONE]]) {
  const touch = !!opts.hasTouch;
  test(`${name}: a tap opens a card right over the place and marks nothing; each choice marks, closes the card and says so; a tap outside, Esc or the sea closes it; nothing on the page moves`, { skip }, async () => {
    for (const lang of ['zh', 'en']) for (const [v, id] of [['world', 'MEX'], ['us', 'US-TX'], ['cn', 'CN-SC']]) {
      const { page, ctx, errors } = await openWith(opts, `?still=1&theme=light&lang=${lang}&v=${v}#make`, DRAFT);
      const before = await layout(page), still = async what => assert.deepEqual(await layout(page), before, `${lang} ${v}: ${what} moved something`);
      const placeName = await page.evaluate(id => window.__been.P.get(id)[window.__been.S.lang], id);
      await tapOn(page, touch, id);
      assert.ok(await popOpen(page), 'the card is open');
      assert.equal(await page.evaluate(() => window.__been.mine().marks.size), 0, `${lang} ${v}: a tap marked something`);
      const card = await page.evaluate(() => { const p = document.querySelector('#pop'); return { name: p.querySelector('.pn').textContent, cap: p.querySelector('.pcap')?.textContent || '', capOwnLine: p.querySelector('.pcap')?.getBoundingClientRect().top >= p.querySelector('.pn').getBoundingClientRect().bottom - 0.5, labels: [...p.querySelectorAll('.po')].map(b => b.textContent), role: p.getAttribute('role') }; });
      assert.equal(card.name, placeName); assert.match(card.cap, /^★/); assert.ok(card.capOwnLine, 'the capital on a line of its own'); assert.equal(card.role, 'dialog');
      assert.deepEqual(card.labels, lang === 'zh' ? ['我去过', 'Ta 去过', '都去过'] : ["I've been", 'My +1 has been', 'Both have been']);
      assert.equal(await pressed(page), '1 2 3', 'nothing chosen yet');
      // above the place, with the arrow on it
      const at = await spot(page, id), box = await page.evaluate(() => { const b = document.querySelector('#pop').getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, dir: document.querySelector('#pop').dataset.dir }; });
      if (box.dir === 'up') assert.ok(box.bottom <= at.y && at.y - box.bottom < 40, JSON.stringify([box, at]));
      if (touch) for (const b of await page.$$eval('#pop button', bs => bs.map(b => b.getBoundingClientRect()))) assert.ok(b.height >= 44 && b.width >= 44, JSON.stringify(b));
      await still('opening the card');
      // a tap outside it closes it: nothing marked
      const out = await page.evaluate(() => { const b = document.querySelector('#legend .note').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
      if (touch) await page.touchscreen.tap(...out); else await page.mouse.click(...out);
      await page.waitForTimeout(200);
      assert.deepEqual([await popOpen(page), await bits(page, id), await page.evaluate(() => window.__been.S.sel)], [false, 0, null], 'a tap outside closes it and marks nothing');
      // Esc closes it too; so does a tap on the same place
      await tapOn(page, touch, id); await page.keyboard.press('Escape'); await page.waitForTimeout(100);
      assert.equal(await popOpen(page), false, 'Esc');
      await tapOn(page, touch, id); await tapOn(page, touch, id);
      assert.equal(await popOpen(page), false, 'the same place again');
      // each choice
      for (const [k, want, label] of [[1, 1, 'the first person'], [2, 2, 'the second person'], [3, 3, 'both'], [3, 0, 'both again: nobody'], [1, 1, 'the first person again']]) {
        await tapOn(page, touch, id); await choose(page, k);
        assert.equal(await bits(page, id), want, `${lang} ${v}: ${label}`);
        assert.equal(await popOpen(page), false, 'a choice closes the card');
        const note = await page.evaluate(() => { const n = document.querySelector('#mktoast'); return !n.hidden && getComputedStyle(n).display !== 'none' && getComputedStyle(n).position === 'absolute' ? n.textContent : ''; });
        assert.ok(note.includes(placeName), `a note over the map says it: ${note}`);
        await tapOn(page, touch, id);
        assert.equal(await pressed(page), [1, 2, 3].map(x => x + (x === want ? '!' : '')).join(' '), 'the card shows what is chosen');
        await page.keyboard.press('Escape'); await page.waitForTimeout(100);
      }
      // Clear: only on a marked place
      await tapOn(page, touch, id); await choose(page, 'clear');
      assert.deepEqual([await bits(page, id), await popOpen(page)], [0, false], 'Clear');
      await tapOn(page, touch, id);
      assert.equal(await page.locator('#pop .pclr').count(), 0, 'no Clear on a place nobody has been to');
      // the sea closes it (the Pacific, at the left edge of the world map)
      if (v === 'world') {
        const sea = await page.evaluate(() => { const b = document.querySelector('#map').getBoundingClientRect(); return [b.left + 8, b.top + b.height * 0.55]; });
        if (touch) await page.touchscreen.tap(...sea); else await page.mouse.click(...sea);
        await page.waitForTimeout(200);
        assert.equal(await popOpen(page), false, 'a tap on the sea');
      } else { await page.keyboard.press('Escape'); await page.waitForTimeout(100); }
      await page.$eval('#list .mrow .pk button[data-b="3"]', b => b.click()); await page.waitForTimeout(150);
      await still('marking, unmarking, the list');
      assert.deepEqual(errors, []); await ctx.close();
    }
  });
}

test('the card before the first question is answered asks it too; the answer goes to the panel and the choices follow, nothing marked', { skip }, async () => {
  for (const lang of ['en', 'zh']) {
    const { page, ctx, errors } = await open(PHONE, `?still=1&theme=light&lang=${lang}#make`);
    await tapOn(page, true, 'BRA');
    assert.equal(await page.textContent('#pop .pq'), lang === 'en' ? 'Is it just you, or two of you?' : '就你一个，还是两个人？');
    assert.equal(await pressed(page), '', 'no choices yet');
    await choose(page, 'q0');
    assert.deepEqual(await page.evaluate(() => ({ open: !document.querySelector('#pop').hidden, labels: [...document.querySelectorAll('#pop .po')].map(b => b.textContent), duo: window.__been.mine().duo, q: document.querySelector('#mkq').hidden, n: window.__been.mine().marks.size })),
      { open: true, labels: [lang === 'en' ? "I've been" : '我去过'], duo: false, q: true, n: 0 }, 'one person: one choice, the panel answered too');
    await choose(page, 1); assert.equal(await bits(page, 'BRA'), 1);
    await tapOn(page, true, 'BRA'); assert.equal(await pressed(page), '1!'); await choose(page, 1);
    assert.equal(await bits(page, 'BRA'), 0, 'one person: the same choice again takes it off');
    assert.deepEqual(errors, []); await ctx.close();
  }
});

test('names typed: the card says them ("Ann has been")', { skip }, async () => {
  const { page, ctx, errors } = await openWith(DESKTOP, '?still=1&lang=en#make', { 'been.mine': JSON.stringify({ duo: true, a: 'Ann', b: 'Ben', marks: {} }) });
  await tapOn(page, false, 'JPN');
  assert.deepEqual(await page.$$eval('#pop .po', bs => bs.map(b => b.textContent)), ['Ann has been', 'Ben has been', 'Both have been']);
  await page.click('#lang'); await page.waitForTimeout(300);
  assert.equal(await popOpen(page), false, 'a tap on the language button closes the card');
  await tapOn(page, false, 'JPN');
  assert.deepEqual(await page.$$eval('#pop .po', bs => bs.map(b => b.textContent)), ['Ann 去过', 'Ben 去过', '都去过'], 'in Chinese');
  assert.deepEqual(errors, []); await ctx.close();
});

test('phone (360 and 390, zh and en): the card is always whole on the screen, under the top bar and above the buttons at the bottom; the page never scrolls', { skip }, async () => {
  const edge = { world: ['ISL', 'NZL', 'CHL', 'RUS', 'FJI', 'BRA'], us: ['US-AK', 'US-HI', 'US-ME', 'US-FL', 'US-WA'], cn: ['CN-HL', 'CN-HI', 'CN-XJ', 'CN-TW', 'CN-SC'] };
  for (const w of [360, 390]) for (const lang of ['zh', 'en']) for (const v of ['world', 'us', 'cn']) {
    const { page, ctx, errors } = await openWith(Object.assign({}, PHONE, { viewport: { width: w, height: w === 360 ? 640 : 844 } }), `?still=1&theme=light&lang=${lang}&v=${v}#make`, { 'been.mine': JSON.stringify({ duo: true, a: 'Alexandrina', b: '', marks: {} }) });
    const before = await layout(page);
    for (const scroll of [0, 700]) {
      await page.evaluate(y => scrollTo(0, y), scroll); await page.waitForTimeout(150);
      const was = await page.evaluate(() => scrollY);
      for (const id of edge[v]) {
        const at = await spot(page, id), r0 = await page.evaluate(() => { const m = document.querySelector('#map').getBoundingClientRect(), l = document.querySelector('#legend').getBoundingClientRect(); return [m.top, l.top, m.left, m.right]; });
        if (at.y < r0[0] + 2 || at.y > r0[1] - 2 || at.x < r0[2] + 2 || at.x > r0[3] - 2) continue; // (not on the visible map at this size)
        await page.touchscreen.tap(at.x, at.y); await page.waitForTimeout(250);
        if (!await popOpen(page)) continue; // (the tap landed on the sea next to a small place)
        const r = await page.evaluate(() => {
          const g = s => document.querySelector(s).getBoundingClientRect(), p = g('#pop');
          return { p: [p.left, p.top, p.right, p.bottom], top: g('#top').bottom, acts: g('#acts').top, vw: innerWidth, y: scrollY, small: [...document.querySelectorAll('#pop button')].map(b => b.getBoundingClientRect()).filter(b => b.width < 44 || b.height < 44).length };
        });
        const tag = `${w} ${lang} ${v} ${id} scroll ${scroll}: ${JSON.stringify(r)}`;
        assert.equal(r.y, was, 'the page did not scroll: ' + tag);
        assert.ok(r.p[0] >= 8 - 0.5 && r.p[2] <= r.vw - 8 + 0.5, 'inside the sides: ' + tag);
        assert.ok(r.p[1] >= r.top - 0.5 && r.p[3] <= r.acts + 0.5, 'under the top bar, above the bottom bar: ' + tag);
        assert.equal(r.small, 0, 'every button 44px or more: ' + tag);
        await page.keyboard.press('Escape'); await page.waitForTimeout(80);
      }
    }
    await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(150);
    assert.deepEqual(await layout(page), before, `${w} ${lang} ${v}: something moved`);
    assert.equal(await page.evaluate(() => window.__been.mine().marks.size), 0, 'no tap marked anything');
    assert.deepEqual(errors, []); await ctx.close();
  }
});

test('phone: scrolling the page or moving the map closes the card without marking', { skip }, async () => {
  const { page, ctx, errors } = await openWith(PHONE, '?still=1&theme=light&lang=en#make', DRAFT);
  await tapOn(page, true, 'USA'); assert.ok(await popOpen(page));
  await page.evaluate(() => scrollTo(0, 300)); await page.waitForTimeout(200);
  assert.equal(await popOpen(page), false, 'a scroll');
  await tapOn(page, true, 'USA'); assert.ok(await popOpen(page));
  const z = await page.evaluate(() => { const b = document.querySelector('#zh').getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; });
  await page.touchscreen.tap(...z); await page.waitForTimeout(200);
  assert.equal(await popOpen(page), false, 'a button by the map');
  await tapOn(page, true, 'USA'); assert.ok(await popOpen(page));
  const c = await spot(page, 'USA'); // drag the map
  await page.mouse.move(c.x, c.y); await page.mouse.down(); for (let i = 1; i <= 5; i++) await page.mouse.move(c.x + i * 8, c.y); await page.mouse.up();
  await page.waitForTimeout(200);
  assert.equal(await popOpen(page), false, 'dragging the map');
  assert.equal(await page.evaluate(() => window.__been.mine().marks.size), 0);
  assert.deepEqual(errors, []); await ctx.close();
});

test('desktop (1024 and 1440, en and zh, with and without names): every choice in the card is one line; the card stays over the map', { skip }, async () => {
  for (const w of [1024, 1440]) for (const lang of ['en', 'zh']) for (const [a, b] of [['', ''], ['Ann', 'Ben'], ['Alexandrina', 'Bartholomew']]) {
    const { page, ctx, errors } = await openWith({ viewport: { width: w, height: 800 } }, `?still=1&lang=${lang}#make`, { 'been.mine': JSON.stringify({ duo: true, a, b, marks: { FRA: 1 } }) });
    for (const id of ['FRA', 'NZL', 'USA']) {
      await tapOn(page, false, id);
      const r = await page.evaluate(() => {
        const g = e => e.getBoundingClientRect(), p = document.querySelector('#pop'), st = g(document.querySelector('#stage'));
        return { lines: [...p.querySelectorAll('.po .pl')].map(l => [l.textContent, Math.round(g(l).height / parseFloat(getComputedStyle(l).lineHeight))]), p: g(p), st: [st.left, st.right] };
      });
      const tag = `${w} ${lang} ${a || 'default'} ${id}: ${JSON.stringify(r)}`;
      assert.equal(r.lines.length, 3, tag);
      assert.ok(r.lines.every(l => l[1] === 1), 'one line each: ' + tag);
      assert.ok(r.p.left >= r.st[0] + 8 - 0.5 && r.p.right <= r.st[1] - 8 + 0.5, 'over the map, not the panel: ' + tag);
      await page.keyboard.press('Escape'); await page.waitForTimeout(80);
    }
    assert.deepEqual(errors, []); await ctx.close();
  }
});

test('desktop, keyboard: the card takes the focus, Tab stays in it, Enter chooses, Esc closes it and gives the focus back to the map', { skip }, async () => {
  const { page, ctx, errors } = await openWith(DESKTOP, '?still=1&lang=en#make', DRAFT);
  await tapOn(page, false, 'BRA');
  const f = () => page.evaluate(() => { const a = document.activeElement; return a.closest('#pop') ? 'pop:' + a.dataset.k : a.id; });
  assert.equal(await f(), 'pop:1');
  await page.keyboard.press('Tab'); assert.equal(await f(), 'pop:2');
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); assert.equal(await f(), 'pop:1', 'Tab goes round');
  await page.keyboard.press('Shift+Tab'); assert.equal(await f(), 'pop:3');
  await page.keyboard.press('Enter'); await page.waitForTimeout(150);
  assert.deepEqual([await bits(page, 'BRA'), await popOpen(page), await f()], [3, false, 'map']);
  await tapOn(page, false, 'BRA'); assert.equal(await f(), 'pop:3', 'the chosen one has the focus');
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  assert.deepEqual([await popOpen(page), await f(), await bits(page, 'BRA')], [false, 'map', 3]);
  assert.deepEqual(errors, []); await ctx.close();
});

test('making: Copy link only once (at the bottom), the way back is the original map, no Play again, the template and privacy where they belong', { skip }, async () => {
  for (const [lang, back, priv, tpl] of [['en', '← Original map', 'Nothing is uploaded: the link is the whole map.', 'Template on GitHub ↗'], ['zh', '← 原来的地图', '不上传，链接就是整张图。', 'GitHub 模板 ↗']]) for (const opts of [DESKTOP, PHONE]) {
    const { page, ctx, errors } = await openWith(opts, `?still=1&lang=${lang}#make`, DRAFT);
    const r = await page.evaluate(() => {
      const vis = s => { const e = document.querySelector(s); return !!e && !!e.offsetParent && !e.hidden; };
      return { share: vis('#share'), copy: vis('#actcopy'), home: document.querySelector('#home').textContent, href: document.querySelector('#home').getAttribute('href'), replay: !!document.querySelector('#legend .replay'), priv: document.querySelector('#acts .priv').textContent, privIn: !!document.querySelector('#acts .priv').closest('#acts'), dev: document.querySelector('#mkfoot a').textContent, src: vis('#src'), sub: document.querySelector('#sub').textContent };
    });
    assert.deepEqual(r, { share: false, copy: true, home: back, href: '/', replay: false, priv, privIn: true, dev: tpl, src: false, sub: lang === 'en' ? "Tap a place on the map to mark who's been." : '点地图上的地方，标上谁去过。' });
    if (opts.hasTouch) {
      const g = await page.evaluate(() => { const l = document.querySelector('#legend'), items = [...l.querySelectorAll('.lg')].map(e => e.getBoundingClientRect()), z = document.querySelector('#zh').getBoundingClientRect(); return { rows: new Set(items.map(b => Math.round((b.top + b.bottom) / 8))).size, overlap: items.some(b => b.right > z.left + 1 && b.bottom > z.top && b.top < z.bottom), th: document.querySelector('#theme').getBoundingClientRect().width }; });
      assert.deepEqual(g, { rows: 1, overlap: false, th: 44 }, 'the key in one row, clear of the button beside it; the light/dark button 44px wide');
    }
    assert.deepEqual(errors, []); await ctx.close();
  }
});

test('numbers, a state marks its country, search, the draft survives a reload', { skip }, async () => {
  const { page, ctx, errors, go } = await openWith(DESKTOP, '?still=1&lang=zh&v=us#make', DRAFT);
  for (const k of [1, 2, 1]) { await tapOn(page, false, 'US-TX'); await choose(page, k); }
  assert.deepEqual([await bits(page, 'US-TX'), await bits(page, 'USA')], [1, 3], 'marking Texas (me, the other, then me) marks the United States for both, and never takes it off');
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
  assert.deepEqual([await bits(page, 'JPN'), await bits(page, 'US-TX')], [3, 1], 'the draft is still there after a reload');
  assert.equal(await popOpen(page), false);
  // under 1% of the land, never "about 0%"
  await page.evaluate(() => { localStorage.setItem('been.mine', JSON.stringify({ duo: true, a: '', b: '', marks: { MCO: 1 } })); });
  for (const [lang, re] of [['zh', /不到全球陆地面积的 1%/], ['en', /under 1% of the world's land/]]) { await go(`?still=1&lang=${lang}#make`); assert.match(await page.textContent('#sub'), re); assert.doesNotMatch(await page.textContent('#sub'), / 0%/); }
  assert.deepEqual(errors, []); await ctx.close();
});

test('site.js moreMaps: nothing in the template; when set, the other maps are linked at the end of About and under the list (own map), and in About while making', { skip }, async () => {
  const { page, ctx, errors, go } = await open(DESKTOP, '?still=1&lang=en');
  assert.deepEqual(await page.evaluate(() => [document.querySelector('#more').textContent, (document.querySelector('#aboutb').click(), /More maps/.test(document.querySelector('#about').innerText))]), ['', false], 'the template links nothing');
  await ctx.route('**/site.js', r => r.fulfill({ contentType: 'text/javascript', body: "export const SITE = { analytics: null, credit: null, shareX: true, moreMaps: [{ en: 'Visa map', zh: '签证地图', href: '/demo/visa/' }, { en: 'Vlog map', zh: '视频地图', href: '/vlogs/' }] };" }));
  for (const [lang, line, more] of [['en', 'Make your own map → · Visa map · Vlog map', 'More maps: Visa map · Vlog map'], ['zh', '做一张自己的 → · 签证地图 · 视频地图', '更多地图：签证地图 · 视频地图']]) {
    await go(`?still=1&lang=${lang}`);
    const r = await page.evaluate(() => { document.querySelector('#aboutb').click(); const a = document.querySelector('#about'); const out = { src: document.querySelector('#src').innerText.trim(), about: a.innerText, hrefs: [...document.querySelectorAll('#more a')].map(x => x.getAttribute('href')) }; a.close(); return out; });
    assert.equal(r.src, line); assert.ok(r.about.includes(more), r.about); assert.deepEqual(r.hrefs, ['/demo/visa/', '/vlogs/']);
    await go(`?still=1&lang=${lang}#make`);
    assert.ok(await page.evaluate(m => { document.querySelector('#aboutb').click(); return document.querySelector('#about').innerText.includes(m); }, more), 'in About while making');
  }
  assert.deepEqual(errors, []); await ctx.close();
});

test('a name with markup in it is only ever text', { skip }, async () => {
  const { page, ctx, errors } = await openWith(DESKTOP, '?still=1&lang=zh#make', DRAFT);
  await page.evaluate(() => { window.__x = 0; });
  await page.fill('#name-a', '<img src=x onerror="window.__x=1">'); await page.waitForTimeout(300);
  await page.click('#aboutb'); await page.waitForTimeout(200);
  await page.click('#aboutx'); await tapOn(page, false, 'FRA');
  const r = await page.evaluate(() => ({ x: window.__x, img: document.querySelectorAll('#head img, #about img, #legend img, #pop img:not(.flag), #list img').length, h: document.querySelector('#h').textContent, a: window.__been.mine().a }));
  assert.equal(r.x, 0); assert.equal(r.img, 0); assert.ok(r.h.startsWith('<img src=x o'), r.h); assert.equal([...r.a].length, 12);
  assert.deepEqual(errors, []); await ctx.close();
});

test('copy the link, post to X, save the picture, open the link: the same map, read-only; edit this one', { skip }, async () => {
  const { page, ctx, errors, go } = await openWith(DESKTOP, '?still=1&lang=zh#make', DRAFT);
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
  await tab.click('#restore'); await tab.waitForTimeout(300);
  assert.equal(await tab.evaluate(() => [...window.__been.mine().marks].join()), 'BRA,1', 'the old draft is back');
  assert.deepEqual(errors, []); await ctx.close();
});

test('one person: two kinds, one colour, and no word for a second person anywhere', { skip }, async () => {
  for (const lang of ['zh', 'en']) {
    const { page, ctx, errors } = await openWith(DESKTOP, `?still=1&lang=${lang}#make`, DRAFT);
    await page.click('#mk .segs button:not([data-duo="1"])'); await page.waitForTimeout(200);
    const before = await layout(page), seen = [];
    await tapOn(page, false, 'MEX'); assert.equal(await bits(page, 'MEX'), 0, 'a tap marks nothing');
    assert.equal(await pressed(page), '1', 'one choice: been');
    for (let i = 0; i < 3; i++) { if (i) await tapOn(page, false, 'MEX'); await choose(page, 1); seen.push(await bits(page, 'MEX')); }
    assert.deepEqual(seen, [1, 0, 1]); assert.deepEqual(await layout(page), before);
    await tapOn(page, false, 'MEX'); // (the card is part of the page's words below)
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
    const { page, ctx, errors } = await openWith(PHONE, `?still=1&lang=${lang}${hash}`.replace('?still', hash.startsWith('#m=') ? 'make/?still' : '?still'), DRAFT);
    if (hash === '#make') { await tapOn(page, true, 'BRA'); await page.keyboard.press('Escape'); } // (the card's words are checked too, below: open it once)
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
  const { page, ctx, errors } = await openWith(DESKTOP, '?still=1&lang=en#make', DRAFT);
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
    const { page, ctx, errors } = await openWith(PHONE, `?still=1&lang=${lang}#make`, DRAFT);
    await tapOn(page, true, 'MEX'); await choose(page, 3);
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
  const { page, ctx, errors, go } = await openWith(DESKTOP, '?still=1&lang=en#make', DRAFT);
  for (const hash of ['#make', '#m=1.AAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAIDAAAAAAAAM.gAAAAAAQ&a=Alex&b=Sam']) for (const v of ['world', 'us', 'cn']) {
    await go(`?still=1&lang=en&v=${v}${hash}`);
    if (hash === '#make') { await tapOn(page, false, { world: 'MEX', us: 'US-TX', cn: 'CN-SC' }[v]); await choose(page, 3); await tapOn(page, false, { world: 'MEX', us: 'US-TX', cn: 'CN-SC' }[v]); } // (the card stays open: its words count)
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
