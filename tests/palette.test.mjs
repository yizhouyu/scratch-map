// The three colours that say who has been (--w-both, --w-me, --w-wife in style.css), checked without a browser:
// no red and blue pair (a US map in red and blue reads as an election map), and every pair the map shows side by side
// stays apart (CIEDE2000 >= 10) in normal vision and under the three kinds of colour blindness, in light and dark.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
// the macaron palette (what the page shows): light is the first :root block, dark the [data-theme="dark"] one
const block = sel => { const i = css.indexOf(sel + '{'); return css.slice(i, css.indexOf('}', i)); };
const vars = b => Object.fromEntries([...b.matchAll(/--([\w-]+):(#[0-9A-Fa-f]{6})/g)].map(m => [m[1], m[2]]));
const THEMES = { light: vars(block(':root')), dark: vars(block(':root[data-theme="dark"]')) };

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const lin = c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
const CVD = { // Machado et al. 2009, severity 1
  normal: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]],
};
const sim = (h, m) => { const l = hex(h).map(lin); return CVD[m].map(r => Math.min(1, Math.max(0, r[0] * l[0] + r[1] * l[1] + r[2] * l[2]))); };
const lab = l => {
  const X = (0.4124564 * l[0] + 0.3575761 * l[1] + 0.1804375 * l[2]) / 0.95047, Y = 0.2126729 * l[0] + 0.7151522 * l[1] + 0.072175 * l[2], Z = (0.0193339 * l[0] + 0.119192 * l[1] + 0.9503041 * l[2]) / 1.08883;
  const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
};
function de00([L1, a1, b1], [L2, a2, b2]) {
  const rad = Math.PI / 180, C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cm = (C1 + C2) / 2, G = 0.5 * (1 - Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)));
  const a1p = a1 * (1 + G), a2p = a2 * (1 + G), C1p = Math.hypot(a1p, b1), C2p = Math.hypot(a2p, b2);
  const h = (y, x) => { const v = Math.atan2(y, x) / rad; return v < 0 ? v + 360 : v; };
  const h1 = C1p ? h(b1, a1p) : 0, h2 = C2p ? h(b2, a2p) : 0;
  const dL = L2 - L1, dC = C2p - C1p; let dh = h2 - h1; if (C1p * C2p === 0) dh = 0; else if (dh > 180) dh -= 360; else if (dh < -180) dh += 360;
  const dH = 2 * Math.sqrt(C1p * C2p) * Math.sin(dh / 2 * rad), Lm = (L1 + L2) / 2, Cpm = (C1p + C2p) / 2;
  let hm = h1 + h2; if (C1p * C2p !== 0) { if (Math.abs(h1 - h2) > 180) hm += hm < 360 ? 360 : -360; hm /= 2; }
  const T = 1 - 0.17 * Math.cos((hm - 30) * rad) + 0.24 * Math.cos(2 * hm * rad) + 0.32 * Math.cos((3 * hm + 6) * rad) - 0.2 * Math.cos((4 * hm - 63) * rad);
  const Sl = 1 + 0.015 * (Lm - 50) ** 2 / Math.sqrt(20 + (Lm - 50) ** 2), Sc = 1 + 0.045 * Cpm, Sh = 1 + 0.015 * Cpm * T;
  const Rt = -2 * Math.sqrt(Cpm ** 7 / (Cpm ** 7 + 25 ** 7)) * Math.sin(60 * Math.exp(-(((hm - 275) / 25) ** 2)) * rad);
  return Math.sqrt((dL / Sl) ** 2 + (dC / Sc) ** 2 + (dH / Sh) ** 2 + Rt * (dC / Sc) * (dH / Sh));
}
const hue = h => { const [, a, b] = lab(hex(h).map(lin)); return (Math.atan2(b, a) * 180 / Math.PI + 360) % 360; };
const lum = h => { const l = hex(h).map(lin); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const WHO = ['w-both', 'w-me', 'w-wife'];
// CIELAB hue angles: red and pink about 340-40 degrees, blue about 230-300
const reddish = h => h >= 330 || h < 40, bluish = h => h >= 220 && h < 300;

test('the three who-has-been colours: no red with a blue', () => {
  for (const [tn, t] of Object.entries(THEMES)) {
    const hs = WHO.map(k => hue(t[k]));
    assert.ok(!(hs.some(reddish) && hs.some(bluish)), `${tn}: ${WHO.map((k, i) => k + ' ' + t[k] + ' ' + hs[i].toFixed(0)).join(', ')}`);
  }
});

// purple, lilac and blue-violet (CIELAB hue about 285-345): not wanted for any of the three (Yizhou, 2026-12-05)
test('none of the three who-has-been colours is purple', () => {
  for (const [tn, t] of Object.entries(THEMES)) for (const k of WHO) { const h = hue(t[k]); assert.ok(!(h >= 285 && h < 345), `${tn}: ${k} ${t[k]} hue ${h.toFixed(0)}`); }
});

test('the three who-has-been colours stay apart from each other, the sea, the blank land and the gold, in normal vision and the three colour blindnesses', () => {
  for (const [tn, t] of Object.entries(THEMES)) for (const m of Object.keys(CVD)) {
    for (const a of WHO) for (const b of [...WHO, 'foil-1', 'foil-2', 'sea', 'blank']) if (a !== b) {
      const d = de00(lab(sim(t[a], m)), lab(sim(t[b], m)));
      assert.ok(d >= 10, `${tn} ${m}: ${a} ${t[a]} ~ ${b} ${t[b]} = ${d.toFixed(1)}`);
    }
  }
});

test('the place names on the three colours are easy to read (4.5:1)', () => {
  for (const [tn, t] of Object.entries(THEMES)) for (const k of WHO) assert.ok(contrast(t.label, t[k]) >= 4.5, `${tn}: label on ${k}`);
});
