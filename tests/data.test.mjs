// Checks on the data and the words (no browser, no dependencies):  node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeWorld } from '../geo.js';
import { T } from '../i18n.js';
import { TRIPS } from '../visited.js';
import { findPlaces, fold } from '../mine.js';
import { noPrivateWords, privateHits } from './private-words.mjs';

const json = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const caps = json('capitals.json'), places = json('places.json'), world = decodeWorld(json('world.json'));
const han = /[㐀-鿿]/, latin = /[A-Za-z]/;

// ---- capitals
const inRing = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const inside = (g, x, y) => g.polys.some(p => inRing(p[0], x, y) && !p.slice(1).some(h => inRing(h, x, y)));
const km = (a, b) => { const R = Math.PI / 180, dx = (a[0] - b[0]) * Math.cos((a[1] + b[1]) / 2 * R), dy = a[1] - b[1]; return Math.hypot(dx, dy) * 111.2; };
const near = (g, p) => Math.min(...g.polys.flatMap(q => q[0].map(v => km(v, p))));
const shapeOf = id => { const p = places.find(x => x.id === id); return world.find(g => id === 'SOL' ? g.name === 'Somaliland' : id === 'CYN' ? g.name === 'N. Cyprus' : id === 'XKX' ? g.name === 'Kosovo' : p && g.key === p.n && g.polys.length); };

test('every UN member state, the Vatican, Kosovo and Palestine have a capital', () => {
  for (const p of places) if (p.un || ['VAT', 'XKX', 'PSE'].includes(p.id)) assert.ok(caps[p.id] && caps[p.id].c.length, p.id + ' has none');
});
test('places that are drawn as part of another country, and ones with no agreed capital, have none', () => {
  for (const id of ['TWN', 'HKG', 'MAC', 'PRI', 'VIR', 'ESH', 'IOT', 'ATF']) assert.equal(caps[id], undefined, id);
});
test('every capital has a Chinese and an English name, and each is written in its own language only', () => {
  for (const [id, o] of Object.entries(caps)) for (const c of o.c) {
    assert.ok(c.zh && c.en && c.ll.length === 2, id);
    assert.ok(han.test(c.zh) && !latin.test(c.zh), id + ' zh: ' + c.zh);
    assert.ok(!han.test(c.en), id + ' en: ' + c.en);
    if (c.r) { assert.ok(han.test(c.r.zh) && !latin.test(c.r.zh) && !han.test(c.r.en), id + ' role'); }
    if (o.c.length > 1) assert.ok(o.c.some(x => x.r) || id === 'MYS' || id === 'NLD', id + ': several capitals say what each does');
  }
});
test('every capital lies on its country (or within 60 km of its shape: small islands vanish at 1:50m)', () => {
  const far = { PCN: 200, TCA: 70 }; // the 1:50m shapes leave out Pitcairn Island itself and Grand Turk
  const bad = [];
  for (const [id, o] of Object.entries(caps)) {
    const g = shapeOf(id); if (!g) { assert.equal(id, 'TUV', id + ': no shape on the world map'); continue; } // Tuvalu is too small for the 1:50m map
    for (const c of o.c) if (!inside(g, c.ll[0], c.ll[1]) && near(g, c.ll) >= (far[id] || 60)) bad.push(`${id} ${c.en} ${c.ll} is ${Math.round(near(g, c.ll))} km from its country`);
  }
  assert.deepEqual(bad, []);
});
test('city-states are marked, and nothing else is', () => {
  assert.deepEqual(Object.keys(caps).filter(k => caps[k].k === 'self').sort(), ['MCO', 'SGP', 'VAT']);
});
test('Israel: Jerusalem, marked disputed in both languages, and nothing else said; Palestine stays the seat of government', () => {
  assert.deepEqual(caps.ISR.c.map(c => [c.en, c.zh, c.r.en, c.r.zh]), [['Jerusalem', '耶路撒冷', 'disputed', '有争议']]);
  assert.equal(caps.ISR.k, undefined);
  assert.deepEqual(caps.PSE.c.map(c => [c.en, c.r]), [['Ramallah', undefined]]); assert.equal(caps.PSE.k, 'seat');
});
test('the multi-capital countries named in the notes', () => {
  const n = id => caps[id].c.map(c => c.en);
  assert.deepEqual(n('ZAF'), ['Pretoria', 'Cape Town', 'Bloemfontein']);
  assert.deepEqual(n('BOL'), ['Sucre', 'La Paz']);
  assert.equal(caps.PSE.k, 'seat'); assert.equal(caps.NRU.k, 'seat');
});

// ---- the words on the page
// (`other` is the title in the other language, for the browser tab, and `lang` the button that switches language: left out)
const walk = (v, out = []) => { if (typeof v === 'string') out.push(v); else if (typeof v === 'function') { for (const a of [[1, 2], [3, 4, 5], ['us', 'terr', 2], ['world', 'seat', 1]]) try { const r = v(...a); if (typeof r === 'string') out.push(r); } catch (e) { } } else if (v && typeof v === 'object') for (const k in v) if (k !== 'other' && k !== 'lang') walk(v[k], out); return out; };
const strip = s => s.replace(/<a [^>]*>.*?<\/a>/g, '').replace(/<[^>]+>/g, ' ');
test('the English interface has no Chinese characters', () => {
  for (const s of walk(T.en)) assert.ok(!han.test(s), s.slice(0, 60));
});
test('the Chinese interface has no English sentences', () => {
  for (const s of walk(T.zh).filter(s => !/undefined|NaN/.test(s))) { const w = strip(s).match(/[A-Za-z][A-Za-z']+/g) || []; assert.ok(w.every(x => ['EN', 'US', 'DC', 'km', 'world', 'terr', 'seat', 'us', 'cn', 'vlog', 'GitHub', 'png', 'Ta', 'IP', 'App'] /* the sample arguments, the word vlog, GitHub (where the developer link goes), the .png of a file name, and IP and App as Chinese writes them */.includes(x)), s.slice(0, 60) + ' → ' + w); }
});
test('no word of the page says scratch or 刮', () => {
  const all = [...walk(T.en), ...walk(T.zh), JSON.stringify(caps)];
  for (const s of all) assert.ok(!/scratch|刮/i.test(strip(s)), s.slice(0, 60));
});

// ---- trips
test('Illinois: each of us has been, no date, no invented place, no name for the wife', () => {
  const rows = TRIPS.filter(r => (Array.isArray(r.where) ? r.where : Object.keys(r.where)).includes('US-IL'));
  assert.ok(rows.some(r => r.who === 'me') && rows.some(r => r.who === 'wife'));
  assert.ok(rows.every(r => r.who === 'me' || r.who === 'wife'), 'no row says that we went together');
  const w = rows.find(r => r.who === 'wife'); assert.equal(w.when, ''); assert.equal(w.zh, ''); assert.equal(w.en, ''); assert.ok(!w.vlog && !w.about);
});
test('the trips carry none of the private words', { skip: noPrivateWords }, () => {
  assert.equal(privateHits(JSON.stringify(TRIPS)), 0, 'a private word is in visited.js');
});

// ---- the page as a template
test('index.html names no address of its own: no noindex, no canonical, no og:url or picture address outside the site:head block', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8'), head = html.slice(0, html.indexOf('</head>'));
  const outside = head.replace(/<!-- site:head[\s\S]*?<!-- \/site:head -->/, '');
  assert.ok(head.includes('<!-- site:head') && head.includes('<!-- /site:head -->'), 'the block is there');
  assert.ok(!/noindex|rel="canonical"|og:url|og:image|twitter:image|twitter:site|og:site_name/.test(outside), 'an address of the author is outside the block');
  assert.ok(!/<(meta|link)[^>]*yizhouyu\.dev/.test(head), 'a meta or link tag names yizhouyu.dev');
});

test('site.js ships with counting and the credit off, so a copy sends nothing to anybody and carries no name', async () => {
  const { SITE } = await import('../site.js');
  assert.equal(SITE.analytics, null); assert.equal(SITE.credit, null); assert.equal(SITE.shareX, true); assert.equal(SITE.feedback, null);
});

// ---- aliases: the other names people type into the search box (data/aliases.json; never shown on the page)
test('aliases belong to places that exist, say something new, and never name another place of the same map', () => {
  const al = json('aliases.json'), states = json('us-states.json').states, provinces = json('cn-provinces.json').provinces;
  const all = new Map([...places, ...states, ...provinces].map(p => [p.id, p]));
  const item = (p, id) => ({ id, names: [p.zh, p.en], codes: [id, id.replace(/^(US|CN)-/, ''), p.ab, p.a2], aliases: al[id] || [] });
  const maps = { world: places.map(p => item(p, p.id)), us: [...states.map(p => item(p, p.id)), ...['PRI', 'VIR'].map(id => item(all.get(id), id))], cn: provinces.map(p => item(p, p.id)) };
  for (const [id, list] of Object.entries(al)) {
    assert.ok(all.has(id), id + ' is not a place');
    assert.ok(Array.isArray(list) && list.length, id + ' has no aliases');
    const p = all.get(id), own = new Set([p.zh, p.en, id, p.ab].filter(Boolean).map(fold));
    assert.equal(new Set(list.map(fold)).size, list.length, id + ' repeats an alias');
    for (const a of list) { assert.ok(typeof a === 'string' && a.trim() === a && fold(a), id + ': ' + JSON.stringify(a)); assert.ok(!own.has(fold(a)), `${id}: "${a}" is its name already`); }
  }
  for (const [map, list] of Object.entries(maps)) for (const p of list) for (const a of p.aliases) {
    const clash = findPlaces(a, list).filter(h => h.rank === 0 && h.id !== p.id).map(h => h.id);
    assert.deepEqual(clash, [], `${map}: "${a}" of ${p.id} is also exactly the name or code of ${clash}`);
  }
});
