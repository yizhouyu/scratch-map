// "Make your own map": the link format, and finding a place by what is typed (no browser, no dependencies):  node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LISTS, VERSION, encode, decode, clean, blank, fold, findPlaces, xPost, makeUrl } from '../mine.js';
import { T } from '../i18n.js';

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

/* ---------- finding a place by what is typed: the search box over the map and the list of the maker use this ---------- */
const AL = json('aliases.json');
const item = (p, id) => ({ id, names: [p.zh, p.en], codes: [id, id.replace(/^(US|CN)-/, ''), p.ab, p.a2], aliases: AL[id] || [] });
const places = json('places.json'), states = json('us-states.json').states, provinces = json('cn-provinces.json').provinces;
const SCOPE = {
  world: places.map(p => item(p, p.id)),
  us: [...states.map(p => item(p, p.id)), ...['PRI', 'VIR'].map(id => item(places.find(p => p.id === id), id))],
  cn: provinces.map(p => item(p, p.id)),
};
const ids = (scope, q) => findPlaces(q, SCOPE[scope]).map(h => h.id);

test('a name, a code, a short form and a nickname all find the place; the best answer comes first', () => {
  const first = { // [map, typed, the place that must come first]
    us: [['CA', 'US-CA'], ['ca', 'US-CA'], ['California', 'US-CA'], ['cal', 'US-CA'], ['加州', 'US-CA'], ['加利福尼亚', 'US-CA'], ['加', 'US-CA'], ['德州', 'US-TX'], ['TX', 'US-TX'], ['dc', 'US-DC'], ['Washington DC', 'US-DC'], ['华府', 'US-DC'], ['Washington State', 'US-WA'], ['纽约', 'US-NY'], ['NY', 'US-NY'], ['new york', 'US-NY'], ['北卡', 'US-NC'], ['PR', 'PRI'], ['波多黎各', 'PRI'], ['USVI', 'VIR'], ['麻省', 'US-MA']],
    world: [['UK', 'GBR'], ['uk', 'GBR'], ['英国', 'GBR'], ['Britain', 'GBR'], ['England', 'GBR'], ['United Kingdom', 'GBR'], ['USA', 'USA'], ['US', 'USA'], ['U.S.', 'USA'], ['美国', 'USA'], ['America', 'USA'], ['United States of America', 'USA'], ['Turkey', 'TUR'], ['turkiye', 'TUR'], ['Holland', 'NLD'], ['Burma', 'MMR'], ['Ivory Coast', 'CIV'], ["cote d'ivoire", 'CIV'], ['cote d ivoire', 'CIV'], ['Czech Republic', 'CZE'], ['UAE', 'ARE'], ['阿联酋', 'ARE'], ['Korea', 'KOR'], ['韩国', 'KOR'], ['JPN', 'JPN'], ['japan', 'JPN'], ['日本', 'JPN'], ['JAPAN', 'JPN'], ['Antigua and Barbuda', 'ATG'], ['Trinidad and Tobago', 'TTO'], ['Curacao', 'CUW'], ['sao tome', 'STP'], ['Congo-Kinshasa', 'COD'], ['DRC', 'COD'], ['Macau', 'MAC'], ['香港', 'HKG'], ['台湾', 'TWN'], ['Saint Lucia', 'LCA'], ['st lucia', 'LCA']],
    cn: [['SC', 'CN-SC'], ['sichuan', 'CN-SC'], ['四川', 'CN-SC'], ['川', 'CN-SC'], ['蜀', 'CN-SC'], ['四川省', 'CN-SC'], ['Szechuan', 'CN-SC'], ['广东', 'CN-GD'], ['粤', 'CN-GD'], ['Guangdong', 'CN-GD'], ['Canton', 'CN-GD'], ['内蒙古', 'CN-NM'], ['Inner Mongolia', 'CN-NM'], ['新疆维吾尔自治区', 'CN-XJ'], ['Tibet', 'CN-XZ'], ['Xizang', 'CN-XZ'], ['西藏', 'CN-XZ'], ['沪', 'CN-SH'], ['上海市', 'CN-SH'], ['Peking', 'CN-BJ'], ['HK', 'CN-HK'], ['澳门', 'CN-MO']],
  };
  for (const [scope, list] of Object.entries(first)) for (const [q, want] of list) assert.equal(ids(scope, q)[0], want, `${scope} "${q}": ${ids(scope, q).slice(0, 4)}`);
});

test('a name that starts with what was typed comes before one that only has it in a later word, and that before one that has it inside', () => {
  const r = findPlaces('new', SCOPE.us), tier = h => h.rank;
  assert.deepEqual(r.map(h => h.id).slice(0, 4), ['US-NH', 'US-NJ', 'US-NM', 'US-NY'].sort((a, b) => states.find(x => x.id === a).en.length - states.find(x => x.id === b).en.length || (a < b ? -1 : 1)));
  assert.ok(r.every(h => tier(h) <= 1), 'only names that start with it');
  const w = findPlaces('land', SCOPE.world); // Poland, Iceland… hold it inside: found, after anything that starts with it
  assert.ok(w.some(h => h.id === 'ISL') && w.every(h => h.rank === 3 || h.rank <= 2), 'inside matches are the last rank');
  const k = findPlaces('korea', SCOPE.world); // "Korea" is a nickname of South Korea; North Korea has it in a later word
  assert.deepEqual(k.map(h => h.id), ['KOR', 'PRK']);
});

test('upper and lower case do not matter; accents, full stops, hyphens, apostrophes and & are read the way a person means them', () => {
  assert.equal(fold('Türkiye'), 'turkiye'); assert.equal(fold('Côte d’Ivoire'), 'cote d ivoire'); assert.equal(fold('U.S.'), 'us');
  assert.equal(fold('Guinea-Bissau'), 'guinea bissau'); assert.equal(fold('Antigua & Barbuda'), 'antigua and barbuda'); assert.equal(fold('刚果（金）'), '刚果金');
  assert.deepEqual(ids('world', 'GERMANY'), ids('world', 'germany')); assert.equal(ids('world', 'ÅLAND')[0], 'ALA');
  assert.deepEqual(ids('world', '刚果金'), ['COD']); assert.deepEqual(ids('world', '刚果'), ['COD', 'COG'], 'both Congos');
});

test('a short text is read from the start only: "us" finds the United States, not Russia or Cyprus', () => {
  assert.deepEqual(ids('world', 'us'), ['USA', 'VIR'], 'the United States, then the U.S. Virgin Islands (a name that starts with it); not Russia, Cyprus, Belarus…');
  assert.deepEqual(ids('world', 'uk'), ['GBR', 'UKR'], 'the UK, then Ukraine; nothing with the letters inside');
  assert.deepEqual(ids('world', 'z'), ['ZMB', 'ZWE', 'NZL'], 'one letter: names that start with it, then a word that starts with it (New Zealand); never the middle of a word');
  assert.deepEqual(ids('world', ''), []); assert.deepEqual(ids('world', '   '), []); assert.deepEqual(ids('world', 'qqqq'), []);
});

test('an alias is read from its start, so the long form of one place never finds another ("加州" is not in 阿拉斯加州)', () => {
  assert.deepEqual(ids('us', '加州'), ['US-CA']);
  assert.deepEqual(ids('us', '州').length > 0, true, 'names still match inside');
});

test('every place of every map can be found by its own names and its own code', () => {
  for (const list of Object.values(SCOPE)) for (const p of list) {
    assert.ok(ids(list === SCOPE.world ? 'world' : list === SCOPE.us ? 'us' : 'cn', p.names[0]).includes(p.id), p.id + ' by its Chinese name');
    assert.equal(ids(list === SCOPE.world ? 'world' : list === SCOPE.us ? 'us' : 'cn', p.names[1])[0] === p.id || findPlaces(p.names[1], list).filter(h => h.rank === 0).some(h => h.id === p.id), true, p.id + ' by its English name');
  }
  for (const p of SCOPE.us.filter(x => x.id.startsWith('US-'))) assert.equal(ids('us', p.id.slice(3))[0], p.id, p.id + ' by its postal code');
  for (const p of SCOPE.cn) assert.equal(ids('cn', p.id.slice(3))[0], p.id, p.id + ' by its two letters');
  for (const p of SCOPE.world) assert.equal(ids('world', p.id)[0], p.id, p.id + ' by its three letters');
});

// Make mode is for anyone: friends, siblings, a parent and a child. No couple wording in any of its words (the author's own map keeps its "my wife").
const COUPLE = /partner|couple|wife|husband|spouse|girlfriend|boyfriend|lover|sweetheart|伴侣|另一半|太太|老婆|老公|丈夫|妻|情侣|夫妻|女友|男友|爱人/i;
test('make mode words: no partner or couple wording, English and Chinese, with and without names', async () => {
  const { T } = await import('../i18n.js');
  const seen = [];
  const walk = (v, path) => {
    if (typeof v === 'string') seen.push([path, v]);
    else if (typeof v === 'function') for (const args of [['A', 'B', true, true], ['Ann', 'Bo', true, false], ['A', 'B', false, true]]) {
      let r; try { r = v(...args, true, true); } catch (e) { continue; } if (typeof r === 'string') seen.push([path, r]);
    } else if (v && typeof v === 'object') for (const k of Object.keys(v)) walk(v[k], path + '.' + k);
  };
  for (const lang of ['zh', 'en']) walk(T[lang].mine, lang + '.mine');
  assert.ok(seen.length > 60);
  for (const [path, s] of seen) assert.ok(!COUPLE.test(s), path + ': ' + s);
  for (const f of ['make/index.html']) { const h = readFileSync(new URL('../' + f, import.meta.url), 'utf8'); assert.ok(!COUPLE.test(h), f); }
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8'), cover = app.match(/'[^'\n]* · [^'\n]*'/g) || [];
  assert.ok(cover.includes("'我 · Me'") && cover.includes("'Ta · My +1'"), 'the make link-preview picture: the same words as the key, both languages');
  for (const c of cover) assert.ok(!COUPLE.test(c) && !/只有A|Only A\b/.test(c), c);
  assert.deepEqual([T.zh.mine.me, T.zh.mine.other, T.en.mine.me, T.en.mine.other], ['我', 'Ta', 'Me', 'My +1'], 'default names');
  const m = T.en.mine, z = T.zh.mine;
  // ONE set of words for who has been (the card, the list, the key, the note after a choice, the picture): the names, Both, Been, Not yet
  assert.deepEqual([m.word, z.word], [{ both: 'Both', solo: 'Been', none: 'Not yet' }, { both: '都去过', solo: '去过', none: '还没去过' }]);
  assert.deepEqual([m.who, z.who], ['Who has been?', '谁去过？']);
  assert.equal(z.start(true), '点地图上的地方，标上谁去过。'); assert.equal(m.start(true), "Tap a place on the map to mark who's been."); assert.equal(m.start(false), 'Tap a place on the map to mark it.');
  for (const x of [m, z]) for (const w of [x.ask, x.solo1, x.duo2, x.who, x.cant, x.privacy, x.template, x.empty, x.untitled, x.kickerView, x.viewOther, x.viewA, x.viewB, ...Object.values(x.word)]) assert.ok(!COUPLE.test(w) && !/scratch|刮/i.test(w), w);
  assert.deepEqual([m.ask, m.solo1, m.duo2, z.ask, z.solo1, z.duo2], ['Is it just you, or two of you?', 'Just me', 'Two of us', '就你一个，还是两个人？', '就我一个', '我们两个']);
});

test('the title of a visitor\'s map: the maker\'s own words while making; a shared map never says "me" or "my", and with no names it is not the author\'s title', async () => {
  const { T } = await import('../i18n.js');
  const m = T.en.mine, z = T.zh.mine, nb = s => s.replace(/\u00A0/g, ' ');
  const o = (A, B, a, b, duo, view) => ({ A, B, a, b, duo, view });
  // making
  assert.equal(m.title(o('Me', 'My +1', false, false, true, false)), "Where we've been");
  assert.equal(m.title(o('Me', 'My +1', false, false, false, false)), "Where I've been");
  assert.equal(nb(m.title(o('Ann', 'My +1', true, false, true, false))), 'Where Ann & my +1 have been');
  assert.equal(m.title(o('Me', 'Kate', false, true, true, false)), 'Where Kate & I have been');
  assert.equal(z.title(o('我', 'Ta', false, false, true, false)), '我们去过的地方');
  assert.equal(z.title(o('我', 'Kate', false, true, true, false)), '我和Kate去过的地方');
  // a shared map, read by somebody else
  assert.equal(nb(m.title(o('Ann', 'Their +1', true, false, true, true))), 'Where Ann & their +1 have been');
  assert.equal(nb(m.title(o('Their +1', 'Kate', false, true, true, true))), 'Where Kate & their +1 have been');
  assert.equal(m.title(o('Person A', 'Person B', false, false, true, true)), 'Where two people have been');
  assert.equal(m.title(o('Person A', 'Person B', false, false, false, true)), "Where they've been");
  assert.equal(z.title(o('Ann', 'Ta', true, false, true, true)), 'Ann和Ta去过的地方');
  assert.equal(z.title(o('甲', '乙', false, false, true, true)), '两个人去过的地方');
  assert.equal(z.title(o('甲', '乙', false, false, false, true)), 'Ta去过的地方');
  for (const view of [true]) for (const duo of [true, false]) for (const [a, b] of [[false, false], [true, false], [false, true], [true, true]]) {
    const s = nb(m.title(o(a ? 'Ann' : 'X', b ? 'Kate' : 'Y', a, b, duo, view)));
    assert.ok(!/\b(me|my|I|I've|we|we've)\b/i.test(s), s);
    assert.notEqual(s, T.en.title); assert.notEqual(z.title(o(a ? 'Ann' : 'X', b ? 'Kate' : 'Y', a, b, duo, view)), T.zh.title);
    assert.ok(!/我/.test(z.title(o(a ? 'Ann' : 'Ta', b ? 'Kate' : 'Ta', a, b, duo, view))));
  }
  assert.ok(/their\u00A0\+1/.test(m.title(o('Ann', 'Their +1', true, false, true, true))), '"+1" never starts a line of its own');
  assert.deepEqual([m.untitled, z.untitled, m.kickerView, z.kickerView], ['Make your own map', '做一张自己的地图', 'A shared map', '别人分享的地图']);
  assert.deepEqual([T.en.makeGoOn(2), T.zh.makeGoOn(2), T.en.makeGoOn(0), T.en.makeGoOnShort(12), T.zh.makeGoOnShort(12)], ['Continue your map · 2', '接着做你的图 · 2', 'Continue your map', 'Your map · 12', '你的图 · 12']);
});

test('Post on X: one short line and the address of the maker, never the map in the address; English is English, Chinese is Chinese', () => {
  const url = makeUrl({ origin: 'https://yizhouyu.dev', pathname: '/trip/index.html' });
  assert.equal(url, 'https://yizhouyu.dev/trip/make/');
  assert.equal(makeUrl({ origin: 'https://you.example', pathname: '/map/' }), 'https://you.example/map/make/');
  const want = {
    en: ['I made a map of the places the two of us have been.\n\nMake yours:', "I made a map of the places I've been.\n\nMake yours:"],
    zh: ['我做了一张地图，标出我们俩去过的地方。\n\n你也做一张：', '我做了一张地图，标出我去过的地方。\n\n你也做一张：'],
  };
  for (const lang of ['en', 'zh']) for (const duo of [true, false]) {
    const line = T[lang].mine.xLine(duo), p = xPost(line, url);
    assert.equal(line, want[lang][duo ? 0 : 1]);
    assert.equal(line.split('\n\n').length, 2, 'one full blank line between the sentence and "Make yours"'); assert.ok(!/\n{3}/.test(line));
    if (lang === 'en') assert.ok(!/[㐀-鿿　-〿＀-￯]/.test(line)); else assert.ok(!/[A-Za-z]/.test(line));
    assert.ok(!/partner|couple|wife|husband|另一半|太太|老公|情侣/i.test(line));
    const x = new URL(p.intent);
    assert.equal(x.origin + x.pathname, 'https://x.com/intent/post');
    assert.equal(x.searchParams.get('text'), line + ' ' + url, 'the address is in the text, after "Make yours:"');
    assert.equal(x.searchParams.get('url'), null); assert.equal(x.searchParams.get('via'), null);
    assert.equal(p.share, line + ' ' + url); assert.equal(p.text, p.share);
    assert.ok(!/ by @/.test(p.share), 'no handle: no credit');
    for (const s of [p.intent, p.share]) assert.ok(!/#|m=1|%23/.test(s), s);
    assert.ok(Array.from(p.share).length <= 100, 'a line anybody reads: ' + p.share);
    for (const k of ['xCopied', 'xSaved', 'xOpen', 'xShare', 'xReady', 'xTitle']) {
      const s = typeof T[lang].mine[k] === 'function' ? T[lang].mine[k]('⌘V') : T[lang].mine[k];
      assert.ok(s && (lang === 'en' ? !/[㐀-鿿]/.test(s) : /[㐀-鿿]/.test(s)), k);
    }
  }
  assert.equal(T.en.mine.xCopied('⌘V'), 'Picture copied — in X, press ⌘V to paste it into your post');
  assert.equal(T.zh.mine.xCopied('Ctrl+V'), '图片已复制，到 X 里按 Ctrl+V 粘贴进帖子');
  assert.deepEqual([T.en.mine.xSaved, T.zh.mine.xSaved, T.en.mine.xOpen, T.zh.mine.xOpen], ['Picture downloaded — attach it in X', '图片已下载，到 X 里添加图片', 'Open X', '打开 X']);
  // a site with its own X account (the author's): "by @handle" after the address, in the text itself (no via=), the same on a phone
  for (const lang of ['en', 'zh']) {
    const h = xPost(T[lang].mine.xLine(true), url, '@someone'), x = new URL(h.intent);
    assert.equal(x.searchParams.get('via'), null);
    assert.equal(x.searchParams.get('text'), T[lang].mine.xLine(true) + ' ' + url + ' by @someone');
    assert.equal(h.share, T[lang].mine.xLine(true) + ' ' + url + ' by @someone');
    assert.ok(!/via/.test(h.share + h.intent));
  }
  assert.equal(xPost(T.en.mine.xLine(true), url, 'someone').share, 'I made a map of the places the two of us have been.\n\nMake yours: https://yizhouyu.dev/trip/make/ by @someone');
  assert.equal(xPost(T.zh.mine.xLine(true), url, 'someone').share, '我做了一张地图，标出我们俩去过的地方。\n\n你也做一张：https://yizhouyu.dev/trip/make/ by @someone'.replace('：https', '： https'));
});
