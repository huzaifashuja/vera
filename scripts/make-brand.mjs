// Renders the Sukoon icon into every raster the app needs (launcher, adaptive icon layers,
// splash, favicon, notification icon). The icon: the word سكون in brown on sand, a brass ring
// above it (the sukūn mark, the small circle Arabic writes for "stillness") and a rose curve below.
// The word's outline lives in assets/brand/sukoon-word.json, shared with src/ui/Logo.tsx.
// Run: node scripts/make-brand.mjs
import { Resvg } from '@resvg/resvg-js';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const W = JSON.parse(readFileSync(join(root, 'assets/brand/sukoon-word.json'), 'utf8'));
const C = { oud: '#2C241B', sand: '#F4EFEA', brass: '#B4905A', rose: '#C28F83' };
const I = W.icon;

/** The icon art in a 100 unit box, scaled by `s` around the centre. */
function art({ ink = C.oud, ring = C.brass, smile = C.rose, s = 1 }) {
  const t = `translate(${50 - 50 * s} ${50 - 50 * s}) scale(${s})`;
  const word = `translate(${I.wordX} ${I.wordBaseline}) scale(${I.wordScale}) translate(${-W.origin.x} ${-W.origin.y})`;
  return `<g transform="${t}">
    <circle cx="${I.ring.cx}" cy="${I.ring.cy}" r="${I.ring.r}" fill="none" stroke="${ring}" stroke-width="${I.ring.stroke}"/>
    <path transform="${word}" fill="${ink}" d="${W.d}"/>
    <path d="${I.smile.d}" fill="none" stroke="${smile}" stroke-width="${I.smile.stroke}" stroke-linecap="round"/>
  </g>`;
}

const SPLASH_R = 39; // visible radius is about 41 of 100 units; 2 units of margin

/** The icon art rearranged to fit a circle: the word is the widest thing, so it sets the size. */
function splashArt({ ink = C.oud, ring = C.brass, smile = C.rose } = {}) {
  const k = 1.13;
  const wordW = 64 * k; // units across
  const scale = (I.wordScale * wordW) / 72.6; // 72.6 = the word's width at icon scale
  const wordTop = 50 - 10.85 * k; // the word sits on the centre line
  const word = `translate(50 ${wordTop + 18.5 * (scale / I.wordScale)}) scale(${scale}) translate(${-W.origin.x} ${-W.origin.y})`;
  const ringR = I.ring.r * k;
  const ringX = 50 + 9.7 * k;
  const ringY = wordTop - 3 * k - ringR - I.ring.stroke;
  const sx = 16 * k;
  const sy = 50 + 16 * k;
  const smileD = `M${50 - sx} ${sy} C ${50 - sx / 2} ${sy + 6 * k}, ${50 + sx / 2} ${sy + 6 * k}, ${50 + sx} ${sy}`;
  return `<circle cx="${ringX}" cy="${ringY}" r="${ringR}" fill="none" stroke="${ring}" stroke-width="${I.ring.stroke * k}"/>
    <path transform="${word}" fill="${ink}" d="${W.d}"/>
    <path d="${smileD}" fill="none" stroke="${smile}" stroke-width="${I.smile.stroke * k}" stroke-linecap="round"/>`;
}

const svg = (body, bg = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="1024" height="1024">${bg}${body}</svg>`;

function png(file, svgText, size = 1024) {
  const out = new Resvg(svgText, { fitTo: { mode: 'width', value: size } }).render().asPng();
  const path = join(root, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, out);
  console.log('wrote', file);
}

const sand = `<rect width="100" height="100" fill="${C.sand}"/>`;
const white = { ink: '#FFFFFF', ring: '#FFFFFF', smile: '#FFFFFF' };

png('assets/icon.png', svg(art({}), sand));
// Adaptive icon: Android shows the middle 66 of 108 units, so the art is scaled to fit inside it.
png('assets/android-icon-foreground.png', svg(art({ s: 0.66 })));
png('assets/android-icon-background.png', svg('', sand));
png('assets/android-icon-monochrome.png', svg(art({ ...white, s: 0.66 })));
// Splash: Android 12+ crops the splash icon to a circle (about 82 percent of its width, measured on
// a Realme RMX3930), so the art there is laid out to fill that circle: the word as wide as fits,
// the ring and the curve tucked in close. Everything stays within SPLASH_R of the centre.
png('assets/splash-icon.png', svg(splashArt()));
png('assets/favicon.png', svg(art({}), sand), 48);

// Notification small icon: white on transparent, one PNG per density (Android tints it).
const res = 'modules/accessibility-reader/android/src/main/res';
rmSync(join(root, res, 'drawable/ic_stat_sukoon.xml'), { force: true });
for (const [dpi, px] of [['mdpi', 24], ['hdpi', 36], ['xhdpi', 48], ['xxhdpi', 72], ['xxxhdpi', 96]]) {
  png(`${res}/drawable-${dpi}/ic_stat_sukoon.png`, svg(art({ ...white, s: 1.12 })), px);
}
