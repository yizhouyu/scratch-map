// Short links (site.js shortLinks): the requests in mine.js without a browser, then the maker and a short link's page in a real
// browser against a pretend server (the real one, in the author's homepage repository, has its own tests).
//   npm i --no-save playwright-core   (once)  then  node --test tests/*.test.mjs   (the browser tests are skipped without it)
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { blank, encode, decode, sendLink, dropLink, linkedMap, linkGone } from '../mine.js';
import { SITE } from '../site.js';

/* ---------- mine.js, no browser ---------- */

test('the template ships with short links off', () => {
  assert.equal(SITE.shortLinks, null);
});

test('sendLink: POST to make a link, PUT with the token to change it; the form carries the same text as the long link', async () => {
  const calls = [], st = blank();
  st.marks.set('JPN', 3); st.a = 'Ann';
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => { calls.push({ url, init }); return new Response(JSON.stringify({ id: 'Ab3dE6fG' }), { status: 201 }); };
  try {
    const png = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' });
    const r = await sendLink('/m', null, { st, view: 'world', lang: 'en', png });
    assert.deepEqual([r.ok, r.status, r.data.id], [true, 201, 'Ab3dE6fG']);
    await sendLink('/m', { id: 'Ab3dE6fG', token: 'tok' }, { st, view: 'us', lang: 'zh', png: null });
  } finally { globalThis.fetch = real; }
  const [a, b] = calls;
  assert.deepEqual([a.url, a.init.method, a.init.headers], ['/m/', 'POST', {}]);
  assert.equal(a.init.body.get('state'), encode(st));
  assert.deepEqual([a.init.body.get('view'), a.init.body.get('lang'), a.init.body.get('image').size], ['world', 'en', 3]);
  assert.deepEqual([b.url, b.init.method, b.init.headers.Authorization, b.init.body.get('image')], ['/m/Ab3dE6fG', 'PUT', 'Bearer tok', null]);
});

test('dropLink: DELETE with the token; "already gone" counts as gone', async () => {
  const real = globalThis.fetch, seen = [];
  for (const [status, gone] of [[204, true], [410, true], [404, true], [403, false], [500, false]]) {
    globalThis.fetch = async (url, init) => { seen.push([url, init.method, init.headers.Authorization]); return new Response(null, { status }); };
    try { assert.equal(await dropLink('/m', { id: 'Ab3dE6fG', token: 'tok' }), gone, String(status)); } finally { globalThis.fetch = real; }
  }
  assert.deepEqual(seen[0], ['/m/Ab3dE6fG', 'DELETE', 'Bearer tok']);
  assert.deepEqual([401, 403, 404, 410, 429, 500].map(linkGone), [true, true, true, true, false, false]);
});

test('linkedMap reads the map the server put into the page, and nothing else', () => {
  const doc = meta => ({ querySelector: () => meta && { getAttribute: () => meta.content, dataset: meta.data } });
  const st = blank(); st.marks.set('FRA', 2); st.a = 'Ann'; st.b = 'Bo';
  const got = linkedMap(doc({ content: encode(st), data: { id: 'Ab3dE6fG', view: 'us' } }));
  assert.deepEqual([[...got.st.marks], got.st.a, got.st.b, got.id, got.view], [[['FRA', 2]], 'Ann', 'Bo', 'Ab3dE6fG', 'us']);
  assert.equal(linkedMap(doc(null)), null);
  assert.equal(linkedMap(doc({ content: 'nonsense', data: {} })), null);
  assert.deepEqual([...decode('#' + encode(st)).marks], [['FRA', 2]]);
});

/* ---------- in a browser ---------- */

const ROOT = fileURLToPath(new URL('..', import.meta.url));
let chromium = null;
try { ({ chromium } = await import('playwright-core')); } catch (e) { }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg' };
const ID = 'Ab3dE6fG', TOKEN = 'T'.repeat(43);
const LINKED_STATE = 'm=1.AAAAAAAAAAAAAMAAAAAAAAAAwAAAAAAAAAAAB.AD&a=Ann&b=Bo'; // China, France, Japan, and California for both
// The test server: the repository as files, and /m/<id> as the real server makes it (the map page, a <base> back to it, the map in a meta)
const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x');
    if (/^\/m\/[0-9A-Za-z]{8}$/.test(u.pathname)) {
      const html = (await readFile(join(ROOT, 'index.html'), 'utf8')).replace('<head>', `<head><base href="/">`)
        .replace('</head>', `<meta name="trip-map" content="${LINKED_STATE.replace(/&/g, '&amp;')}" data-id="${u.pathname.slice(3)}" data-view="us" data-lang="en"></head>`);
      res.writeHead(200, { 'content-type': 'text/html' }); return res.end(html);
    }
    let p = normalize(decodeURIComponent(u.pathname)).replace(/^(\.\.[/\\])+/, '');
    if (p.endsWith('/')) p += 'index.html';
    const b = await readFile(join(ROOT, p));
    res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }); res.end(b);
  } catch (e) { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port + '/';
let browser = null;
if (chromium) { try { browser = await chromium.launch({ channel: 'chrome', downloadsPath: `/tmp/scratch-map-test-dl-${process.pid}` }); } catch (e) { try { browser = await chromium.launch({ downloadsPath: `/tmp/scratch-map-test-dl-${process.pid}` }); } catch (e2) { } } }
const skip = browser ? false : 'playwright-core or Chrome is not available';
test.after(async () => { if (browser) await browser.close(); server.close(); });

const DESKTOP = { viewport: { width: 1280, height: 800 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const ready = page => page.waitForFunction(() => window.__been && window.__been.map && document.querySelector('#load').hidden).then(() => page.waitForTimeout(300));
const DRAFT = JSON.stringify({ duo: true, a: 'Ann', b: '', marks: { JPN: 3 } });
const SITE_ON = `export const SITE = { analytics: null, credit: null, shareX: true, shortLinks: { endpoint: '/m' }, moreMaps: [] };`;

// A page with short links on (or off), this browser's storage filled first, and a pretend server that records every request
async function open(opts, path, { storage = { 'been.mine': DRAFT }, on = true, answer = () => null } = {}) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage(), errors = [], requests = [];
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
  await ctx.addInitScript(st => { if (!sessionStorage.getItem('__seeded')) { sessionStorage.setItem('__seeded', '1'); for (const [k, v] of Object.entries(st)) localStorage.setItem(k, v); } }, storage);
  if (on) await page.route('**/site.js', r => r.fulfill({ contentType: 'text/javascript', body: SITE_ON }));
  await page.route(/\/m\/([0-9A-Za-z]{8})?$/, async route => {
    const r = route.request();
    if (r.method() === 'GET') return route.fallback(); // (a short link's page: the test server's)
    const body = r.postDataBuffer() || Buffer.alloc(0), text = body.toString('latin1');
    const field = k => { const m = text.match(new RegExp(`name="${k}"\\r\\n\\r\\n([^\\r]*)\\r\\n`)); return m ? Buffer.from(m[1], 'latin1').toString('utf8') : null; };
    const at = body.indexOf(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    const image = at < 0 ? null : { width: body.readUInt32BE(at + 16), height: body.readUInt32BE(at + 20) };
    const req = { method: r.method(), path: new URL(r.url()).pathname, auth: r.headers().authorization || null, state: field('state'), view: field('view'), lang: field('lang'), image, bytes: body.length };
    requests.push(req);
    const custom = answer(req);
    if (custom) return route.fulfill(custom);
    if (req.method === 'POST') return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: ID, url: base + 'm/' + ID, token: TOKEN }) });
    if (req.method === 'PUT') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: ID }) });
    return route.fulfill({ status: 204 });
  });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)|ERR_/.test(m.text())) errors.push(m.text()); });
  await page.goto(base + path); await ready(page);
  return { page, ctx, errors, requests };
}
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('been.link')));
const markInList = async (page, id) => { await page.fill('#findq', id === 'FRA' ? 'France' : 'Mexico'); await page.waitForTimeout(150); await page.$eval('#list .mrow .chip', b => b.click()); await page.waitForTimeout(80); await page.$eval('#pop button[data-k="3"]', b => b.click()); }; // (the place's button in the list opens the card: Both)

test('off (the template): no short-link button, the old words, nothing is ever sent', { skip }, async () => {
  const { page, ctx, errors, requests } = await open(DESKTOP, '?still=1&lang=en#make', { on: false });
  assert.equal(await page.$('#actshort'), null);
  assert.equal(await page.$('#short'), null);
  assert.equal(await page.textContent('#acts .priv'), 'Nothing is uploaded: the link is the whole map.');
  await page.$eval('#actcopy', b => b.click()); await page.waitForTimeout(200);
  assert.deepEqual([requests, errors], [[], []]); await ctx.close();
});

test('on: nothing is sent before the press; the press sends the map and its picture, copies the short link and shows it', { skip }, async () => {
  const { page, ctx, errors, requests } = await open(DESKTOP, '?still=1&lang=en&theme=dark#make');
  assert.equal(await page.textContent('#actshort'), 'Get short link');
  assert.equal(await page.textContent('#acts .priv'), "Copy link uploads nothing. A short link stores this map on this site's server.");
  await page.$eval('#actcopy', b => b.click());
  await markInList(page, 'FRA'); await page.waitForTimeout(400);
  assert.deepEqual(requests, [], 'Copy link and marking send nothing');
  await page.click('#actshort');
  await page.waitForFunction(() => !document.querySelector('#short').hidden);
  assert.equal(requests.length, 1);
  const [r] = requests;
  assert.deepEqual([r.method, r.path, r.auth, r.view, r.lang], ['POST', '/m/', null, 'world', 'en']);
  assert.equal(r.state, await page.evaluate(() => window.__been.M.encode(window.__been.mine())));
  assert.deepEqual(r.image, { width: 1200, height: 630 }, 'the preview picture, 1200 x 630');
  assert.ok(r.bytes < 450 * 1024, `the upload fits the server's limit (${r.bytes} bytes)`);
  assert.deepEqual(await stored(page), { id: ID, token: TOKEN, url: base + 'm/' + ID });
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), base + 'm/' + ID);
  assert.match(await page.textContent('#short'), new RegExp(`m/${ID}·Updates as you edit·Delete$`));
  assert.ok(await page.evaluate(() => document.querySelector('#acts .priv').hidden));
  await page.waitForTimeout(1700);
  assert.equal(await page.textContent('#actshort'), 'Copy short link');
  await page.click('#actshort'); await page.waitForTimeout(100);
  assert.equal(requests.length, 1, 'a second press only copies');
  assert.deepEqual(errors, []); await ctx.close();
});

test('every later change updates the same link a moment later, with the token; Delete takes two taps', { skip }, async () => {
  const link = JSON.stringify({ id: ID, token: TOKEN, url: base + 'm/' + ID });
  const { page, ctx, errors, requests } = await open(DESKTOP, '?still=1&lang=zh#make', { storage: { 'been.mine': DRAFT, 'been.link': link } });
  assert.equal(await page.textContent('#actshort'), '复制短链接');
  await page.waitForTimeout(500);
  assert.deepEqual(requests, [], 'opening the maker sends nothing');
  await markInList(page, 'FRA'); await page.waitForTimeout(500);
  await markInList(page, 'MEX'); await page.waitForTimeout(600);
  assert.deepEqual(requests, [], 'not yet: it waits for the changes to stop');
  await page.waitForTimeout(2600);
  assert.equal(requests.length, 1, 'one update for both changes');
  assert.deepEqual([requests[0].method, requests[0].path, requests[0].auth, requests[0].lang], ['PUT', '/m/' + ID, 'Bearer ' + TOKEN, 'zh']);
  assert.equal(requests[0].state, await page.evaluate(() => window.__been.M.encode(window.__been.mine())));
  assert.deepEqual(requests[0].image, { width: 1200, height: 630 });
  await page.click('#shortdel');
  assert.equal(await page.textContent('#shortdel'), '再点一次就删除');
  assert.equal(requests.length, 1, 'one tap only asks');
  await page.click('#shortdel'); await page.waitForTimeout(300);
  assert.deepEqual([requests[1].method, requests[1].path, requests[1].auth], ['DELETE', '/m/' + ID, 'Bearer ' + TOKEN]);
  assert.equal(await stored(page), null);
  assert.ok(await page.evaluate(() => document.querySelector('#short').hidden && !document.querySelector('#acts .priv').hidden));
  assert.equal(await page.textContent('#actshort'), '生成短链接');
  await markInList(page, 'FRA'); await page.waitForTimeout(2800);
  assert.equal(requests.length, 2, 'deleted: changes are not sent any more');
  assert.deepEqual(errors, []); await ctx.close();
});

test('the server says the link is gone: this browser forgets it and says so; a refused map says why', { skip }, async () => {
  const link = JSON.stringify({ id: ID, token: TOKEN, url: base + 'm/' + ID });
  const { page, ctx, errors } = await open(DESKTOP, '?still=1&lang=en#make', { storage: { 'been.mine': DRAFT, 'been.link': link }, answer: r => r.method === 'PUT' ? { status: 410, contentType: 'application/json', body: '{"removed":true}' } : r.method === 'POST' ? { status: 400, contentType: 'application/json', body: '{"error":"x"}' } : null });
  await markInList(page, 'FRA'); await page.waitForTimeout(3000);
  assert.equal(await stored(page), null);
  assert.match(await page.textContent('#toast'), /no longer exists/);
  await page.$eval('#actshort', b => b.click()); await page.waitForTimeout(500);
  assert.match(await page.textContent('#toast'), /web address/);
  assert.equal(await stored(page), null);
  assert.deepEqual(errors.filter(e => !/status of (410|400)/.test(e)), [], 'only the browser\'s own notes of the two refused requests'); await ctx.close();
});

test("a short link's page: the map from the server, on the map it was made on, read-only; Copy link copies the short address", { skip }, async () => {
  for (const opts of [DESKTOP, PHONE]) {
    const { page, ctx, errors, requests } = await open(opts, `m/${ID}?still=1&lang=en`).catch(e => { throw new Error((opts.isMobile ? 'phone: ' : 'desktop: ') + e.message); });
    assert.deepEqual(await page.evaluate(() => [window.__been.MODE, window.__been.S.view, location.pathname, location.hash]), ['view', 'us', '/m/' + ID, '']);
    assert.deepEqual(await page.evaluate(() => [...window.__been.mine().marks].sort()), [['CHN', 3], ['FRA', 3], ['JPN', 1], ['US-CA', 3]]);
    assert.equal(await page.textContent('#ctaremix'), 'Edit this one');
    await page.$eval('#share', b => b.click()); await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), base + 'm/' + ID);
    await page.click('#ctamake'); await ready(page);
    assert.deepEqual(await page.evaluate(() => [window.__been.MODE, location.pathname, location.hash]), ['make', '/', '#make'], '"Make your own" goes to the maker of the map page');
    assert.deepEqual([requests, errors], [[], []]); await ctx.close();
  }
});

test('the browser that made the short link sees "Edit this map", which opens its own draft (no copy is made)', { skip }, async () => {
  const link = JSON.stringify({ id: ID, token: TOKEN, url: base + 'm/' + ID });
  const { page, ctx, errors } = await open(DESKTOP, `m/${ID}?still=1&lang=en`, { storage: { 'been.mine': DRAFT, 'been.link': link } });
  assert.equal(await page.textContent('#ctaremix'), 'Edit this map');
  await page.click('#ctaremix'); await ready(page);
  assert.deepEqual(await page.evaluate(() => [window.__been.MODE, location.pathname, localStorage.getItem('been.mine'), localStorage.getItem('been.mine.prev')]), ['make', '/', DRAFT, null]);
  assert.deepEqual(errors, []); await ctx.close();
});

test('analytics on a short link count the page as /m/, never which map', { skip }, async () => {
  const ctx = await browser.newContext(DESKTOP), page = await ctx.newPage();
  await page.route('**/site.js', r => r.fulfill({ contentType: 'text/javascript', body: `export const SITE = { analytics: { host: '127.0.0.1', goatcounter: 'https://gc.example/count', ga: 'G-TEST', cloudflare: 'tok' }, credit: null, shareX: true, shortLinks: { endpoint: '/m' }, moreMaps: [] };` }));
  await page.route(/gc\.example|googletagmanager|cloudflareinsights|zgo\.at/, r => r.abort());
  await page.addInitScript(() => { window.__trackTest = { live: true }; window.__gc = []; window.__ga = []; window.goatcounter = { count: v => window.__gc.push(v) }; window.gtag = function () { window.__ga.push([].slice.call(arguments)); }; });
  await page.goto(base + `m/${ID}?still=1&lang=en`); await ready(page);
  const sent = await page.evaluate(() => JSON.stringify([window.__gc, window.__ga]));
  assert.ok(!sent.includes(ID), sent);
  assert.ok(sent.includes('"path":"/m/"'), 'the page view is /m/');
  assert.ok(sent.includes('trip/open_shared/short'));
  assert.equal(await page.$('script[src*="cloudflareinsights"]'), null);
  await ctx.close();
});
