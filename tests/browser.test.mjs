// Checks in a real browser:  npm i --no-save playwright-core   (once; it uses the Chrome that is installed)  then  node --test tests/*.test.mjs
// Skipped when playwright-core or Chrome is not there.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { noPrivateWords, privateHits } from './private-words.mjs';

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
// TRIP_URL=https://yizhouyu.dev/trip/ runs the same checks against the live page
const base = process.env.TRIP_URL || 'http://127.0.0.1:' + server.address().port + '/index.html';
let browser = null;
if (chromium) { try { browser = await chromium.launch({ channel: 'chrome', downloadsPath: `/tmp/scratch-map-test-dl-${process.pid}` }); } catch (e) { try { browser = await chromium.launch({ downloadsPath: `/tmp/scratch-map-test-dl-${process.pid}` }); } catch (e2) { } } }
const skip = browser ? false : 'playwright-core or Chrome is not available';
test.after(async () => { if (browser) await browser.close(); server.close(); });

const DESKTOP = { viewport: { width: 1280, height: 800 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const SHORT = { viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }; // a small phone upright, or an in-app browser with its bars
async function open(opts, q) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage(), errors = [];
  await ctx.route(/googletagmanager\.com|cloudflareinsights\.com|gc\.zgo\.at|goatcounter\.com/, r => r.abort()); // never count a test visit
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)|ERR_/.test(m.text())) errors.push(m.text()); });
  await page.goto(base + '?still=1&theme=light&' + q);
  await page.waitForFunction(() => window.__been && document.querySelector('#load').hidden);
  await page.waitForTimeout(300);
  return { page, ctx, errors };
}
// where everything is: nothing may move when a place is picked or dropped (the card is the only thing that comes and goes)
const layout = page => page.evaluate(() => {
  const q = n => Math.round(n * 10) / 10;
  const r = s => [...document.querySelectorAll(s)].slice(0, 14).map(e => { const b = e.getBoundingClientRect(); return [s, q(b.x), q(b.y), q(b.width), q(b.height)].join(' '); });
  return { boxes: ['#top', '#head', '#stage', '#side', '#pick', '#legend', '#zoom', '#list li', '#list li button'].flatMap(r), scroll: [scrollX, scrollY, document.documentElement.scrollHeight, document.documentElement.scrollWidth] };
});
const spot = (page, id) => page.evaluate(id => { // a point inside the shape of a place, in page pixels
  const { scenes, S, map } = window.__been, f = scenes[S.view].byPid.get(id), st = map.state(), b = document.querySelector('#map').getBoundingClientRect();
  return { x: b.x + f.c[0] * st.k + st.tx, y: b.y + f.c[1] * st.k + st.ty };
}, id);
const pick = async (page, touch, id) => { const p = await spot(page, id); if (touch) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y); await page.waitForTimeout(700); };

for (const [name, opts] of [['desktop', DESKTOP], ['phone', PHONE], ['short phone', SHORT]]) {
  const touch = !!opts.hasTouch;
  test(`${name}: picking and dropping a country moves nothing on the page`, { skip }, async () => {
    for (const lang of ['en', 'zh']) {
      const { page, ctx, errors } = await open(opts, 'lang=' + lang);
      for (const id of ['BRA', 'CAN', 'ZAF']) {
        const before = await layout(page);
        await pick(page, touch, id);
        assert.equal(await page.evaluate(() => window.__been.S.sel), id, 'picked ' + id);
        await page.waitForTimeout(900); // the map flies to it
        assert.deepEqual(await layout(page), before, `${lang} ${id}: the page moved when it was picked`);
        await page.evaluate(() => window.__been.select(null)); await page.waitForTimeout(900);
        assert.deepEqual(await layout(page), before, `${lang} ${id}: the page moved when it was dropped`);
      }
      assert.deepEqual(errors, []); await ctx.close();
    }
  });
}

test('the capital of the country that was picked is named, with several when there are several (the card says what each does, the bar over the list is brief)', { skip }, async () => {
  const want = {
    en: { BRA: ['Capital', 'Brasília'], ZAF: ['Capitals', 'Pretoria · Cape Town · Bloemfontein'], BOL: ['Sucre · La Paz'], NLD: ['Capitals', 'Amsterdam', 'The Hague (seat of government)'], SGP: ['Capital', 'Singapore (city-state)'], PSE: ['Seat of government', 'Ramallah'], ISR: ['Capital', 'Jerusalem (disputed)'], GRL: ['Capital', 'Nuuk'], CAN: ['Capital', 'Ottawa'], MEX: ['Mexico City'] },
    zh: { BRA: ['首都', '巴西利亚'], ZAF: ['首都', '比勒陀利亚 · 开普敦 · 布隆方丹'], NLD: ['首都', '阿姆斯特丹', '海牙（政府所在地）'], SGP: ['新加坡（城邦）'], PSE: ['政府所在地', '拉姆安拉'], ISR: ['首都', '耶路撒冷（有争议）'], GRL: ['首府', '努克'], VAT: ['梵蒂冈城（城邦）'] },
  };
  for (const lang of ['en', 'zh']) for (const [id, parts] of Object.entries(want[lang])) {
    const { page, ctx } = await open(DESKTOP, `lang=${lang}&sel=${id}`);
    const text = await page.evaluate(() => (document.querySelector('#card:not([hidden])') || document.querySelector('#pick')).innerText);
    for (const p of parts) assert.ok(text.includes(p), `${lang} ${id}: "${p}" not in "${text}"`);
    await ctx.close();
  }
});

test('every country and territory can be opened and gets a star and a name for each capital', { skip }, async () => {
  const { page, ctx, errors } = await open(DESKTOP, 'lang=en');
  const r = await page.evaluate(async () => {
    const { scenes, select, map } = window.__been, bad = [];
    let n = 0;
    for (const f of scenes.world.feats) {
      if (!f.cap) continue; n++;
      select(f.pid || null, true, f); await new Promise(r => setTimeout(r, 30));
      const st = map.state(), want = f.cap.self ? 0 : f.cap.list.length;
      if (st.capSpot.length !== want) bad.push(f.name + ': ' + st.capSpot.length + ' of ' + want);
    }
    return { n, bad };
  });
  assert.ok(r.n > 200, 'countries with a capital: ' + r.n);
  assert.deepEqual(r.bad, []); assert.deepEqual(errors, []); await ctx.close();
});

const shown = []; // the words of every page the next test opens, for the check after it
test('the words on the page: English has no Chinese, Chinese has no English sentences, nothing says scratch or 刮, nothing is a placeholder', { skip }, async () => {
  for (const q of ['', 'v=us', 'v=cn', 'sel=ZAF', 'v=us&sel=US-IL', 'sel=SGP']) for (const lang of ['en', 'zh']) {
    const { page, ctx } = await open(DESKTOP, `lang=${lang}&${q}`);
    await page.click('#aboutb'); await page.waitForTimeout(200);
    const all = await page.evaluate(() => {
      const attrs = [...document.querySelectorAll('[aria-label],[title],[alt]')].map(e => [e.getAttribute('aria-label'), e.title, e.getAttribute('alt')].filter(Boolean).join(' '));
      const chrome = ['#top', '#head', '#legend', '#pick', '#card', '#aboutbody'].map(s => document.querySelector(s)).filter(Boolean).map(e => e.innerText).join('\n');
      return { chrome, attrs: attrs.join('\n'), whole: document.body.innerText + '\n' + document.getElementById('aboutbody').innerText + '\n' + document.title };
    });
    const where = `${lang} [${q}]`, strip = s => s.replace(/https?:\/\/\S+/g, '');
    assert.ok(!/scratch|刮/i.test(all.whole + all.attrs), where + ': scratch / 刮');
    shown.push(all.whole);
    const meta = await page.evaluate(() => [document.title, ...['meta[name=description]', 'meta[property="og:title"]', 'meta[property="og:description"]'].map(s => document.querySelector(s).content)].join('\n'));
    if (lang === 'en') assert.ok(!/[\u3400-\u9fff]/.test(meta), where + ': Chinese in the title or description of the English page: ' + meta);
    else assert.ok(!/[A-Za-z]{3,}/.test(meta), where + ': English in the title or description of the Chinese page: ' + meta);
    if (lang === 'en') assert.ok(!/[㐀-鿿]/.test((all.chrome + all.attrs).replace('中文', '')), where + ': Chinese in the English page');
    else {
      const ok = ['EN', 'localhost', 'yizhouyu.dev', '127.0.0.1', 'vlog', 'Natural', 'Earth', 'world-atlas', 'flag-icons', 'CLDR', 'Unicode', 'GitHub'];
      assert.deepEqual((strip(all.chrome + '\n' + all.attrs).match(/[A-Za-z][A-Za-z'.-]+/g) || []).filter(x => !ok.includes(x)), [], where + ': English in the Chinese page');
    }
    assert.ok(!/暂无|未知|待定|N\/A|TBD|unknown|not known|\bnull\b|undefined|NaN/i.test(all.chrome), where + ': a placeholder');
    await ctx.close();
  }
});

test('the pages of the test above show none of the private words', { skip: skip || noPrivateWords }, () => {
  assert.ok(shown.length, 'the test above ran');
  assert.equal(shown.filter(t => privateHits(t)).length, 0, 'a page shows a private word');
});

test('Illinois is one of the places both of us have been, in the one both-colour, with no date and no place made up', { skip }, async () => {
  const { page, ctx } = await open(DESKTOP, 'lang=en&v=us');
  await page.waitForTimeout(1500); // the whole map of the United States, settled
  const r = await page.evaluate(() => {
    const { cur, scenes, map } = window.__been, both = getComputedStyle(document.documentElement).getPropertyValue('--w-both').trim();
    const cv = document.querySelector('#map'), c2 = cv.getContext('2d', { willReadFrequently: true }), st = map.state(), dpr = cv.width / cv.clientWidth;
    // the colour that fills most of a state: sampled on a grid of points inside its shape
    const fill = id => {
      const f = scenes.us.byPid.get(id), tally = {};
      c2.save(); c2.setTransform(1, 0, 0, 1, 0, 0); // a point is tested in the shape's own units, as map.js does
      for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) {
        const mx = f.box[0] + (f.box[2] - f.box[0]) * (i + .5) / 40, my = f.box[1] + (f.box[3] - f.box[1]) * (j + .5) / 40;
        if (!c2.isPointInPath(f.path, mx, my)) continue;
        const d = c2.getImageData(Math.round((mx * st.k + st.tx) * dpr), Math.round((my * st.k + st.ty) * dpr), 1, 1).data, k = [d[0], d[1], d[2]].join(',');
        tally[k] = (tally[k] || 0) + 1;
      }
      c2.restore();
      return Object.entries(tally).sort((a, b) => b[1] - a[1])[0];
    };
    const sw = document.createElement('i'); sw.style.color = both; document.body.append(sw);
    const rgb = getComputedStyle(sw).color.match(/\d+/g).slice(0, 3).join(','); sw.remove();
    const other = { pid: 'US-NY' }; // New York: both of us, on a trip together
    return { other: other && other.pid, kind: cur('US-IL').kind, rgb, il: fill('US-IL'), ny: other && fill(other.pid), il2: window.__been.select('US-IL') || [document.querySelector('#card').innerText, getComputedStyle(document.querySelector('#card .sw')).backgroundImage] };
  });
  assert.equal(r.kind, 'each');
  assert.equal(r.il[0], r.rgb, 'Illinois is the both-colour'); assert.ok(r.other, 'no other both-state on the screen'); assert.equal(r.ny[0], r.rgb, r.other + ' is too');
  assert.ok(r.il[1] > 100, 'one solid fill, not a pattern');
  const [card, swatch] = r.il2;
  assert.equal(swatch, 'none');
  assert.ok(/Both been, on separate trips/.test(card) && /Chicago/.test(card), card);
  assert.ok(!/\b(19|20)\d\d\b/.test(card), 'no date: ' + card);
  await ctx.close();
});

test('the hint over the list is never cut with an ellipsis, on a computer or a phone, in either language', { skip }, async () => {
  for (const opts of [DESKTOP, { viewport: { width: 1440, height: 900 } }, PHONE, SHORT, { viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true }]) for (const lang of ['en', 'zh']) {
    const { page, ctx } = await open(opts, 'lang=' + lang);
    const r = await page.evaluate(() => { const e = document.querySelector('#pick .hint'); return [e.scrollWidth, e.clientWidth, e.textContent]; });
    assert.ok(r[0] <= r[1] + 1, `${opts.viewport.width}x${opts.viewport.height} ${lang}: "${r[2]}" is cut (${r[0]} > ${r[1]})`);
    await ctx.close();
  }
});

test('the last person switched on stays on (it never flips both back on, or undoes the year and the kind)', { skip }, async () => {
  const { page, ctx, errors } = await open(DESKTOP, 'lang=en&v=us');
  await page.click('#p-wife'); await page.waitForTimeout(200);
  const year = await page.evaluate(() => { const o = [...document.querySelectorAll('#year option')].map(o => o.value).filter(Boolean); return o[0] || ''; });
  if (year) { await page.selectOption('#year', year); await page.waitForTimeout(200); }
  assert.equal(await page.getAttribute('#p-me', 'aria-disabled'), 'true');
  await page.click('#p-me', { force: true }); await page.waitForTimeout(200); // (aria-disabled: Playwright would wait for it)
  assert.deepEqual(await page.evaluate(() => { const { S } = window.__been; return [S.me, S.wife, S.year]; }), [true, false, year]);
  await page.click('#p-wife'); await page.waitForTimeout(200);
  assert.equal(await page.getAttribute('#p-me', 'aria-disabled'), null, 'two on: either can be switched off');
  assert.deepEqual(errors, []); await ctx.close();
});

test('closing a place\'s card (its × or Esc) flies the map back to where it was, unless the map was moved since', { skip }, async () => {
  const { page, ctx, errors } = await open(DESKTOP, 'lang=en&v=cn');
  const k = () => page.evaluate(() => window.__been.map.state().k);
  const k0 = await k();
  await page.evaluate(() => window.__been.select('CN-SH', true)); await page.waitForTimeout(700);
  assert.ok(await k() > k0 * 2, 'picking it from the list flies in');
  await page.click('#card .x'); await page.waitForTimeout(700);
  assert.ok(Math.abs(await k() - k0) < 1e-6, '× flies back');
  await page.evaluate(() => window.__been.select('CN-SH', true)); await page.waitForTimeout(700);
  await page.keyboard.press('Escape'); await page.waitForTimeout(700);
  assert.ok(Math.abs(await k() - k0) < 1e-6, 'Esc flies back');
  await page.evaluate(() => window.__been.select('CN-SH', true)); await page.waitForTimeout(700);
  await page.click('#zi'); await page.waitForTimeout(300); const moved = await k();
  await page.click('#card .x'); await page.waitForTimeout(700);
  assert.ok(Math.abs(await k() - moved) < 1e-6, 'moved by the visitor: the map stays where they put it');
  assert.equal(await page.evaluate(() => window.__been.S.sel), null);
  assert.deepEqual(errors, []); await ctx.close();
});

test('a place both of us have been to, whose only dated trip one of us made, says that both have been', { skip }, async () => {
  const { page, ctx } = await open(DESKTOP, 'lang=en&v=cn');
  const lines = await page.evaluate(() => [...document.querySelectorAll('#list li')].map(li => [li.dataset.id, li.querySelector('.sw').className, li.querySelector('.rd').textContent]));
  for (const [id, sw, rd] of lines) if (/w-both/.test(sw) && /\(I went\)|\(My wife went\)/.test(rd)) assert.match(rd, /both of us have been/, id + ': ' + rd);
  await ctx.close();
});

test('switching a person off: that person\'s item in the key goes to 0 and fades', { skip }, async () => {
  const { page, ctx } = await open(DESKTOP, 'lang=en');
  const read = () => page.evaluate(() => [...document.querySelectorAll('#legend button.lg')].map(b => [b.className.includes('off'), b.querySelector('b').textContent]));
  const before = await read(); assert.ok(Number(before[2][1]) > 0 && !before[2][0]);
  await page.click('#p-wife'); await page.waitForTimeout(300);
  const after = await read();
  assert.equal(after[2][1], '0'); assert.ok(after[2][0], 'the wife item fades'); assert.equal(after[0][1], before[0][1], 'both of us is unchanged'); assert.ok(!after[1][0]);
  await ctx.close();
});

test('phone: the head of the card stays at the top while the card scrolls, so it can be closed from anywhere', { skip }, async () => {
  const { page, ctx } = await open(PHONE, 'lang=en&sel=USA');
  await page.evaluate(() => { const b = document.querySelector('#card .go.all'); if (b) b.click(); }); await page.waitForTimeout(300);
  const r = await page.evaluate(async () => {
    const c = document.querySelector('#card'); c.scrollTop = 400; await new Promise(r => setTimeout(r, 100));
    const h = document.querySelector('#card .ch').getBoundingClientRect(), cr = c.getBoundingClientRect(), x = document.querySelector('#card .x').getBoundingClientRect();
    return { scrolled: c.scrollTop, headTop: h.top - cr.top, closeTop: x.top - cr.top, more: c.scrollHeight > c.clientHeight };
  });
  assert.ok(r.more && r.scrolled > 100, 'the card scrolls: ' + JSON.stringify(r));
  assert.ok(Math.abs(r.headTop) <= 1 && r.closeTop >= 0 && r.closeTop < 30, 'the head, with the close button, is at the top of the card: ' + JSON.stringify(r));
  await ctx.close();
});

test('short phone: the map is a third of the screen, the head is small, the list shows; the year list is 16px', { skip }, async () => {
  for (const lang of ['en', 'zh']) for (const v of ['world', 'us', 'cn']) {
    const { page, ctx } = await open(SHORT, `lang=${lang}&v=${v}`);
    const r = await page.evaluate(() => {
      const g = s => document.querySelector(s).getBoundingClientRect(), lh = s => parseFloat(getComputedStyle(document.querySelector(s)).lineHeight);
      return { map: g('#stage').height - g('#legend').height, vh: innerHeight, title: g('#h').height / lh('#h'), sub: g('#sub').height / lh('#sub'), listTop: g('#pick').top, yearFont: parseFloat(getComputedStyle(document.querySelector('#year')).fontSize) };
    });
    const w = `${lang} ${v} ${JSON.stringify(r)}`;
    assert.ok(r.map >= r.vh / 3 - 1, 'map under a third: ' + w); assert.ok(r.title <= 2.05, 'title over two lines: ' + w); assert.ok(r.sub <= 2.05, 'sentence over two lines: ' + w);
    assert.ok(r.listTop < r.vh - 60, 'the list is not on the first screen: ' + w); assert.ok(r.yearFont >= 16, 'year font: ' + w);
    await ctx.close();
  }
});

test('phone: Washington DC can be tapped on the whole map of the United States; Maryland still opens Maryland', { skip }, async () => {
  const { page, ctx } = await open(PHONE, 'lang=en&v=us');
  const p = await spot(page, 'US-DC');
  for (const [dx, dy, want] of [[0, 0, 'US-DC'], [2, 3, 'US-DC'], [-3, -3, 'US-DC'], [-14, -4, 'US-MD']]) {
    await page.evaluate(() => window.__been.select(null)); await page.touchscreen.tap(p.x + dx, p.y + dy); await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => window.__been.S.sel), want, `tap ${dx},${dy}`);
  }
  await ctx.close();
});

test('world map: a tap inside a country opens that country, not a little dot on top of it (Italy, not the Vatican)', { skip }, async () => {
  let tried = 0;
  for (const opts of [DESKTOP, PHONE]) {
    const { page, ctx } = await open(opts, 'lang=en');
    const r = await page.evaluate(() => {
      const { scenes, map } = window.__been, st = map.state(), b = document.querySelector('#map').getBoundingClientRect(), c = document.querySelector('#map').getContext('2d'), v = scenes.world.byPid.get('VAT');
      const inItaly = (x, y) => { const f = scenes.world.byPid.get('ITA'); c.save(); c.setTransform(1, 0, 0, 1, 0, 0); const o = c.isPointInPath(f.path, (x - b.x - st.tx) / st.k, (y - b.y - st.ty) / st.k); c.restore(); return o; };
      const cx = b.x + v.c[0] * st.k + st.tx, cy = b.y + v.c[1] * st.k + st.ty;
      for (const [dx, dy] of [[4, -2], [-4, -2], [4, 2], [-4, 2], [6, -3], [-6, -3], [5, 4], [-5, 4], [0, -6], [0, 6], [7, 0], [-7, 0]]) if (inItaly(cx + dx, cy + dy)) return [cx + dx, cy + dy];
      return null;
    });
    if (r) { // a point on Italy a few pixels from the Vatican's dot
      tried++;
      if (opts.hasTouch) await page.touchscreen.tap(r[0], r[1]); else await page.mouse.click(r[0], r[1]);
      await page.waitForTimeout(500);
      assert.equal(await page.evaluate(() => window.__been.S.sel), 'ITA');
    }
    await ctx.close();
  }
  assert.ok(tried > 0, 'no point on Italy near the Vatican to try');
});

test('a state\'s capital always has its name (New York, Hebei)', { skip }, async () => {
  for (const [q, id] of [['v=us', 'US-NY'], ['v=cn', 'CN-HE']]) {
    const { page, ctx } = await open(DESKTOP, `lang=en&${q}&sel=${id}`);
    await page.waitForTimeout(1500);
    assert.equal(await page.evaluate(() => window.__been.map.state().capSpot.filter(Boolean).length), 1, id + ': the capital has a name');
    await ctx.close();
  }
});

test('a sentence never says that 0 of something', { skip }, async () => {
  const { page, ctx } = await open(DESKTOP, 'lang=zh');
  const bad = await page.evaluate(async () => {
    const { S } = window.__been, out = [], sel = document.querySelector('#year'), wait = ms => new Promise(r => setTimeout(r, ms));
    for (const lang of ['zh', 'en']) {
      if (document.querySelector('#lang').textContent === (lang === 'zh' ? 'EN' : '中文')) { /* already in this language */ } else document.querySelector('#lang').click();
      for (const v of ['world', 'us', 'cn']) {
        document.querySelector('#t-' + v).click(); await wait(60);
        for (const y of [...document.querySelectorAll('#year option')].map(o => o.value)) for (const who of ['both', 'me', 'wife']) {
          if (who === 'me') { if (!S.me) document.querySelector('#p-me').click(); if (S.wife) document.querySelector('#p-wife').click(); }
          else if (who === 'wife') { if (!S.wife) document.querySelector('#p-wife').click(); if (S.me) document.querySelector('#p-me').click(); }
          else { if (!S.me) document.querySelector('#p-me').click(); if (!S.wife) document.querySelector('#p-wife').click(); }
          sel.value = y; sel.dispatchEvent(new Event('change')); await wait(20);
          const t = document.querySelector('#sub').textContent;
          if (/其中 0 个|only me 0|只有我 0|只有太太 0|only my wife 0|been to 0 of|both of us 0|两人都去过 0 个/.test(t)) out.push([lang, v, y, who, t].join(' | '));
        }
      }
    }
    return out;
  });
  assert.deepEqual(bad, []); await ctx.close();
});

// The US map names the Pacific, the Atlantic and the Gulf of America: on the sea only (never over a state, a neighbour or an inset),
// whole (inside the canvas, never under the key or the buttons), and a name that has no room is left out, not cut.
test('the US map names its seas: on open water, whole, never under the key; on a phone only the ones with room', { skip }, async () => {
  const want = { en: ['PACIFIC OCEAN', 'ATLANTIC OCEAN', 'GULF OF AMERICA'], zh: ['太平洋', '大西洋', '美国湾'] };
  for (const [name, opts, all] of [['desktop', DESKTOP, true], ['wide', { viewport: { width: 1920, height: 1080 } }, true], ['phone', PHONE, false], ['short phone', SHORT, false]]) for (const lang of ['en', 'zh']) {
    const { page, ctx, errors } = await open(opts, `lang=${lang}&v=us`);
    await page.waitForTimeout(800);
    const r = await page.evaluate(() => {
      const { scenes, map } = window.__been, u = scenes.us, st = map.state(), cv = document.querySelector('#map'), m = cv.getBoundingClientRect();
      const c2 = document.createElement('canvas').getContext('2d');
      const bad = [];
      const covers = ['#legend', '#zoom', '#home'].map(s => document.querySelector(s)).filter(e => e && e.offsetParent).map(e => e.getBoundingClientRect());
      for (const s of st.waterSpot) {
        if (s.x - s.w < 0 || s.x + s.w > st.cw || s.y - s.h < 0 || s.y + s.h > st.ch) bad.push(s.text + ': outside the canvas');
        for (const c of covers) if (m.left + s.x + s.w > c.left && m.left + s.x - s.w < c.right && m.top + s.y + s.h > c.top && m.top + s.y - s.h < c.bottom) bad.push(s.text + ': under something');
        for (let i = 0; i <= 12; i++) for (let j = 0; j <= 4; j++) { // a fine grid over the words, in map units
          const mx = (s.x - s.w + 4 + (2 * s.w - 8) * i / 12 - st.tx) / st.k, my = (s.y - s.h + 2 + (2 * s.h - 4) * j / 4 - st.ty) / st.k;
          const f = u.feats.find(f => c2.isPointInPath(f.path, mx, my));
          if (f) bad.push(s.text + ': over ' + f.pid);
          if (u.context && c2.isPointInPath(u.context, mx, my)) bad.push(s.text + ': over a neighbour');
          if (u.frames.some(fr => mx >= fr.box[0] && mx <= fr.box[2] && my >= fr.box[1] && my <= fr.box[3])) bad.push(s.text + ': in an inset');
        }
      }
      return { names: st.waterSpot.map(s => s.text), bad: [...new Set(bad)] };
    });
    const where = `${name} ${lang}`;
    assert.deepEqual(r.bad, [], where);
    assert.equal(new Set(r.names).size, r.names.length, where + ': a name twice ' + r.names);
    for (const n of r.names) assert.ok(want[lang].includes(n), where + ': ' + n);
    if (all) assert.deepEqual([...r.names].sort(), [...want[lang]].sort(), where);
    assert.deepEqual(errors, []); await ctx.close();
  }
});
