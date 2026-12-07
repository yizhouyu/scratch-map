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
async function open(opts, path, { storage = { 'been.mine': DRAFT }, on = true, site = SITE_ON, answer = () => null } = {}) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage(), errors = [], requests = [];
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
  await ctx.addInitScript(st => { if (!sessionStorage.getItem('__seeded')) { sessionStorage.setItem('__seeded', '1'); for (const [k, v] of Object.entries(st)) localStorage.setItem(k, v); } }, storage);
  if (on) await page.route('**/site.js', r => r.fulfill({ contentType: 'text/javascript', body: site }));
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
const until = async (f, ms = 10000) => { const t0 = Date.now(); while (!f() && Date.now() - t0 < ms) await new Promise(r => setTimeout(r, 50)); };
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('been.link')));
const markInList = async (page, id) => { await page.fill('#findq', id === 'FRA' ? 'France' : 'Mexico'); await page.waitForTimeout(150); await page.$eval('#list .mrow .chip', b => b.click()); await page.waitForTimeout(80); await page.$eval('#pop button[data-k="3"]', b => b.click()); }; // (the place's button in the list opens the card: Both)

test('off (the template): no short-link button, the old words, nothing is ever sent', { skip }, async () => {
  const { page, ctx, errors, requests } = await open(DESKTOP, '?still=1&lang=en#make', { on: false });
  assert.equal(await page.$('#actshort'), null);
  assert.equal(await page.textContent('#actcopy'), 'Copy link');
  assert.equal(await page.$('#short'), null);
  assert.deepEqual([await page.$('#editln'), await page.$('.nmhint')], [null, null]);
  assert.equal(await page.textContent('#acts .priv'), 'Nothing is uploaded: the link is the whole map.');
  await page.$eval('#actcopy', b => b.click()); await page.waitForTimeout(200);
  assert.deepEqual([requests, errors], [[], []]); await ctx.close();
});

test('on: one link button, "Get your link"; nothing is sent before the press; the press sends the map and its picture, copies the short link and shows it', { skip }, async () => {
  const { page, ctx, errors, requests } = await open(DESKTOP, '?still=1&lang=en&theme=dark#make');
  assert.equal(await page.$('#actcopy'), null, 'no long-link button');
  assert.equal(await page.$('#fulllink'), null, 'no "copy the full link" line unless site.js asks for it');
  assert.equal(await page.textContent('.nmhint'), 'Names appear in the preview. You can leave them blank.');
  assert.equal(await page.textContent('#acts .priv'), 'Get your link saves this map, the names you typed and a preview picture on this site. No account, no IP kept. Delete any time.');
  assert.deepEqual(await page.$$eval('#acts > button', bs => bs.map(b => [b.id, b.textContent, b.className])), [['actshort', 'Get your link', 'pri'], ['actimg', 'Save image', ''], ['actx', 'Post to X', '']]);
  await markInList(page, 'FRA'); await page.waitForTimeout(400);
  assert.deepEqual(requests, [], 'marking sends nothing');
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
  assert.equal(await page.getAttribute('#short a', 'href'), base + 'm/' + ID, 'the link to share never carries the token');
  assert.deepEqual(await page.$$eval('#editln > span', s => s.map(x => x.textContent)), ['✓ This browser can edit this link.', 'Save your private edit link so you can edit or delete it from any device: Copy edit link · Send to myself'], 'one line each; why to keep it');
  assert.equal(await page.textContent('#editcopy'), 'Copy edit link', 'never just "Copy", beside "Copy link"');
  await page.click('#editcopy'); await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), base + 'm/' + ID + '#k=' + TOKEN, 'Copy edit link: the private edit link');
  assert.ok(await page.evaluate(() => document.querySelector('#acts .priv').hidden));
  await page.waitForTimeout(1700);
  assert.equal(await page.textContent('#actshort'), 'Copy link');
  await page.click('#actshort'); await page.waitForTimeout(100);
  assert.equal(requests.length, 1, 'a second press only copies');
  assert.deepEqual(errors, []); await ctx.close();
});

test('every later change updates the same link a moment later, with the token; Delete takes two taps', { skip }, async () => {
  const link = JSON.stringify({ id: ID, token: TOKEN, url: base + 'm/' + ID });
  const { page, ctx, errors, requests } = await open(DESKTOP, '?still=1&lang=zh#make', { storage: { 'been.mine': DRAFT, 'been.link': link } });
  assert.deepEqual(await page.$$eval('#acts > button', bs => bs.map(b => b.textContent)), ['复制链接', '存图', '发到 X']);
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
  assert.equal(await page.textContent('#actshort'), '获取链接');
  assert.equal(await page.textContent('#acts .priv'), '获取链接会把这张图、你填的名字和一张预览图存到本站。不要账号，不记 IP，随时可以删。');
  await markInList(page, 'FRA'); await page.waitForTimeout(2800);
  assert.equal(requests.length, 2, 'deleted: changes are not sent any more');
  assert.deepEqual(errors, []); await ctx.close();
});

test('the server says the link is gone: this browser forgets it and says so; a refused map says why', { skip }, async () => {
  const link = JSON.stringify({ id: ID, token: TOKEN, url: base + 'm/' + ID });
  const { page, ctx, errors } = await open(DESKTOP, '?still=1&lang=en#make', { storage: { 'been.mine': DRAFT, 'been.link': link }, answer: r => r.method === 'PUT' ? { status: 410, contentType: 'application/json', body: '{"removed":true}' } : r.method === 'POST' ? { status: 400, contentType: 'application/json', body: '{"error":"x"}' } : null });
  await markInList(page, 'FRA');
  await page.waitForFunction(() => localStorage.getItem('been.link') === null, null, { timeout: 10000 }); // (2.5 s after the change, and the picture)
  assert.match(await page.textContent('#toast'), /no longer exists/);
  await page.$eval('#actshort', b => b.click()); await page.waitForTimeout(500);
  assert.match(await page.textContent('#toast'), /web address.*The full link was copied/);
  assert.equal(await stored(page), null);
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await page.evaluate(() => window.__been.M.shareUrl(window.__been.mine())), 'the long link instead');
  assert.deepEqual(errors.filter(e => !/status of (410|400)/.test(e)), [], 'only the browser\'s own notes of the two refused requests'); await ctx.close();
});

test('no short link can be made (offline, or the server fails): the long link is copied instead, the note says so, nothing is stored', { skip }, async () => {
  for (const [how, answer] of [['offline', null], ['500', () => ({ status: 500, contentType: 'application/json', body: '{"error":"x"}' })], ['429', () => ({ status: 429, body: '' })]]) {
    const { page, ctx, errors, requests } = await open(PHONE, '?still=1&lang=zh#make', { answer: answer || (() => null) });
    if (!answer) await page.route(/\/m\/$/, r => r.abort('internetdisconnected'));
    await markInList(page, 'FRA'); await page.waitForTimeout(200);
    await page.$eval('#actshort', b => b.click()); await page.waitForTimeout(600);
    const long = await page.evaluate(() => window.__been.M.shareUrl(window.__been.mine()));
    assert.match(long, /\/make\/#m=/, how);
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), long, how + ': the long link is on the clipboard');
    assert.equal(await page.textContent('#toast span'), '没能生成短链接，已复制完整链接。', how);
    assert.equal(await page.textContent('#actshort'), '已复制', how);
    assert.equal(await stored(page), null, how);
    assert.ok(await page.evaluate(() => document.querySelector('#short').hidden), how);
    assert.equal(requests.length, answer ? 1 : 0, how);
    await page.waitForTimeout(1700);
    assert.equal(await page.textContent('#actshort'), '获取链接', how + ': the button is back, to try again');
    assert.deepEqual(errors.filter(e => !/status of (500|429)|Failed to fetch/.test(e)), [], how); await ctx.close();
  }
});

test('optional (shortLinks.fullLink): a quiet line under the buttons copies the long link and sends nothing', { skip }, async () => {
  const site = SITE_ON.replace("{ endpoint: '/m' }", "{ endpoint: '/m', fullLink: true }");
  for (const [lang, words] of [['en', 'Copy the full link instead (uploads nothing)'], ['zh', '改为复制完整链接（不上传）']]) {
    const { page, ctx, errors, requests } = await open(DESKTOP, `?still=1&lang=${lang}#make`, { site });
    assert.equal(await page.textContent('#fulllink button'), words);
    assert.equal(await page.textContent('#actshort'), lang === 'en' ? 'Get your link' : '获取链接');
    await page.click('#fulllink button'); await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await page.evaluate(() => window.__been.M.shareUrl(window.__been.mine())));
    assert.deepEqual([requests, errors, await stored(page)], [[], [], null]); await ctx.close();
  }
});

test('the private edit link on a fresh browser: #k leaves the address at once, the token is checked, then this browser can change and delete the link', { skip }, async () => {
  for (const opts of [DESKTOP, PHONE]) {
    const { page, ctx, errors, requests } = await open(opts, `m/${ID}?still=1&lang=en#k=${TOKEN}`, { storage: {} });
    await page.waitForFunction(() => location.hash === '#make'); await ready(page);
    assert.equal(requests.length, 1, 'one check');
    const [c] = requests;
    assert.deepEqual([c.method, c.path, c.auth, c.view, c.image], ['PUT', '/m/' + ID, 'Bearer ' + TOKEN, 'us', null], 'the check: the map as it is, no new picture');
    assert.equal(c.state, LINKED_STATE);
    assert.deepEqual(await stored(page), { id: ID, token: TOKEN, url: base + 'm/' + ID });
    assert.deepEqual(await page.evaluate(() => [...window.__been.mine().marks].sort()), [['CHN', 3], ['FRA', 3], ['JPN', 1], ['US-CA', 3]], 'the map is the draft');
    assert.equal(await page.textContent('#toast span'), 'This browser can now edit this link.');
    assert.equal(await page.textContent('#actshort'), 'Copy link');
    await markInList(page, 'MEX'); await until(() => requests.length > 1); // (2.5 s after the change, and the picture)
    assert.deepEqual([requests[1].method, requests[1].path, requests[1].auth], ['PUT', '/m/' + ID, 'Bearer ' + TOKEN], 'a change updates the same link');
    await page.click('#shortdel'); await page.click('#shortdel'); await until(() => requests.length > 2);
    assert.deepEqual([requests[2].method, requests[2].path, requests[2].auth], ['DELETE', '/m/' + ID, 'Bearer ' + TOKEN]);
    await page.waitForFunction(() => localStorage.getItem('been.link') === null);
    await page.goBack(); await ready(page);
    assert.equal(new URL(page.url()).hash, '', 'the history keeps the short link without its #k');
    assert.ok(!page.url().includes(TOKEN));
    assert.deepEqual(errors, []); await ctx.close();
  }
});

test('a wrong edit link: nothing is kept, the address is cleaned, the page says so and stays read-only; offline it offers to try again', { skip }, async () => {
  const { page, ctx, requests } = await open(DESKTOP, `m/${ID}?still=1&lang=zh#k=${'x'.repeat(43)}`, { storage: {}, answer: r => r.method === 'PUT' ? { status: 403, contentType: 'application/json', body: '{"error":"x"}' } : null });
  await page.waitForTimeout(500);
  assert.deepEqual([new URL(page.url()).hash, await page.evaluate(() => window.__been.MODE), requests.length, await stored(page)], ['', 'view', 1, null]);
  assert.equal(await page.textContent('#toast span'), '这条编辑链接对这张图无效。');
  assert.equal(await page.textContent('#cta .own'), '这是你做的？打开你的私人编辑链接，就能改这一张。');
  assert.equal(await page.textContent('#ctaremix'), '复制一份来改');
  await ctx.close();
  const o = await open(DESKTOP, `m/${ID}?still=1&lang=en`, { storage: {} });
  await o.page.route(/\/m\/[0-9A-Za-z]{8}$/, r => r.request().method() === 'PUT' ? r.abort('internetdisconnected') : r.fallback());
  await o.page.goto(base + `m/${ID}?still=1&lang=en#k=${TOKEN}`); await ready(o.page); await o.page.waitForTimeout(300);
  assert.equal(await o.page.textContent('#toast span'), "Couldn't check your edit link.");
  assert.equal(await o.page.textContent('#toast .go'), 'Retry');
  assert.deepEqual([new URL(o.page.url()).hash, await stored(o.page)], ['', null]);
  await o.ctx.close();
});

test('an edit link on a browser that has a map of its own: that map is put aside, the page says so, and one tap brings it back', { skip }, async () => {
  const MINE_LINK = { id: 'Zz9yY8xX', token: 'U'.repeat(43), url: base + 'm/Zz9yY8xX' };
  for (const own of [null, MINE_LINK]) { // (a map with no link of its own; one with its own short link)
    const lang = 'en', words = 'The map you had here was put aside. Bring back mine';
    const storage = { 'been.mine': DRAFT }; if (own) storage['been.link'] = JSON.stringify(own);
    const { page, ctx, errors, requests } = await open(DESKTOP, `m/${ID}?still=1&lang=${lang}#k=${TOKEN}`, { storage });
    await page.waitForFunction(() => location.hash === '#make'); await ready(page);
    assert.equal(requests.length, 1, 'one check');
    assert.deepEqual(await stored(page), { id: ID, token: TOKEN, url: base + 'm/' + ID }, 'this browser can edit the link');
    assert.equal(await page.textContent('#sub'), words);
    await page.click('#restore'); await page.waitForTimeout(200);
    assert.deepEqual([await page.evaluate(() => localStorage.getItem('been.mine')), await stored(page)], [DRAFT, own], 'its own map (and its own link) are back');
    assert.equal(await page.textContent('#actshort'), own ? 'Copy link' : 'Get your link');
    assert.equal(requests.length, 1);
    assert.deepEqual(errors, []); await ctx.close();
  }
  // a browser with no map of its own: nothing to bring back, nothing is said
  const { page, ctx } = await open(DESKTOP, `m/${ID}?still=1&lang=en#k=${TOKEN}`, { storage: {} });
  await page.waitForFunction(() => location.hash === '#make'); await ready(page);
  assert.equal(await page.$('#restore'), null); await ctx.close();
});

test('a delete that fails says the link was not deleted (not that it could not be made), and keeps the link', { skip }, async () => {
  const link = { id: ID, token: TOKEN, url: base + 'm/' + ID };
  for (const [lang, words] of [['en', "Couldn't delete the link. Try again later."], ['zh', '没能删除链接，过一会儿再试。']]) {
    const { page, ctx, errors } = await open(DESKTOP, `?still=1&lang=${lang}#make`, { storage: { 'been.mine': DRAFT, 'been.link': JSON.stringify(link) }, answer: r => r.method === 'DELETE' ? { status: 500 } : null });
    await page.click('#shortdel'); await page.click('#shortdel'); await page.waitForTimeout(300);
    assert.equal(await page.textContent('#toast span'), words);
    assert.deepEqual(await stored(page), link);
    assert.equal(await page.textContent('#actshort'), lang === 'zh' ? '复制链接' : 'Copy link');
    assert.deepEqual(errors.filter(e => !/status of 500/.test(e)), []); await ctx.close();
  }
});

test('a phone: what the search in the list finds shows above the bar at the bottom (and under the map), not behind it', { skip }, async () => {
  const link = JSON.stringify({ id: ID, token: TOKEN, url: base + 'm/' + ID });
  const { page, ctx, errors } = await open(PHONE, '?still=1&lang=en#make', { storage: { 'been.mine': DRAFT, 'been.link': link } });
  await page.tap('#findq'); await page.keyboard.type('Japan'); await page.waitForTimeout(400);
  const g = await page.evaluate(() => { const r = q => document.querySelector(q).getBoundingClientRect(); return { row: r('#list .mrow'), acts: r('#acts'), stage: r('#stage') }; });
  assert.ok(g.acts.height > 120, `the bar is tall with a link (${g.acts.height})`);
  assert.ok(g.row.bottom <= g.acts.top && g.row.top >= g.stage.bottom, JSON.stringify(g));
  assert.deepEqual(errors, []); await ctx.close();
});

test('"Copy & edit" on a browser that has a short link of its own: the link is put aside with its map (never overwritten), and comes back with it', { skip }, async () => {
  const OTHER = { id: 'Zz9yY8xX', token: 'U'.repeat(43), url: base + 'm/Zz9yY8xX' };
  const { page, ctx, errors, requests } = await open(DESKTOP, `m/${ID}?still=1&lang=en`, { storage: { 'been.mine': DRAFT, 'been.link': JSON.stringify(OTHER) } });
  assert.equal(await page.textContent('#ctaremix'), 'Copy & edit');
  await page.click('#ctaremix'); await ready(page);
  assert.equal(await stored(page), null, 'the remixed map has no short link yet');
  assert.equal(await page.textContent('#sub'), 'This is now your map to edit. Bring back mine');
  assert.equal(await page.textContent('#actshort'), 'Get your link');
  await page.click('#restore'); await page.waitForTimeout(200);
  assert.deepEqual([await stored(page), await page.evaluate(() => localStorage.getItem('been.mine'))], [OTHER, DRAFT]);
  assert.equal(await page.textContent('#actshort'), 'Copy link');
  assert.deepEqual([requests, errors], [[], []]); await ctx.close();
});

test("in an app's browser (WeChat here) the lines under the link say only this app can edit it; the full-link line goes once a link is made", { skip }, async () => {
  const link = JSON.stringify({ id: ID, token: TOKEN, url: base + 'm/' + ID });
  const site = SITE_ON.replace("{ endpoint: '/m' }", "{ endpoint: '/m', fullLink: true }");
  const { page, ctx, errors, requests } = await open({ ...PHONE, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.47' }, '?still=1&lang=zh#make', { site, storage: { 'been.mine': DRAFT, 'been.link': link } });
  assert.deepEqual(await page.$$eval('#editln > span', s => s.map(x => x.textContent)), ['你是在 App 里打开的：只有这个 App 能修改这条链接。', '✓ 这个浏览器可以修改这条链接。', '存好你的私人编辑链接，换手机也能改、能删：复制编辑链接 · 发给自己']);
  assert.ok(await page.evaluate(() => document.querySelector('#fulllink').hidden));
  assert.deepEqual([requests, errors], [[], []]); await ctx.close();
});

test("a short link's page: the map from the server, on the map it was made on, read-only; Copy link copies the short address", { skip }, async () => {
  for (const opts of [DESKTOP, PHONE]) {
    const { page, ctx, errors, requests } = await open(opts, `m/${ID}?still=1&lang=en`).catch(e => { throw new Error((opts.isMobile ? 'phone: ' : 'desktop: ') + e.message); });
    assert.deepEqual(await page.evaluate(() => [window.__been.MODE, window.__been.S.view, location.pathname, location.hash]), ['view', 'us', '/m/' + ID, '']);
    assert.deepEqual(await page.evaluate(() => [...window.__been.mine().marks].sort()), [['CHN', 3], ['FRA', 3], ['JPN', 1], ['US-CA', 3]]);
    assert.equal(await page.textContent('#ctaremix'), 'Copy & edit');
    assert.equal(await page.textContent('#cta .own'), 'Made this? Open your private edit link to change this one.', 'for its maker, on a line of its own');
    assert.ok(await page.$eval('#cta .own', p => p.getBoundingClientRect().top >= document.querySelector('#ctaremix').getBoundingClientRect().bottom + 8), 'apart from the buttons');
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
