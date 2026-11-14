// Renders the Sukoon mark into every raster the app needs: launcher, adaptive icon layers,
// monochrome icon, splash, favicon and the white notification icon.
// The mark (dark crescents and swoosh, rose flame leaves, a bronze sphere) lives in
// assets/brand/sukoon-mark.json, shared with src/ui/Logo.tsx. Run: node scripts/make-brand.mjs
import { Resvg } from '@resvg/resvg-js';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const M = JSON.parse(readFileSync(join(root, 'assets/brand/sukoon-mark.json'), 'utf8'));
const C = M.colors;
const B = M.bounds;

/**
 * The mark centred in a 100 unit box, `fill` percent of the box wide. One colour for every part
 * (white) makes the silhouette for the notification and monochrome icons.
 */
function art({ fill = 80, mono = null } = {}) {
  const s = fill / B.w;
  const tx = 50 - (B.x + B.w / 2) * s;
  const ty = 50 - (B.y + B.h / 2) * s;
  const dark = mono ?? C.dark;
  const rose = mono ?? C.rose;
  const sphere = mono
    ? `<circle cx="${M.sphere.cx}" cy="${M.sphere.cy}" r="${M.sphere.r}" fill="${mono}"/>`
    : `<defs><radialGradient id="sp" cx="0.38" cy="0.32" r="0.75"><stop offset="0" stop-color="${C.sphereLight}"/><stop offset="1" stop-color="${C.sphereDark}"/></radialGradient></defs>
       <circle cx="${M.sphere.cx}" cy="${M.sphere.cy}" r="${M.sphere.r}" fill="url(#sp)"/>`;
  return `<g transform="translate(${tx} ${ty}) scale(${s})">
    ${M.dark.map((d) => `<path d="${d}" fill="${dark}" stroke="${dark}" stroke-width="${M.darkStroke}" stroke-linejoin="round"/>`).join('')}
    ${M.rose.map((d) => `<path d="${d}" fill="${rose}"/>`).join('')}
    ${sphere}
  </g>`;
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

const sand = `<rect width="100" height="100" fill="${C.background}"/>`;

png('assets/icon.png', svg(art({ fill: 82 }), sand));
// Adaptive icon: Android shows the middle 66 of 108 units (and crops to a circle on many phones),
// so the round mark sits at about 60 percent.
png('assets/android-icon-foreground.png', svg(art({ fill: 60 })));
png('assets/android-icon-background.png', svg('', sand));
png('assets/android-icon-monochrome.png', svg(art({ fill: 60, mono: '#FFFFFF' })));
// Splash: Android 12+ crops the splash icon to a circle about 82 percent wide; the mark is round,
// so it fills that circle with a small margin.
png('assets/splash-icon.png', svg(art({ fill: 76 })));
png('assets/favicon.png', svg(art({ fill: 90 }), sand), 48);

// Notification small icon: white on transparent, one PNG per density (Android tints it).
const res = 'modules/accessibility-reader/android/src/main/res';
rmSync(join(root, res, 'drawable/ic_stat_sukoon.xml'), { force: true });
for (const [dpi, px] of [['mdpi', 24], ['hdpi', 36], ['xhdpi', 48], ['xxhdpi', 72], ['xxxhdpi', 96]]) {
  png(`${res}/drawable-${dpi}/ic_stat_sukoon.png`, svg(art({ fill: 96, mono: '#FFFFFF' })), px);
}
