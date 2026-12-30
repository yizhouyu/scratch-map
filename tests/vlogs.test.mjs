// The video links on a card:  node --test tests/vlogs.test.mjs  (the card checks need playwright-core and Chrome)
// One video (`vlog`, the old way) is "Watch the vlog ↗" as before; several (`vlogs`) are listed by their short titles; more than
// four show the first three and "N more". The data part needs no browser: every list in visited.js is well formed.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRIPS } from '../visited.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const han = /[㐀-鿿]/;

// ---- the data: no browser
const places = r => Array.isArray(r.where) ? [r] : Object.values(r.where);
const lists = TRIPS.flatMap(places).filter(o => o.vlogs);
test('every vlogs list in visited.js has two or more videos, each a YouTube video with a short title in both languages', () => {
  assert.ok(lists.length, 'there are lists');
  for (const o of lists) {
    assert.ok(Array.isArray(o.vlogs) && o.vlogs.length >= 2, (o.en || '') + ': a list of one is just vlog');
    assert.ok(o.vlog, (o.en || '') + ': the row keeps its one vlog link too (the homepage sync keeps that one up to date)');
    for (const v of o.vlogs) {
      assert.match(v.url, /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/, JSON.stringify(v));
      assert.ok(v.zh && han.test(v.zh) && v.zh.length <= 14, 'zh title: ' + v.zh);
      assert.ok(v.en && !han.test(v.en) && v.en.length <= 40, 'en title: ' + v.en);
    }
    for (const k of ['url', 'zh', 'en']) assert.equal(new Set(o.vlogs.map(v => v[k])).size, o.vlogs.length, 'two videos of one place share a ' + k);
  }
});
test('Belize lists its three episodes, the pyramid and the Great Blue Hole among them', () => {
  const b = TRIPS.find(r => Array.isArray(r.where) && r.where.includes('BLZ'));
  assert.deepEqual(b.vlogs.map(v => v.en), ['Xunantunich', 'San Ignacio', 'Great Blue Hole']);
  assert.deepEqual(b.vlogs.map(v => v.zh), ['苏南图尼奇金字塔', '圣伊格纳西奥', '大蓝洞']);
});

// ---- the cards, in a browser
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
const dl = `/tmp/demo-tests/trip-vlogs/dl-${process.pid}`;
if (chromium) { try { browser = await chromium.launch({ channel: 'chrome', downloadsPath: dl }); } catch (e) { try { browser = await chromium.launch({ downloadsPath: dl }); } catch (e2) { } } }
const skip = browser ? false : 'playwright-core or Chrome is not available';
test.after(async () => { if (browser) await browser.close(); server.close(); });

// A data file of a template user: the old single links, a list, a long list, a list of one, a place of a trip with its own list
const DATA = `const yt = id => 'https://www.youtube.com/watch?v=' + id;
export const HOME = 'USA';
export const TRIPS = [
  { when: '2024-05', where: ['JPN'], zh: '东京', en: 'Tokyo', vlog: yt('AAAAAAAAAAA') },
  { when: '2023-08', where: ['ISL'], zh: '环岛', en: 'Around the island', vlogs: [
    { zh: '黄金圈', en: 'The Golden Circle', url: yt('BBBBBBBBBBB') }, { zh: '冰河湖', en: 'Jokulsarlon', url: yt('CCCCCCCCCCC') }, { url: yt('DDDDDDDDDDD') }] },
  { when: '2022-01', where: ['NOR'], zh: '峡湾', en: 'Fjords', vlog: yt('EEEEEEEEEEE'), vlogs: ['1', '2', '3', '4', '5', '6'].map(n => ({ zh: '第' + n + '天', en: 'Day ' + n, url: yt(n.repeat(11)) })) },
  { when: '2021-06', where: ['PRT'], zh: '里斯本', en: 'Lisbon', vlog: yt('FFFFFFFFFFF'), vlogs: [{ zh: '只有一集', en: 'Only one', url: yt('GGGGGGGGGGG') }] },
  { when: '2020-09', where: { 'US-WA': { zh: '西雅图', en: 'Seattle', vlog: yt('HHHHHHHHHHH') },
    'US-OR': { zh: '波特兰', en: 'Portland', vlogs: [{ zh: '城里', en: 'The city', url: yt('IIIIIIIIIII') }, { zh: '瀑布', en: 'The falls', url: yt('JJJJJJJJJJJ') }] } } },
  { when: '2019-03', where: ['FRA'], zh: '巴黎', en: 'Paris' },
];`;

async function card(q, { data = true, width = 1280 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 820 } }), page = await ctx.newPage();
  if (data) await ctx.route('**/visited.js*', r => r.fulfill({ contentType: 'text/javascript', body: DATA }));
  await page.goto(base + '?still=1&theme=light&' + q);
  await page.waitForFunction(() => window.__been && document.querySelector('#load').hidden); await page.waitForTimeout(300);
  return { ctx, page };
}
const links = page => page.$$eval('#card .trips a.vl', a => a.map(x => [x.textContent, x.href]));
const line = page => page.$$eval('#card .trips .seg', s => s.map(x => x.innerText.replace(/\s+/g, ' ').trim()));

test('one link, the old way: "Watch the vlog ↗", exactly as before', { skip }, async () => {
  const { ctx, page } = await card('lang=en&sel=JPN');
  assert.deepEqual(await links(page), [['Watch the vlog ↗', 'https://www.youtube.com/watch?v=AAAAAAAAAAA']]);
  assert.equal(await page.$$eval('#card .vls', e => e.length), 0, 'no list for one video');
  await ctx.close();
  const z = await card('lang=zh&sel=JPN');
  assert.deepEqual(await links(z.page), [['看 vlog ↗', 'https://www.youtube.com/watch?v=AAAAAAAAAAA']]);
  await z.ctx.close();
});

test('several videos: one link each, by its own title, in either language; a missing title is "Part n"', { skip }, async () => {
  const { ctx, page } = await card('lang=en&sel=ISL');
  assert.deepEqual((await links(page)).map(l => l[0]), ['The Golden Circle ↗', 'Jokulsarlon ↗', 'Part 3 ↗']);
  assert.deepEqual((await links(page)).map(l => l[1].slice(-11)), ['BBBBBBBBBBB', 'CCCCCCCCCCC', 'DDDDDDDDDDD']);
  assert.deepEqual(await line(page), ['Around the island Watch the vlogs: The Golden Circle ↗ · Jokulsarlon ↗ · Part 3 ↗']);
  assert.ok(await page.$$eval('#card a.vl', a => a.every(x => x.target === '_blank' && x.rel === 'noopener')));
  await ctx.close();
  const z = await card('lang=zh&sel=ISL');
  assert.deepEqual(await line(z.page), ['环岛 看 vlog：黄金圈 ↗ · 冰河湖 ↗ · 第 3 集 ↗']);
  await z.ctx.close();
});

test('a list wins over the one link; a list of one reads like a single link', { skip }, async () => {
  const { ctx, page } = await card('lang=en&sel=PRT');
  assert.deepEqual(await links(page), [['Watch the vlog ↗', 'https://www.youtube.com/watch?v=GGGGGGGGGGG']]);
  await ctx.close();
});

test('more than four: the first three and "3 more", which shows the rest in place', { skip }, async () => {
  const { ctx, page } = await card('lang=en&sel=NOR');
  assert.deepEqual((await links(page)).map(l => l[0]), ['Day 1 ↗', 'Day 2 ↗', 'Day 3 ↗']);
  assert.equal(await page.textContent('#card .vmore'), '3 more');
  await page.click('#card .vmore');
  assert.deepEqual((await links(page)).map(l => l[0]), ['Day 1 ↗', 'Day 2 ↗', 'Day 3 ↗', 'Day 4 ↗', 'Day 5 ↗', 'Day 6 ↗']);
  assert.equal(await page.$$eval('#card .vmore', e => e.length), 0);
  assert.equal((await line(page))[0], 'Fjords Watch the vlogs: Day 1 ↗ · Day 2 ↗ · Day 3 ↗ · Day 4 ↗ · Day 5 ↗ · Day 6 ↗', 'one dot between two links');
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Day 4 ↗', 'the focus goes to the first new link');
  await ctx.close();
  const z = await card('lang=zh&sel=NOR');
  assert.equal(await z.page.textContent('#card .vmore'), '还有 3 集');
  await z.ctx.close();
});

test('a trip with words for each place: each state shows only its own videos, on the US map and on the card of the country', { skip }, async () => {
  let { ctx, page } = await card('lang=en&v=us&sel=US-OR');
  assert.deepEqual((await links(page)).map(l => l[0]), ['The city ↗', 'The falls ↗']);
  await ctx.close();
  ({ ctx, page } = await card('lang=en&v=us&sel=US-WA'));
  assert.deepEqual((await links(page)).map(l => l[0]), ['Watch the vlog ↗']);
  await ctx.close();
  ({ ctx, page } = await card('lang=en&sel=USA'));
  assert.deepEqual(await line(page), ['Washington: Seattle Watch the vlog ↗', 'Oregon: Portland Watch the vlogs: The city ↗ · The falls ↗']);
  await ctx.close();
});

test('a trip with no video has no link', { skip }, async () => {
  const { ctx, page } = await card('lang=en&sel=FRA');
  assert.deepEqual(await links(page), []);
  await ctx.close();
});

test('the real map: Belize lists its three episodes in English and in Chinese, and a phone card does not run off the screen', { skip }, async () => {
  for (const [lang, want] of [['en', ['Xunantunich ↗', 'San Ignacio ↗', 'Great Blue Hole ↗']], ['zh', ['苏南图尼奇金字塔 ↗', '圣伊格纳西奥 ↗', '大蓝洞 ↗']]]) for (const width of [1280, 390]) {
    const { ctx, page } = await card('lang=' + lang + '&sel=BLZ', { data: false, width });
    assert.deepEqual((await links(page)).map(l => l[0]), want, lang + ' ' + width);
    const over = await page.$$eval('#card a.vl, #card .vls', (e, w) => e.filter(x => x.getBoundingClientRect().right > w + 0.5).length, width);
    assert.equal(over, 0, 'a link runs past the right edge at ' + width);
    await ctx.close();
  }
});
