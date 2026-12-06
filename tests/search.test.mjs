// The search box over the map, the way in to "make your own" on the first screen, and the capital line of the bar over the list,
// in a real browser:  npm i --no-save playwright-core   (once; it uses the Chrome that is installed)  then  node --test tests/*.test.mjs
// Skipped when playwright-core or Chrome is not there. (How the typed text is matched: tests/mine.test.mjs. What is counted: tests/track.test.mjs.)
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

const D1440 = { viewport: { width: 1440, height: 900 } };
const D1280 = { viewport: { width: 1280, height: 800 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const SHORT = { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const SMALL = { viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const SCREENS = [['desktop 1440', D1440], ['desktop 1280', D1280], ['phone 390', PHONE], ['short phone 390x664', SHORT], ['small phone 360', SMALL]];
async function open(opts, q) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage(), errors = [];
  await ctx.route(/googletagmanager\.com|cloudflareinsights\.com|gc\.zgo\.at|goatcounter\.com/, r => r.abort());
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)|ERR_/.test(m.text())) errors.push(m.text()); });
  await page.goto(base + '?still=1&theme=light&' + q);
  await page.waitForFunction(() => window.__been && document.querySelector('#load').hidden);
  await page.waitForTimeout(300);
  return { page, ctx, errors, touch: !!opts.hasTouch };
}
// where everything is. `withBox`: also the search box itself (on a phone it opens over the row while someone types, which is its own change)
const layout = (page, withBox = true) => page.evaluate(withBox => {
  const q = n => Math.round(n * 10) / 10;
  const r = s => [...document.querySelectorAll(s)].slice(0, 14).map(e => { const b = e.getBoundingClientRect(); return [s, q(b.x), q(b.y), q(b.width), q(b.height)].join(' '); });
  return { boxes: ['#top', '#head', '#trow', '#tabs', '#mkcta', '#stat', '#sub', '#filters', '#who', '#year', '#stage', '#side', '#pick', '#legend', '#zoom', '#list li', '#list li button'].concat(withBox ? ['#srch'] : []).flatMap(r), scroll: [scrollX, scrollY, document.documentElement.scrollHeight, document.documentElement.scrollWidth] };
}, withBox);
// open the search box (a button on a phone, the field itself on a computer) and type
async function type(page, touch, text) {
  if (await page.isVisible('#srchgo')) { if (touch) await page.tap('#srchgo'); else await page.click('#srchgo'); } else await page.click('#sq');
  await page.keyboard.type(text, { delay: 5 });
  await page.waitForTimeout(150);
}
const rows = page => page.evaluate(() => [...document.querySelectorAll('#sres li')].map(l => ({ id: l.dataset.id || '', name: l.querySelector('.sn') ? l.querySelector('.sn').textContent : l.textContent, note: l.querySelector('.sv') ? l.querySelector('.sv').textContent : '' })));
const pickFirst = async (page, touch) => { const b = await page.locator('#sres li.so').first().boundingBox(); if (touch) await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); else await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(1000); };
const spot = (page, id) => page.evaluate(id => { const { scenes, S, map } = window.__been, f = scenes[S.view].byPid.get(id), st = map.state(), b = document.querySelector('#map').getBoundingClientRect(); return { x: b.x + f.c[0] * st.k + st.tx, y: b.y + f.c[1] * st.k + st.ty }; }, id);

/* ---------- search: nothing on the page moves ---------- */
for (const [name, opts] of [['desktop', D1440], ['phone', PHONE], ['short phone', SHORT]]) {
  test(`${name}: opening the search, typing, finding nothing, closing with Esc, picking a result and dropping it move nothing on the page`, { skip }, async () => {
    for (const [lang, view, hit, id, none] of [['en', 'world', 'brazil', 'BRA', 'zzzz'], ['zh', 'world', '巴西', 'BRA', '嗯嗯嗯'], ['en', 'us', 'ca', 'US-CA', 'zzzz'], ['zh', 'cn', '川', 'CN-SC', '嗯嗯嗯']]) {
      const { page, ctx, errors, touch } = await open(opts, `lang=${lang}&v=${view}`);
      const L0 = await layout(page), L0b = await layout(page, false);
      await type(page, touch, none);
      assert.equal((await rows(page)).length, 1, 'the one line that says nothing was found');
      assert.deepEqual(await layout(page, false), L0b, `${lang} ${view}: the page moved while nothing was found`);
      await page.fill('#sq', hit); await page.waitForTimeout(150);
      assert.ok((await rows(page)).some(r => r.id === id), `${lang} ${view} "${hit}" finds ${id}`);
      assert.deepEqual(await layout(page, false), L0b, `${lang} ${view}: the page moved while results were showing`);
      await page.keyboard.press('Escape'); await page.waitForTimeout(150);
      const s = await page.evaluate(() => ({ hidden: document.querySelector('#sres').hidden, value: document.querySelector('#sq').value, focus: document.activeElement.id, sel: window.__been.S.sel }));
      assert.deepEqual(s, { hidden: true, value: '', focus: '', sel: null }, `${lang} ${view}: Esc closes the search`);
      assert.deepEqual(await layout(page), L0, `${lang} ${view}: the page moved when the search was closed`);
      await type(page, touch, hit);
      await pickFirst(page, touch);
      assert.equal(await page.evaluate(() => window.__been.S.sel), id, `${lang} ${view}: the first result is picked`);
      assert.deepEqual(await layout(page), L0, `${lang} ${view}: the page moved when a result was picked`);
      await page.evaluate(() => window.__been.select(null)); await page.waitForTimeout(900);
      assert.deepEqual(await layout(page), L0, `${lang} ${view}: the page moved when it was dropped`);
      assert.deepEqual(errors, []); await ctx.close();
    }
  });
}

/* ---------- search: a result is the same as a tap on the map ---------- */
for (const [name, opts] of [['desktop', D1280], ['phone', PHONE]]) {
  test(`${name}: picking a result is the same as tapping the place: it is selected, its card or its bar opens, the capital is starred, the map has flown there`, { skip }, async () => {
    const snap = async page => {
      await page.waitForTimeout(1300);
      return page.evaluate(() => { const { S, map } = window.__been, c = document.querySelector('#card'); return { sel: S.sel, card: c.hidden ? '' : c.innerText, pick: document.querySelector('#pick').innerText, on: [...document.querySelectorAll('#list li.on')].map(l => l.dataset.id), stars: map.state().capSpot.filter(Boolean).length, mapClass: document.querySelector('#map').className }; });
    };
    for (const [lang, view, text, id] of [['en', 'world', 'brazil', 'BRA'], ['en', 'world', 'chad', 'TCD'], ['zh', 'world', '加拿大', 'CAN'], ['en', 'us', 'alabama', 'US-AL'], ['zh', 'cn', '四川', 'CN-SC']]) {
      const { page, ctx, touch } = await open(opts, `lang=${lang}&v=${view}`);
      await type(page, touch, text); await pickFirst(page, touch);
      const viaSearch = await snap(page);
      assert.equal(viaSearch.sel, id);
      assert.equal(viaSearch.stars, 1, `${id}: the capital is starred`);
      const flown = await page.evaluate(() => window.__been.map.state().k);
      await page.evaluate(() => { window.__been.select(null); window.__been.map.home(); }); await page.waitForTimeout(1000);
      const home = await page.evaluate(() => window.__been.map.state().k);
      assert.ok(flown > home * 1.15, `${id}: the map flew in (${flown} vs ${home})`);
      const p = await spot(page, id);
      if (touch) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y);
      const viaMap = await snap(page);
      assert.deepEqual(viaSearch, viaMap, `${lang} ${id}: a search and a tap say different things`);
      await ctx.close();
    }
  });
}

test('a place we have not been to is found and opens like any other: its bar names the state and the capital (the world map, the US, China)', { skip }, async () => {
  const { page, ctx } = await open(D1280, 'lang=en');
  await type(page, false, 'chad'); assert.deepEqual((await rows(page)).map(r => [r.name, r.note]), [['Chad', 'Not been to yet']]);
  await page.keyboard.press('Enter'); await page.waitForTimeout(500);
  const t = await page.evaluate(() => document.querySelector('#pick').innerText.replace(/ /g, ' '));
  assert.ok(/Chad\s+Not been to yet/.test(t) && /★ Capital · N’Djamena|★ Capital · N'Djamena/.test(t), t);
  await ctx.close();
});

/* ---------- search: Esc, the keyboard, leaving the box ---------- */
test('Esc closes the search and only the search: the place that is open stays open until the next Esc', { skip }, async () => {
  const { page, ctx } = await open(D1280, 'lang=en');
  await page.evaluate(() => window.__been.select('BRA')); await page.waitForTimeout(300);
  await type(page, false, 'fra'); assert.ok((await rows(page)).length > 0);
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => window.__been.S.sel), 'BRA', 'the first Esc only closed the search');
  assert.equal(await page.evaluate(() => document.querySelector('#sres').hidden), true);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.__been.S.sel), null, 'the next Esc closes the place');
  await ctx.close();
});

test('the arrow keys move through the results, Enter picks the one that is marked; the box says what it is to a screen reader', { skip }, async () => {
  const { page, ctx } = await open(D1280, 'lang=en&v=us');
  assert.deepEqual(await page.evaluate(() => { const i = document.querySelector('#sq'); return [i.getAttribute('role'), i.getAttribute('aria-expanded'), i.getAttribute('aria-controls'), document.querySelector('#sres').getAttribute('role')]; }), ['combobox', 'false', 'sres', 'listbox']);
  await type(page, false, 'new');
  assert.deepEqual((await rows(page)).map(r => r.id), ['US-NY', 'US-NJ', 'US-NM', 'US-NH']);
  const a = await page.evaluate(() => { const i = document.querySelector('#sq'); return [i.getAttribute('aria-expanded'), document.getElementById(i.getAttribute('aria-activedescendant')).dataset.id]; });
  assert.deepEqual(a, ['true', 'US-NY'], 'the first result is marked');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowUp');
  assert.equal(await page.evaluate(() => document.getElementById(document.querySelector('#sq').getAttribute('aria-activedescendant')).dataset.id), 'US-NJ');
  await page.keyboard.press('Enter'); await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => window.__been.S.sel), 'US-NJ');
  assert.equal(await page.evaluate(() => [document.querySelector('#sq').value, document.querySelector('#sres').hidden]).then(String), ',true', 'the box is empty and folded away after a pick');
  await ctx.close();
});

test('tapping anywhere else folds the search away and leaves nothing typed behind', { skip }, async () => {
  for (const [opts, touch] of [[D1280, false], [PHONE, true]]) {
    const { page, ctx } = await open(opts, 'lang=en');
    await type(page, touch, 'fra');
    await page.mouse.click(opts.viewport.width / 2, opts.viewport.height - 4); await page.waitForTimeout(400);
    assert.deepEqual(await page.evaluate(() => [document.querySelector('#sq').value, document.querySelector('#sres').hidden, document.activeElement.id !== 'sq']), ['', true, true]);
    await ctx.close();
  }
});

test('a Chinese input method that is still choosing characters is left alone: its Enter and Esc neither pick nor close', { skip }, async () => {
  const { page, ctx } = await open(D1280, 'lang=zh');
  await type(page, false, 'meiguo');
  await page.evaluate(() => { const i = document.querySelector('#sq'); for (const key of ['Enter', 'Escape']) i.dispatchEvent(new KeyboardEvent('keydown', { key, isComposing: true, keyCode: 229, bubbles: true, cancelable: true })); });
  assert.deepEqual(await page.evaluate(() => [window.__been.S.sel, document.querySelector('#sres').hidden, document.querySelector('#sq').value]), [null, false, 'meiguo']);
  await page.fill('#sq', '美国'); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  assert.equal(await page.evaluate(() => window.__been.S.sel), 'USA');
  await ctx.close();
});

/* ---------- search: what is found on which map ---------- */
test('each map searches its own places: countries and territories, states with DC and the territories, Chinese provinces; what is drawn inside another place leads to it', { skip }, async () => {
  const { page, ctx } = await open(D1280, 'lang=en');
  const ask = async text => { await page.fill('#sq', text); await page.waitForTimeout(120); return (await rows(page)).filter(r => r.id); }; // (the line that says nothing was found is not a place)
  await page.click('#sq');
  assert.equal((await ask('uk'))[0].id, 'GBR'); assert.equal((await ask('america'))[0].id, 'USA'); assert.equal((await ask('USA'))[0].id, 'USA'); assert.equal((await ask('英国'))[0].id, 'GBR');
  assert.equal((await ask('california')).length, 0, 'a state is not a country'); assert.equal((await ask('sichuan')).length, 0);
  const hk = await ask('hong kong'); assert.deepEqual(hk.map(r => [r.id, r.name, r.note]), [['CHN', 'China', 'Hong Kong SAR']], 'Hong Kong is drawn as part of China');
  assert.deepEqual((await ask('taiwan')).map(r => r.id), ['CHN']); assert.deepEqual((await ask('puerto')).map(r => r.id), ['USA']);
  assert.deepEqual((await ask('china')).map(r => r.id), ['CHN'], 'China once, not again for Hong Kong, Macao and Taiwan');
  await page.keyboard.press('Escape');
  await page.click('#t-us'); await page.waitForTimeout(600); await page.click('#sq');
  assert.equal((await ask('ca'))[0].id, 'US-CA'); assert.equal((await ask('加州'))[0].id, 'US-CA'); assert.equal((await ask('dc'))[0].id, 'US-DC'); assert.equal((await ask('puerto rico'))[0].id, 'PRI'); assert.equal((await ask('virgin islands'))[0].id, 'VIR'); assert.ok((await ask('virgin')).some(r => r.id === 'VIR'));
  assert.equal((await ask('france')).length, 0, 'a country is not a state');
  await page.keyboard.press('Escape');
  await page.click('#t-cn'); await page.waitForTimeout(600); await page.click('#sq');
  assert.equal((await ask('sc'))[0].id, 'CN-SC'); assert.equal((await ask('蜀'))[0].id, 'CN-SC'); assert.equal((await ask('Hong Kong'))[0].id, 'CN-HK'); assert.equal((await ask('台湾'))[0].id, 'CN-TW');
  assert.equal((await ask('texas')).length, 0);
  await ctx.close();
});

test('a place that is outside the current filter (the other person, another year) is found and says so', { skip }, async () => {
  const { page, ctx } = await open(D1280, 'lang=en&who=me');
  const hit = await page.evaluate(() => { const { scenes, info, cur, P } = window.__been, f = scenes.world.feats.find(f => f.pid && !f.part && info(f.pid).st && cur(f.pid).kind === 'wife'); return f && { id: f.pid, name: P.get(f.pid).en }; });
  assert.ok(hit, 'a place only my wife has been to');
  await type(page, false, hit.name);
  const r = (await rows(page))[0];
  assert.deepEqual([r.id, r.note], [hit.id, 'Outside the current filter']);
  await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  assert.ok(/Not in the current view/.test(await page.evaluate(() => document.querySelector('#pick').innerText)), 'opens like a tap on it: the bar says why it is not shown');
  await ctx.close();
});

/* ---------- search: the words and the field ---------- */
test('the words of the search: English has no Chinese, Chinese has no English sentences, nothing says scratch or 刮, "nothing found" is one plain sentence, no placeholder text', { skip }, async () => {
  const NONE = { en: 'No place by that name.', zh: '没有找到这个地方。' }, PH = { en: { world: 'Search countries and territories', us: 'Search states', cn: 'Search provinces' }, zh: { world: '搜国家或地区', us: '搜州', cn: '搜省级行政区' } };
  for (const lang of ['en', 'zh']) for (const view of ['world', 'us', 'cn']) {
    const { page, ctx } = await open(D1280, `lang=${lang}&v=${view}`);
    const read = () => page.evaluate(() => ({
      text: ['#sres', '#find', '#head'].map(s => document.querySelector(s)).filter(Boolean).map(e => e.innerText).join('\n'),
      attrs: [...document.querySelectorAll('#srch [aria-label],#srch [title],#srch [placeholder]')].map(e => [e.getAttribute('aria-label'), e.title, e.getAttribute('placeholder')].filter(Boolean).join(' ')).join('\n'),
    }));
    const ph = await page.getAttribute('#sq', 'placeholder');
    assert.equal(ph, PH[lang][view], `${lang} ${view}: placeholder`);
    await page.fill('#sq', lang === 'en' ? 'zzzz' : '嗯嗯嗯'); await page.waitForTimeout(150);
    assert.deepEqual((await rows(page)).map(r => r.name), [NONE[lang]], `${lang} ${view}: one plain sentence`);
    const typed = view === 'world' ? (lang === 'en' ? 'a' : '国') : view === 'us' ? (lang === 'en' ? 'new' : '州') : (lang === 'en' ? 'h' : '江');
    await page.fill('#sq', typed); await page.waitForTimeout(150);
    assert.ok((await rows(page)).length > 1, 'results');
    const r = await read(), all = r.text + '\n' + r.attrs + '\n' + ph, where = `${lang} ${view}`;
    assert.ok(!/scratch|刮/i.test(all), where + ': scratch / 刮');
    assert.ok(!/暂无|未知|待定|N\/A|TBD|unknown|not known|\bnull\b|undefined|\bNaN\b|\.\.\.|…/i.test(await page.evaluate(() => document.querySelector('#sres').innerText)), where + ': a placeholder in the results');
    if (lang === 'en') assert.ok(!/[㐀-鿿]/.test(r.text.replace('中文', '') + r.attrs + ph), where + ': Chinese in the English page');
    else assert.deepEqual((all.match(/[A-Za-z][A-Za-z'.-]+/g) || []).filter(x => !['EN', 'vlog', 'localhost', '127.0.0.1'].includes(x)), [], where + ': English in the Chinese page');
    await ctx.close();
  }
});

test('the search field is 16px or more on every screen, so that an iPhone does not zoom the page when it is tapped, and its buttons are 44px', { skip }, async () => {
  for (const [name, opts] of SCREENS) {
    const { page, ctx, touch } = await open(opts, 'lang=en');
    if (await page.isVisible('#srchgo')) { if (touch) await page.tap('#srchgo'); else await page.click('#srchgo'); }
    const r = await page.evaluate(() => { const g = s => document.querySelector(s).getBoundingClientRect(); return { font: parseFloat(getComputedStyle(document.querySelector('#sq')).fontSize), h: g('#sq').height, box: g('#srchbox').height, zoomable: !/maximum-scale|user-scalable=no/.test(document.querySelector('meta[name=viewport]').content) }; });
    assert.ok(r.font >= 16, `${name}: ${r.font}px`); assert.ok(r.box >= 44 - 1, `${name}: the box is ${r.box}px high`); assert.ok(r.zoomable, name + ': pinch zoom is not switched off');
    if (touch) assert.ok((await page.evaluate(() => document.querySelector('#sx').getBoundingClientRect().height)) >= 36);
    await ctx.close();
  }
});

test('phone: while the keyboard is up the list of results stays in what can be seen, and the map strip does not change size', { skip }, async () => {
  const { page, ctx } = await open(PHONE, 'lang=en');
  assert.ok(/interactive-widget=resizes-visual/.test(await page.getAttribute('meta[name=viewport]', 'content')), 'the keyboard covers the page instead of resizing it');
  const strip = await page.evaluate(() => document.querySelector('#stage').getBoundingClientRect().height);
  await type(page, true, 'a');
  const fits = () => page.evaluate(() => { const r = document.querySelector('#sres').getBoundingClientRect(), vv = window.visualViewport; return { top: r.top, bottom: r.bottom, view: vv.offsetTop + vv.height, strip: document.querySelector('#stage').getBoundingClientRect().height, n: document.querySelectorAll('#sres li').length }; });
  let f = await fits(); assert.ok(f.n > 5 && f.bottom <= f.view, 'on the full screen: ' + JSON.stringify(f));
  await page.setViewportSize({ width: 390, height: 500 }); await page.waitForTimeout(400); // a keyboard that does resize the page (older Android browsers)
  f = await fits();
  assert.ok(f.bottom <= 500 && f.top > 0, 'above the keyboard: ' + JSON.stringify(f)); assert.equal(f.strip, strip, 'the map strip keeps its size');
  assert.equal(await page.evaluate(() => [document.querySelector('#sq').value, document.activeElement.id]).then(String), 'a,sq', 'what was typed is still there');
  await ctx.close();
});

/* ---------- a shared map (read-only) has the search too; the maker keeps its own list ---------- */
test('a shared map has the search box on the same terms, with two people or one; making a map has its own list and no second search', { skip }, async () => {
  const MAP = '#m=1.AAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAIDAAAAAAAAM.gAAAAAAQ&a=Ann&b=Bo';
  for (const [opts, touch] of [[D1280, false], [PHONE, true]]) for (const q of [MAP, MAP + '&p=1']) {
    const { page, ctx } = await open(opts, 'lang=en' + q);
    assert.equal(await page.evaluate(() => window.__been.MODE), 'view');
    assert.ok(await page.isVisible('#srch'), 'the box is there');
    await type(page, touch, 'brazil'); await pickFirst(page, touch);
    assert.equal(await page.evaluate(() => window.__been.S.sel), 'BRA');
    assert.ok(await page.isVisible('#cta'), 'the buttons of a shared map are still there'); assert.equal(await page.evaluate(() => document.querySelector('#mkcta').hidden), true, 'the new entry is not added to a shared map');
    await ctx.close();
  }
  const { page, ctx } = await open(D1280, 'lang=zh&v=us#make');
  assert.equal(await page.evaluate(() => window.__been.MODE), 'make');
  assert.equal(await page.isVisible('#srch'), false, 'no second search while making');
  await page.fill('#findq', '加州'); await page.waitForTimeout(150);
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#list .mrow')].map(r => r.dataset.id)), ['US-CA'], 'the list of the maker finds a nickname too');
  await page.fill('#findq', 'ca'); await page.waitForTimeout(150);
  assert.ok((await page.evaluate(() => [...document.querySelectorAll('#list .mrow')].map(r => r.dataset.id))).includes('US-CA'));
  await ctx.close();
});

test('no id is used twice on the page, in the map, the maker or a shared map', { skip }, async () => {
  for (const q of ['lang=en', 'lang=zh#make', 'lang=en#m=1.AAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAIDAAAAAAAAM.gAAAAAAQ&a=Ann&b=Bo']) {
    const { page, ctx } = await open(D1280, q);
    const dup = await page.evaluate(() => { const c = {}; for (const e of document.querySelectorAll('[id]')) c[e.id] = (c[e.id] || 0) + 1; return Object.entries(c).filter(([, n]) => n > 1).map(([k]) => k); });
    assert.deepEqual(dup, [], q); await ctx.close();
  }
});

/* ---------- the way in to "make your own", on the first screen ---------- */
test('"Make your own" is on the first screen, without scrolling, on a computer and on phones of three sizes, in both languages; it opens the maker', { skip }, async () => {
  for (const [name, opts] of SCREENS) for (const lang of ['en', 'zh']) {
    const { page, ctx } = await open(opts, 'lang=' + lang);
    const r = await page.evaluate(() => { const b = document.querySelector('#mkcta').getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: innerWidth, h: innerHeight, y: scrollY, hidden: document.querySelector('#mkcta').hidden, text: document.querySelector('#mkcta').textContent, docW: document.documentElement.scrollWidth }; });
    const where = `${name} ${lang} ${JSON.stringify(r)}`;
    assert.ok(!r.hidden && r.t >= 0 && r.b <= r.h && r.l >= 0 && r.r <= r.w && r.y === 0, where + ': not on the first screen');
    assert.ok(r.docW <= r.w, where + ': the page is wider than the screen');
    assert.equal(r.text, lang === 'en' ? 'Make your own' : '做一张自己的');
    assert.ok(r.b - r.t >= (opts.hasTouch ? 44 : 36) - 1, where + ': too small to tap');
    await ctx.close();
  }
  const { page, ctx } = await open(PHONE, 'lang=en');
  await page.tap('#mkcta'); await page.waitForFunction(() => window.__been && window.__been.MODE === 'make'); // (the page reloads into the maker)
  assert.ok(await page.evaluate(() => location.hash === '#make' && document.body.classList.contains('mk')));
  assert.equal(await page.evaluate(() => document.querySelector('#mkcta').hidden), true, 'no entry to itself inside the maker');
  await ctx.close();
});

test('the entry sits beside the maps and does not make the head taller or the map smaller: the map is still a third of a short screen and the list still shows', { skip }, async () => {
  for (const lang of ['en', 'zh']) for (const v of ['world', 'us', 'cn']) {
    const { page, ctx } = await open(SHORT, `lang=${lang}&v=${v}`);
    const r = await page.evaluate(() => { const g = s => document.querySelector(s).getBoundingClientRect(); return { map: g('#stage').height - g('#legend').height, vh: innerHeight, listTop: g('#pick').top, trow: g('#trow').height, tabs: g('#tabs').height }; });
    assert.ok(r.map >= r.vh / 3 - 1 && r.listTop < r.vh - 60, JSON.stringify(r));
    assert.ok(r.trow <= r.tabs + 8, `${lang} ${v}: the entry took a row of its own: ` + JSON.stringify(r));
    await ctx.close();
  }
});

/* ---------- the bar over the list: the capital is one line of its own ---------- */
test('the bar over the list: the place and its state on one line, "★ Capital · name" on the line under it, in one piece, and the bar keeps its height (computer, phones, short phone; one capital and three; English and Chinese)', { skip }, async () => {
  const ones = [['us', 'US-AL', 1], ['world', 'ZAF', 3], ['world', 'BOL', 2], ['world', 'LKA', 2]];
  for (const [name, opts] of SCREENS) for (const lang of ['en', 'zh']) for (const [v, id, n] of ones) {
    const { page, ctx } = await open(opts, `lang=${lang}&v=${v}`);
    const before = await page.evaluate(() => { const b = document.querySelector('#pick').getBoundingClientRect(); return [b.top, b.height]; });
    await page.evaluate(id => window.__been.select(id), id); await page.waitForTimeout(250);
    const r = await page.evaluate(() => {
      const bar = document.querySelector('#pick'), line = bar.querySelector('.pline'), cap = bar.querySelector('.pcap'), b = bar.getBoundingClientRect();
      const tn = cap.firstChild, rects = []; // every line the capital's text is on
      const rg = document.createRange(); for (let i = 0; i < tn.length; i++) { rg.setStart(tn, i); rg.setEnd(tn, i + 1); const q = rg.getClientRects()[0]; if (q && q.width) rects.push(Math.round(q.top)); }
      const first = tn.textContent.indexOf('·') + 2; // the first name starts after "★ Capital · "
      return { top: b.top, h: b.height, lineBottom: line.getBoundingClientRect().bottom, capTop: cap.getBoundingClientRect().top, capBottom: cap.getBoundingClientRect().bottom, barBottom: b.bottom, lines: [...new Set(rects)].length, text: cap.textContent, cut: cap.scrollWidth > cap.clientWidth, title: bar.querySelector('.pmsg').title, status: line.textContent, starX: 0, first, firstChar: tn.textContent[first] };
    });
    const where = `${name} ${lang} ${id} ${JSON.stringify(r)}`;
    assert.deepEqual([r.top, r.h], before, where + ': the bar moved or changed height');
    assert.equal(r.lines, 1, where + ': the capital is on more than one line');
    assert.ok(r.capTop >= r.lineBottom - 1 && r.capBottom <= r.barBottom + 0.5, where + ': the capital is not on a line of its own under the status');
    assert.ok(r.text.startsWith('★') && r.text.replace(/ /g, ' ').startsWith(lang === 'en' ? (n > 1 ? '★ Capitals · ' : '★ Capital · ') : (v === 'us' ? '★ 首府 · ' : '★ 首都 · ')), where);
    assert.ok(!/★|·/.test(r.status), where + ': the status line carries the capital');
    if (r.cut) assert.ok(r.title.includes(r.text), where + ': text is cut and the whole of it is not in the title');
    await ctx.close();
  }
});

test('the card of a place we have been to: "★ Capital · name" is never left apart at the end of a line, in a narrow card', { skip }, async () => {
  for (const lang of ['en', 'zh']) for (const id of ['NLD', 'BRA', 'USA']) {
    const { page, ctx } = await open(SMALL, `lang=${lang}`);
    await page.evaluate(id => window.__been.select(id), id); await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      const p = document.querySelector('#card .rc'); if (!p) return null;
      const tn = p.firstChild, rg = document.createRange(), tops = [];
      const stop = tn.textContent.indexOf('·') + 2; // "★ Capital · " and the first letter of the name
      for (let i = 0; i <= stop; i++) { rg.setStart(tn, i); rg.setEnd(tn, i + 1); const q = rg.getClientRects()[0]; if (q && q.width) tops.push(Math.round(q.top)); }
      return { text: p.textContent, lines: [...new Set(tops)].length };
    });
    if (!r) continue;
    assert.equal(r.lines, 1, `${lang} ${id}: "${r.text}" is split`);
    await ctx.close();
  }
});
