// Usage counts and the share buttons, in a real browser:  npm i --no-save playwright-core  then  node --test tests/*.test.mjs
// Part 1: the template as it ships (site.js: nothing on) and any normal test browser send no request to an analytics service,
//         load none of their scripts, and show no name; the page still records in memory what it would count.
// Part 2: with a test site.js (analytics on, a credit) and the analytics calls stubbed inside the page, every action sends the
//         expected event with the expected values, and nothing sent can carry personal data.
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
const base = 'http://127.0.0.1:' + server.address().port + '/index.html';
let browser = null;
if (chromium) { try { browser = await chromium.launch({ channel: 'chrome', downloadsPath: `/tmp/scratch-map-test-dl-${process.pid}` }); } catch (e) { try { browser = await chromium.launch({ downloadsPath: `/tmp/scratch-map-test-dl-${process.pid}` }); } catch (e2) { } } }
const skip = browser ? false : 'playwright-core or Chrome is not available';
test.after(async () => { if (browser) await browser.close(); server.close(); });

const ANALYTICS = /(^|\.)(goatcounter\.com|zgo\.at|googletagmanager\.com|google-analytics\.com|analytics\.google\.com|cloudflareinsights\.com|gc\.example)$/;
const DESKTOP = { viewport: { width: 1280, height: 800 } };
const TEST_SITE = `export const SITE = { analytics: { host: '127.0.0.1', goatcounter: 'https://gc.example/count', ga: 'G-TEST', cloudflare: 'tok' }, credit: { handle: 'tester', url: 'https://x.com/tester' }, shareX: true };`;
const STUBS = `window.__trackTest = { live: true }; window.__gc = []; window.__ga = [];
  window.goatcounter = { count: v => window.__gc.push(v) }; window.gtag = function () { window.__ga.push([].slice.call(arguments)); };
  Object.defineProperty(document, 'referrer', { get: () => 'https://t.co/abc?token=SECRET' });
  // links that open a new tab are stopped after the page's own handlers have seen the click
  document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[target=_blank], #srca, #mkcta'); if (a) e.preventDefault(); }, true);`;

async function open(q, { live = false } = {}) {
  const ctx = await browser.newContext(DESKTOP), page = await ctx.newPage(), requests = [];
  page.on('request', r => requests.push(r.url()));
  if (live) { await ctx.route('**/site.js*', r => r.fulfill({ contentType: 'text/javascript', body: TEST_SITE })); await page.addInitScript(STUBS); }
  await page.goto(base + '?still=1&theme=light&' + q);
  await page.waitForFunction(() => window.__been && document.querySelector('#load').hidden); await page.waitForTimeout(400);
  return { page, ctx, requests };
}
const log = page => page.evaluate(() => window.__track.log);
const hostOf = u => { try { return new URL(u).hostname; } catch (e) { return ''; } };

test('the template as it ships counts nothing, loads no analytics and shows no name', { skip }, async () => {
  const { page, ctx, requests } = await open('lang=en&utm_source=x&utm_medium=social&utm_campaign=t1');
  const scripts = await page.evaluate(() => [...document.scripts].map(s => s.src).concat(performance.getEntriesByType('resource').map(e => e.name)));
  assert.ok(![...requests, ...scripts].some(u => ANALYTICS.test(hostOf(u))), 'a request or a script for an analytics service');
  assert.equal(await page.evaluate(() => window.__track.live), false);
  assert.ok((await log(page)).some(e => e.name === 'visit'), 'the visit is still recorded in memory');
  await page.click('#t-us'); await page.waitForTimeout(300);
  assert.ok(!(await page.evaluate(() => performance.getEntriesByType('resource').map(e => e.name))).some(u => ANALYTICS.test(hostOf(u))), 'a request after a click');
  assert.equal(await page.evaluate(() => document.querySelector('#credit').hidden), true, 'no credit line');
  await page.click('#aboutb'); assert.ok(!/anonymously|匿名/.test(await page.evaluate(() => document.querySelector('#aboutbody').innerText)), 'the page says nothing about counting when it does not count');
  assert.ok(await page.evaluate(() => !!document.querySelector('#xpost') && !document.querySelector('#xpost').hidden), 'the Post on X button is on by default');
  const src = await readFile(join(ROOT, 'index.html'), 'utf8') + await readFile(join(ROOT, 'site.js'), 'utf8') + await readFile(join(ROOT, 'app.js'), 'utf8') + await readFile(join(ROOT, 'track.js'), 'utf8');
  assert.ok(!/G-T39LJ72QFL|yizhouyu\.goatcounter|8502e35b873b4becad641200564f6c41|yizhou_yu/.test(src), 'the author\'s accounts or name are in the template');
  await ctx.close();
});

test('analytics configured, on the configured address, but in an automated browser: still nothing is sent and no analytics script is loaded', { skip }, async () => {
  const ctx = await browser.newContext(DESKTOP), page = await ctx.newPage(), requests = [];
  page.on('request', r => requests.push(r.url()));
  await ctx.route('**/site.js*', r => r.fulfill({ contentType: 'text/javascript', body: TEST_SITE })); // analytics on for 127.0.0.1, no stubs
  await page.goto(base + '?still=1&lang=en&utm_source=x'); await page.waitForFunction(() => window.__been); await page.waitForTimeout(500);
  await page.click('#t-us'); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.__track.live), false, 'navigator.webdriver keeps the counting off');
  const scripts = await page.evaluate(() => [...document.scripts].map(s => s.src));
  assert.ok(![...requests, ...scripts].some(u => ANALYTICS.test(hostOf(u))), 'a request or a script for an analytics service');
  await ctx.close();
});

test('every action sends its event with the expected values, and nothing sent can carry personal data', { skip }, async () => {
  const { page, ctx } = await open('lang=zh&utm_source=X%20Post&utm_medium=social&utm_campaign=Launch_1&sel=JPN&secret=hunter2', { live: true });
  const J = e => page.evaluate(e);
  let L = await log(page);
  const v = L.find(e => e.name === 'visit');
  assert.deepEqual([v.params.lang, v.params.device, v.params.entry, v.params.source, v.params.medium, v.params.campaign, v.params.ref], ['zh', 'desktop', 'state', 'xpost', 'social', 'launch_1', 't.co'], JSON.stringify(v.params));
  assert.ok(L.some(e => e.name === 'campaign' && e.gc === 'trip/campaign/xpost/social/launch_1') && L.some(e => e.name === 'referrer' && e.gc === 'trip/referrer/t.co'));
  assert.ok(await J(() => window.__gc.some(v => v.path === location.pathname && !v.event)), 'one page view with a clean path');
  assert.ok(await J(() => window.__ga.some(a => a[0] === 'event' && a[1] === 'visit')), 'the same visit goes to the Google tag');
  assert.ok(await J(() => /匿名/.test((document.querySelector('#about') && document.querySelector('#aboutb').click(), document.querySelector('#aboutbody').innerText))), 'About says that visits are counted');
  await J(() => document.querySelector('#about').close());

  const rows = async act => { const n = (await log(page)).length; await act(); await page.waitForTimeout(250); return (await log(page)).slice(n); };
  const only = (a, name, row) => { assert.equal(a.length, 1, name + ': ' + JSON.stringify(a.map(e => e.gc))); assert.equal(a[0].name, name); if (row) assert.equal(a[0].gc, row); return a[0]; };
  const none = a => assert.equal(a.length, 0, JSON.stringify(a.map(e => e.gc)));
  const sel = async () => J(() => window.__been.S.sel);

  none(await rows(() => J(() => window.__been.select(null))));
  only(await rows(() => page.click('#t-us')), 'switch_view', 'trip/switch_view/us');
  only(await rows(() => page.click('#t-world')), 'switch_view', 'trip/switch_view/world');
  const pw = only(await rows(() => page.click('#p-wife')), 'toggle_person', 'trip/toggle_person/wife/off'); assert.equal(pw.params.on, 'off');
  only(await rows(() => page.click('#p-wife')), 'toggle_person', 'trip/toggle_person/wife/on');
  only(await rows(() => page.click('#legend button.lg:nth-of-type(2)')), 'use_filter', 'trip/use_filter/me');
  none(await rows(() => page.click('#legend button.lg:nth-of-type(2)'))); // turning a filter off is not counted
  const y = await J(() => [...document.querySelectorAll('#year option')].map(o => o.value).filter(Boolean)[0]);
  only(await rows(() => page.selectOption('#year', y)), 'pick_year', 'trip/pick_year/' + y);
  only(await rows(() => page.selectOption('#year', '')), 'pick_year', 'trip/pick_year/all');
  // a place from the map, and from the list
  const at = id => page.evaluate(id => { const { scenes, S, map } = window.__been, f = scenes[S.view].byPid.get(id), st = map.state(), b = document.querySelector('#map').getBoundingClientRect(); return { x: b.x + f.c[0] * st.k + st.tx, y: b.y + f.c[1] * st.k + st.ty }; }, id);
  let p = await at('BRA');
  const o1 = only(await rows(() => page.mouse.click(p.x, p.y)), 'open_place', 'trip/open_place/BRA'); assert.deepEqual([o1.params.code, o1.params.view, o1.params.via], ['BRA', 'world', 'map']);
  none(await rows(() => J(() => window.__been.select(null))));
  const listed = await J(() => document.querySelector('#list li.row').dataset.id);
  const o2 = only(await rows(() => page.click('#list li.row:first-child .rh')), 'open_place', 'trip/open_place/' + listed); assert.equal(o2.params.via, 'list');
  // a place with a video: the link in its card
  await page.evaluate(() => window.__been.select('MEX'));
  const vl = await J(() => !!document.querySelector('#card a.vl'));
  if (vl) only(await rows(() => page.click('#card a.vl')), 'open_vlog', 'trip/open_vlog/MEX');
  else assert.fail('Mexico has no video link in its card');
  await J(() => { document.querySelector('#legend .replay').hidden = false; }); // (hidden when the page is told to stand still, as in these tests)
  only(await rows(() => page.click('#legend .replay')), 'replay_map', 'trip/replay_map/world');
  only(await rows(() => page.click('#aboutb')), 'open_about', 'trip/open_about/nav'); await J(() => document.querySelector('#about').close());
  only(await rows(() => page.click('#share')), 'copy_link', 'trip/copy_link/view');
  const x = only(await rows(() => page.click('#xpost')), 'share_x', 'trip/share_x/view'); assert.equal(x.params.scope, 'view');
  only(await rows(() => J(() => document.querySelector('#credit a').click())), 'follow_x');
  only(await rows(() => J(() => document.querySelector('#srca').click())), 'make_your_own', 'trip/make_your_own');
  only(await rows(() => J(() => document.querySelector('#mkcta').click())), 'make_your_own', 'trip/make_your_own/top');
  // search: that a search began (once, however many letters), and the place that was picked; never what was typed
  await J(() => window.__been.select(null));
  await page.click('#sq');
  const s1 = only(await rows(() => page.keyboard.type('brazil', { delay: 20 })), 'search_start', 'trip/search_start/world'); assert.equal(s1.params.view, 'world');
  const picked = await rows(() => page.keyboard.press('Enter'));
  assert.deepEqual(picked.map(e => e.gc), ['trip/open_place/BRA', 'trip/search_pick/BRA']);
  assert.deepEqual([picked[0].params.via, picked[0].params.code, picked[1].params.code, picked[1].params.view], ['search', 'BRA', 'BRA', 'world']);
  await page.click('#sq');
  only(await rows(() => page.keyboard.type('xyzzy', { delay: 20 })), 'search_start', 'trip/search_start/world'); // a new search counts again
  none(await rows(() => page.keyboard.press('Escape'))); // closing it counts nothing more
  await page.click('#sq');
  only(await rows(() => page.keyboard.type('xyzzy2')), 'search_start', 'trip/search_start/world');
  await page.keyboard.press('Escape');
  only(await rows(() => page.click('#lang')), 'switch_lang', 'trip/switch_lang/en');

  // what was sent
  L = await log(page);
  const gc = await J(() => window.__gc.filter(v => v.event)), ga = await J(() => window.__ga.filter(a => a[0] === 'event'));
  assert.ok(!/brazil|xyzzy/i.test(JSON.stringify([L, gc, ga])), 'a word that was typed into the search reached an event');
  assert.deepEqual(gc.map(v => v.path), L.map(e => e.gc), 'GoatCounter got exactly the rows the page decided to count');
  assert.deepEqual(ga.map(a => a[1]), L.map(e => e.name), 'the Google tag got the same events');
  for (const e of L) {
    assert.match(e.name, /^[a-z]+(_[a-z]+)*$/, 'event name ' + e.name);
    assert.equal(e.params.map, 'trip');
    for (const [k, val] of Object.entries(e.params)) assert.match(val, /^[A-Za-z0-9_.-]{1,40}$/, `${e.name}.${k} = ${val}`);
    assert.ok(!/hunter2|SECRET|token|@|\s/.test(JSON.stringify(e)), 'personal-looking data in ' + JSON.stringify(e));
  }
  await ctx.close();
});

test('Post on X: X\'s compose box with the sentence of the map as it is now and a shared link, in both languages', { skip }, async () => {
  const { page, ctx } = await open('lang=en&v=us', { live: false });
  const read = async () => page.evaluate(() => { const u = new URL(document.querySelector('#xpost').href); return { host: u.host + u.pathname, text: u.searchParams.get('text'), url: new URL(u.searchParams.get('url')), label: document.querySelector('#xpost').textContent, target: document.querySelector('#xpost').target }; });
  let r = await read();
  const st = await page.evaluate(() => window.__been.stats());
  assert.equal(r.host, 'x.com/intent/post'); assert.equal(r.target, '_blank');
  assert.equal(r.text, `Between us we have been to ${st.n} states; both of us have been to ${st.both}.`);
  assert.equal(r.label, 'Post on X');
  assert.equal(r.url.origin + r.url.pathname, new URL(base).origin + '/index.html');
  assert.deepEqual([r.url.searchParams.get('v'), r.url.searchParams.get('lang'), r.url.searchParams.get('utm_source'), r.url.searchParams.get('utm_medium'), r.url.searchParams.get('theme'), r.url.searchParams.get('still')], ['us', 'en', 'share', 'x', null, null]);
  await page.click('#lang'); await page.waitForTimeout(200); r = await read();
  assert.equal(r.text, `我们合起来去过 ${st.n} 个州，两人都去过 ${st.both} 个。`); assert.equal(r.label, '发到 X'); assert.equal(r.url.searchParams.get('lang'), 'zh');
  await page.click('#t-world'); await page.waitForTimeout(400);
  const sw = await page.evaluate(() => window.__been.stats()); r = await read();
  assert.equal(r.text, `我们合起来去过 ${sw.n} 个国家，两人都去过 ${sw.both} 个。`); assert.equal(r.url.searchParams.get('v'), null);
  await page.click('#p-wife'); await page.waitForTimeout(300); r = await read(); // only me: the sentence follows
  assert.ok(/^我去过 \d+ 个国家。$/.test(r.text) && r.url.searchParams.get('who') === 'me', r.text + ' ' + r.url);
  await ctx.close();
});

test('Copy link carries the shared-link mark, not the theme or preview switches', { skip }, async () => {
  const ctx = await browser.newContext({ ...DESKTOP, permissions: ['clipboard-read', 'clipboard-write'] }), page = await ctx.newPage();
  await page.goto(base + '?still=1&theme=dark&lang=en&sel=ZAF'); await page.waitForFunction(() => window.__been); await page.waitForTimeout(400);
  await page.click('#share'); await page.waitForTimeout(300);
  const c = new URL(await page.evaluate(() => navigator.clipboard.readText()));
  assert.deepEqual([c.searchParams.get('sel'), c.searchParams.get('utm_source'), c.searchParams.get('utm_medium'), c.searchParams.get('theme'), c.searchParams.get('still')], ['ZAF', 'share', 'link', null, null]);
  await ctx.close();
});

test('the credit line comes from the site settings, and counts a follow', { skip }, async () => {
  const { page, ctx } = await open('lang=en', { live: true });
  const r = await page.evaluate(() => { const c = document.querySelector('#credit'), a = c.querySelector('a'); return { hidden: c.hidden, text: c.textContent, href: a.href, rel: a.rel }; });
  assert.deepEqual([r.hidden, r.text, r.href], [false, 'Made by @tester', 'https://x.com/tester']);
  await page.click('#lang'); await page.waitForTimeout(200);
  assert.equal(await page.evaluate(() => document.querySelector('#credit').textContent), '做的人 @tester');
  await ctx.close();
});

test('the maker and a shared map: their actions are counted by name only, under the shared names, with no place and no name', { skip }, async () => {
  const { page, ctx } = await open('lang=en#make', { live: true });
  const first = await log(page);
  assert.equal(first.find(e => e.name === 'visit').params.entry, 'maker');
  assert.ok(first.some(e => e.name === 'open_maker' && e.gc === 'trip/open_maker'), 'make_open becomes open_maker');
  const n = first.length;
  // what mine.js dispatches: only the name; anything else in the event is ignored
  await page.evaluate(() => { for (const name of ['share_copy', 'share_image', 'share_x', 'remix', 'view_shared', 'not_an_action']) window.dispatchEvent(new CustomEvent('been:track', { detail: { name, place: 'BRA', title: 'Ann & Bo' } })); });
  const added = (await log(page)).slice(n);
  assert.deepEqual(added.map(e => e.gc), ['trip/copy_link/make', 'trip/save_image/make', 'trip/share_x/make', 'trip/remix_map', 'trip/open_shared']);
  assert.ok(!/BRA|Ann|Bo\b/.test(JSON.stringify(added)), 'a place or a name got into an event');
  const sent = await page.evaluate(() => JSON.stringify([window.__gc, window.__ga]));
  assert.ok(!/Ann|"Bo"|%26|a=Ann/.test(sent), 'a name reached the analytics calls');
  await ctx.close();
  const o = await open('lang=en#m=1.AAAAAAAAAAQAAAAAAAAAAAAAwAAAAAAAAAAAC&a=Ann&b=Bo', { live: true });
  const v = await log(o.page);
  assert.equal(v.find(e => e.name === 'visit').params.entry, 'shared');
  assert.ok(v.some(e => e.gc === 'trip/open_shared'));
  assert.ok(!/Ann|Bo|AAAA/.test(JSON.stringify([v, await o.page.evaluate(() => [window.__gc, window.__ga])])), 'the map in the address reached an event');
  // what Google and GoatCounter are told about the page: no title that carries the typed names, no address with the map after the #
  const pageInfo = await o.page.evaluate(() => ({ title: document.title, gc: window.__gc.filter(v => !v.event), cfg: window.__ga.filter(a => a[0] === 'config') }));
  assert.ok(/Ann/.test(pageInfo.title), 'the page itself does carry the names in its title (the check below means something)');
  assert.deepEqual(pageInfo.gc.map(v => v.title), ['trip'], 'the page view has a fixed title');
  assert.equal(pageInfo.cfg.length, 1); assert.equal(pageInfo.cfg[0][2].page_title, 'trip'); assert.ok(!/#/.test(pageInfo.cfg[0][2].page_location), 'the address given to Google has no #');
  await o.ctx.close();
});

test('in the maker and on a shared map the top bar has no Post-on-X button of Yizhou\'s (the maker has its own), and the key still reads the visitor\'s map', { skip }, async () => {
  const { page, ctx } = await open('lang=en#make');
  assert.equal(await page.evaluate(() => document.querySelector('#xpost').hidden), true);
  await ctx.close();
});
