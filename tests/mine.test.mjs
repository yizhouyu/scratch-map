// "Make your own map": the link format (no browser, no dependencies):  node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LISTS, VERSION, encode, decode, clean, blank } from '../mine.js';

const json = f => JSON.parse(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));

test('the order of version 1 is frozen: a link made today opens the same map after the data changes', () => {
  const L = LISTS[1];
  assert.deepEqual([L.w.length, L.u.length, L.c.length], [239, 53, 34]);
  let h = 0;
  for (const c of [L.w, L.u, L.c].map(x => x.join(' ')).join('|')) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  assert.equal(h, 4028458074, 'never reorder or edit the version 1 lists: add a version 2 instead');
  // a link from the first day
  const s = decode('#m=1.AAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAIDAAAAAAAAM.gAAAAAAQ.AAAAAAAM&a=%E5%B0%8F%E6%98%8E&b=Kate');
  assert.deepEqual([...s.marks].sort(), [['CN-QH', 3], ['FRA', 1], ['ITA', 2], ['JPN', 3], ['MEX', 3], ['PRI', 2], ['US-MD', 1]]);
  assert.deepEqual([s.a, s.b, s.duo], ['小明', 'Kate', true]);
});

test('every place in the data has a place in version 1 (Hong Kong, Macao and Taiwan as part of China, Puerto Rico and the US Virgin Islands on the US map)', () => {
  const L = LISTS[VERSION];
  const w = json('places.json').map(p => p.id).filter(id => !['HKG', 'MAC', 'TWN', 'PRI', 'VIR'].includes(id));
  assert.deepEqual(w.filter(id => !L.w.includes(id)), []);
  assert.deepEqual(json('us-states.json').states.map(s => s.id).filter(id => !L.u.includes(id)), []);
  assert.deepEqual(json('cn-provinces.json').provinces.map(s => s.id).filter(id => !L.c.includes(id)), []);
  for (const id of ['HKG', 'MAC', 'TWN']) assert.ok(!L.w.includes(id), id + ' is not counted apart from China');
  for (const id of ['CN-HK', 'CN-MO', 'CN-TW']) assert.ok(L.c.includes(id), id + ' is one of the 34 on the map of China');
});

test('any map survives encode -> decode; one person keeps only the first person', () => {
  const L = LISTS[VERSION], all = [...L.w, ...L.u, ...L.c];
  let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let n = 0; n < 300; n++) {
    const st = blank(); st.duo = n % 5 !== 0;
    for (const id of all) if (rnd() < [0.02, 0.15, 0.6][n % 3]) st.marks.set(id, st.duo ? 1 + Math.floor(rnd() * 3) : 1);
    st.a = n % 3 ? 'A' + n : ''; st.b = st.duo && n % 2 ? '名字' + n : '';
    const d = decode('#' + encode(st));
    assert.deepEqual([[...d.marks].sort(), d.duo, d.a, d.b], [[...st.marks].sort(), st.duo, st.a, st.b]);
  }
  const both = blank(); both.marks.set('JPN', 3); both.duo = false;
  assert.deepEqual([...decode('#' + encode(both)).marks], [['JPN', 1]]);
  assert.equal(encode(blank()), 'm=1', 'an empty map is short');
});

test('a link is short: ~30 countries, a few states, no provinces stays under 100 characters', () => {
  const st = blank();
  'USA CAN MEX JPN KOR CHN THA VNM FRA ITA ESP PRT GBR DEU NLD BEL CHE AUT CZE GRC TUR EGY MAR ISL NOR SWE DNK AUS NZL PER'.split(' ').forEach((id, i) => st.marks.set(id, 1 + i % 3));
  'US-CA US-NY US-WA US-NV US-HI'.split(' ').forEach(id => st.marks.set(id, 3));
  assert.ok(encode(st).length < 100, encode(st));
});

test('bad input gives an empty map, never an error', () => {
  for (const h of ['', '#', '#make', '#x=1', '#m=', '#m=9.abc', '#m=1.!!!.@@@', '#m=1.' + 'A'.repeat(5000), '#%E0%A4%A']) {
    const d = decode(h);
    assert.ok(d === null || d.marks instanceof Map, h.slice(0, 20));
  }
  assert.equal(decode('#make'), null);
  assert.equal(decode('#m=9.////').marks.size, 0, 'an unknown version opens empty');
});

test('a name is one line of plain text, at most 12 characters, with no hidden or direction characters', () => {
  assert.equal(clean('  a‮b\u0000c\n d  '), 'abc d');
  assert.equal(clean('一二三四五六七八九十一二三四五'), '一二三四五六七八九十一二');
  assert.equal(clean(null), '');
  assert.equal(clean('<img src=x onerror=alert(1)>'), '<img src=x o', 'kept as text (the page never reads it as markup)');
  const d = decode('#m=1&a=' + encodeURIComponent('‮evil⁦' + 'x'.repeat(40)) + '&b=%3Cb%3E');
  assert.equal(d.a, 'evil' + 'x'.repeat(8)); assert.equal(d.b, '<b>');
});
