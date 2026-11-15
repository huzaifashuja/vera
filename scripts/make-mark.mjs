// Builds assets/brand/sukoon-mark.json from the team's logo, assets/brand/sukoon-logo.svg (a
// VTracer trace of the design). The JSON is what src/ui/Logo.tsx and scripts/make-brand.mjs draw.
//
// The trace is cleaned up on the way:
// - the background rectangle and the anti-aliasing specks along the edges are dropped;
// - every other shape is kept as drawn and in the trace's order, because the trace stacks shapes
//   (a dark arc lies on top of a rose shape that runs under it);
// - each shape gets one colour, dark or rose, by its hue;
// - the traced sphere becomes a true circle with the bronze gradient of the original.
//
// Run: node scripts/make-mark.mjs (then node scripts/make-brand.mjs for the icons).
import { Resvg } from '@resvg/resvg-js';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = 'assets/brand/sukoon-logo.svg';
const src = readFileSync(join(root, SOURCE), 'utf8');

const W = Number(/width="(\d+(?:\.\d+)?)"/.exec(src)?.[1]);
const H = Number(/height="(\d+(?:\.\d+)?)"/.exec(src)?.[1]);
if (!W || !H) throw new Error(`${SOURCE}: no width and height`);

/** Shapes smaller than this share of the image are edge specks from the trace, not part of the mark. */
const MIN_SHARE = 0.001;

// Colours of the logo (sampled from the original artwork; the sand background is the app's).
const colors = {
  dark: '#2E2523',
  rose: '#C8A79B',
  sphereLight: '#EDDAB9',
  sphereDark: '#B89D76',
  background: '#F4EFEA',
};

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/** dark, rose, sphere or null (background and near-white holes) from a fill colour. */
function tone(fill) {
  const [r, g, b] = hex(fill);
  const light = (Math.max(r, g, b) + Math.min(r, g, b)) / 2;
  if (light < 110) return 'dark';
  if (light > 215) return null;
  // Warm sand-gold (the sphere) has more green than blue by a wide margin; rose is pinker.
  return g - b > 25 && r - g < 30 ? 'sphere' : 'rose';
}

/** Pixel area and bounding box of one path, rendered alone at the source size. */
function measure(d) {
  const img = new Resvg(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><path d="${d}"/></svg>`).render();
  const px = img.pixels;
  let n = 0;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      if (px[(y * img.width + x) * 4 + 3] > 127) {
        n++;
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    }
  }
  return { n, x0, y0, x1: x1 + 1, y1: y1 + 1 };
}

const paths = [...src.matchAll(/<path\b[^>]*?\bd="([^"]+)"[^>]*?\bfill="(#[0-9A-Fa-f]{6})"[^>]*\/>/g)];
if (/<(image|script|use|foreignObject)\b|transform=/i.test(src)) {
  throw new Error(`${SOURCE}: only plain filled paths are supported`);
}

const shapes = [];
let sphere = null;
let box = null;
for (const [, d, fill] of paths) {
  const t = tone(fill);
  if (!t) continue;
  const m = measure(d);
  if (m.n < W * H * MIN_SHARE) continue;
  if (t === 'sphere') {
    // The traced ball is a lumpy polygon: draw a circle of the same size instead.
    sphere = { cx: (m.x0 + m.x1) / 2, cy: (m.y0 + m.y1) / 2, r: (m.x1 - m.x0 + m.y1 - m.y0) / 4 };
  } else {
    shapes.push({ tone: t, d });
  }
  box = box
    ? { x0: Math.min(box.x0, m.x0), y0: Math.min(box.y0, m.y0), x1: Math.max(box.x1, m.x1), y1: Math.max(box.y1, m.y1) }
    : m;
}
if (!sphere || !shapes.some((s) => s.tone === 'dark') || !shapes.some((s) => s.tone === 'rose')) {
  throw new Error(`${SOURCE}: expected dark shapes, rose shapes and a sphere`);
}

// A square around the mark, centred on it, so every icon can scale it by one number.
const side = Math.max(box.x1 - box.x0, box.y1 - box.y0);
const round = (v) => Math.round(v * 100) / 100;
const bounds = {
  x: round((box.x0 + box.x1) / 2 - side / 2),
  y: round((box.y0 + box.y1) / 2 - side / 2),
  w: side,
  h: side,
};

const mark = {
  _note: `The Sukoon mark: a dark swoosh holding rose flame leaves and a bronze sphere. Generated from ${SOURCE} by scripts/make-mark.mjs. Shapes are drawn in order (later on top), then the sphere. Do not edit by hand.`,
  bounds,
  colors,
  shapes,
  sphere: { cx: round(sphere.cx), cy: round(sphere.cy), r: round(sphere.r) },
};
writeFileSync(join(root, 'assets/brand/sukoon-mark.json'), JSON.stringify(mark, null, 2) + '\n');
console.log(
  `wrote assets/brand/sukoon-mark.json: ${shapes.filter((s) => s.tone === 'dark').length} dark, ` +
    `${shapes.filter((s) => s.tone === 'rose').length} rose, sphere r=${mark.sphere.r}, ${paths.length - shapes.length - 1} traced shapes dropped`,
);
