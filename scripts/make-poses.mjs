// GENERATED OUTPUTS: never edit assets/mascot/poses/*.png or the mascot_<mood>.png drawables by
// hand. Change this script and run it again: node scripts/make-poses.mjs
//
// Cuts Suki's poses out of the team's pose sheets in assets/mascot/source (1325x784 each):
// - poses-3.jpg, the main sheet: 4 rows of 8 tiles on a checkerboard that is painted into the JPG.
//   Most poses come twice, full body (<pose>.png) and a head-and-shoulders close-up
//   (<pose>-face.png). Some labels on that sheet are wrong, so tiles are assigned by what they show.
// - poses-1.jpg and poses-2.jpg, the first two sheets: only for sad, angry and sneeze, which the
//   main sheet does not have.
// For every pose it crops the tile, removes the background (cream, tile or checkerboard) with a
// flood fill from the crop edges, feathers the alpha edge, trims, pads to a square and upscales to
// 512 px with Lanczos. It also writes the notification large icons (256 px, close-ups) into the
// native module.
import sharp from 'sharp';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'assets/mascot/source');
const OUT = join(root, 'assets/mascot/poses');
const DRAWABLE = join(root, 'modules/accessibility-reader/android/src/main/res/drawable-nodpi');

const SIZE = 512;
const NOTIF_SIZE = 256;

/** Tile bounds on poses-3.jpg (columns and rows of the 8x4 grid), measured from the sheet. */
const COLS = [[17, 170], [183, 336], [349, 500], [514, 660], [672, 821], [834, 984], [996, 1147], [1161, 1313]];
const ROWS = [[12, 168], [206, 363], [401, 559], [597, 752]];
/** Inset from the tile edge, so the tile's drop shadow is not part of the crop. */
const INSET = 6;
function tile(row, col) {
  const [l, r] = COLS[col - 1];
  const [t, b] = ROWS[row - 1];
  return [l + INSET, t + INSET, r - INSET, b - INSET];
}

/**
 * What each tile shows (row, column, 1-based), whatever its label says. Where the sheet has no
 * close-up (dance, running, playful) the face file is cut from the full-body tile; where it has
 * only close-ups (confused, sleepy, wink) the full file is a close-up too.
 * Not used: r2c5 (labelled dance; a jump much like idea without the bulb) and r3c2 (labelled
 * playful; a second singing close-up).
 */
const MAIN = {
  happy: [tile(1, 1), tile(1, 2)],
  celebrate: [tile(1, 3), tile(1, 4)],
  love: [tile(1, 5), tile(1, 6)],
  joy: [tile(1, 7), tile(1, 8)],
  proud: [tile(2, 1), tile(2, 2)],
  idea: [tile(2, 3), tile(2, 4)],
  dance: [tile(2, 6), tile(2, 6)], // labelled running; the waving dance pose of the first sheet
  running: [tile(2, 7), tile(2, 7)],
  singing: [tile(3, 1), tile(2, 8)],
  playful: [tile(3, 3), tile(3, 3)], // labelled study
  study: [tile(3, 4), tile(3, 5)], // r3c5 is labelled confused; same pose, a little closer
  confused: [tile(3, 6), tile(3, 8)], // r3c8 is labelled sleepy
  sleepy: [tile(3, 7), tile(3, 7)],
  bored: [tile(4, 1), tile(4, 2)],
  wink: [tile(4, 3), tile(4, 4)],
  shy: [tile(4, 5), tile(4, 6)],
  scared: [tile(4, 7), tile(4, 8)],
};

/** Crop boxes [left, top, right, bottom] (inclusive). */
const POSES = [
  ...Object.entries(MAIN).flatMap(([name, [full, face]]) => [
    { name, sheet: 3, box: full },
    { name: `${name}-face`, sheet: 3, box: face },
  ]),
  // Only on the first two sheets.
  { name: 'sad', sheet: 1, box: [1027, 104, 1265, 362] },
  { name: 'angry', sheet: 1, box: [362, 453, 582, 731], opt: { protect: [[0, 0, 220, 210]] } },
  { name: 'sneeze', sheet: 2, box: [1056, 452, 1286, 735], opt: { protect: [[0, 130, 70, 230]], protectLight: 170 } },
];

/** Moods the notifications and the native boxes use, mapped to a pose file (mascot_<mood>.png). */
const DRAWABLES = {
  calm: 'happy-face', // the default mood: basic happy close-up
  happy: 'happy-face',
  celebrate: 'celebrate-face',
  proud: 'proud-face',
  sleepy: 'sleepy-face',
  bored: 'bored-face',
};

/**
 * Background test: light and low in saturation. Below near-white it also needs a warm cast (red
 * above blue), which keeps grey props (steam shading, motion lines) from being taken as cream.
 */
function isBackground(r, g, b, opt, minLight = opt.minLight) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max < minLight) return false;
  // Near-white may carry a little more tint (the soft white glow the main sheet has around Suki).
  const maxSat = opt.glowLight && max >= opt.glowLight ? opt.glowSat : opt.maxSat;
  if ((max - min) / max > maxSat) return false;
  // Near-white is background whatever its cast; below that, only warm (cream, tile) colours are.
  if (max < opt.white && r - b < opt.minWarm) return false;
  return true;
}

function cutOut(rgb, w, h, opt) {
  const bg = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;
  const px = (i) => [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]];
  // Inside a protect box only near-white counts as background and the fill must move in small
  // steps, so light props there (steam, dust, spray) stay.
  const prot = new Uint8Array(w * h);
  for (const [pl, pt, pr, pb] of opt.protect) {
    for (let y = Math.max(0, pt); y <= Math.min(h - 1, pb); y++) {
      for (let x = Math.max(0, pl); x <= Math.min(w - 1, pr); x++) prot[y * w + x] = 1;
    }
  }
  const bgAt = (i) => {
    const [r, g, b] = px(i);
    return isBackground(r, g, b, opt, prot[i] ? opt.protectLight : opt.minLight);
  };
  const seed = (i) => {
    if (bg[i]) return;
    if (!bgAt(i)) return;
    bg[i] = 1;
    queue[tail++] = i;
  };
  for (let x = 0; x < w; x++) {
    seed(x);
    seed((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    seed(y * w);
    seed(y * w + w - 1);
  }
  // Grow while the next pixel is background-like and close to the pixel it was reached from, so
  // the fill follows the smooth gradients of the sheet and the tile but stops at the pose's edge.
  while (head < tail) {
    const i = queue[head++];
    const x = i % w;
    const y = (i - x) / w;
    const [r0, g0, b0] = px(i);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const j = ny * w + nx;
      if (bg[j]) continue;
      if (!bgAt(j)) continue;
      const [r, g, b] = px(j);
      const step = prot[j] ? opt.protectStep : opt.step;
      if (Math.abs(r - r0) + Math.abs(g - g0) + Math.abs(b - b0) > step) continue;
      bg[j] = 1;
      queue[tail++] = j;
    }
  }
  // Pockets the fill could not reach (the sheet seen between legs) are background too, when they
  // are at least minHole pixels; eye highlights and teeth are smaller. On the cream sheets only
  // pure white counts; on the checkerboard (holeAny) any background colour does.
  const pureWhite = (i) => {
    if (prot[i]) return false;
    if (opt.holeAny) return bgAt(i);
    const [r, g, b] = px(i);
    const max = Math.max(r, g, b);
    return max >= opt.holeLight && (max - Math.min(r, g, b)) / max < 0.1;
  };
  const seenHole = new Uint8Array(w * h);
  for (let s = 0; s < w * h; s++) {
    if (bg[s] || seenHole[s] || !pureWhite(s)) continue;
    const comp = [s];
    seenHole[s] = 1;
    for (let k = 0; k < comp.length; k++) {
      const i = comp[k];
      const x = i % w;
      const y = (i - x) / w;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (bg[j] || seenHole[j] || !pureWhite(j)) continue;
        seenHole[j] = 1;
        comp.push(j);
      }
    }
    if (comp.length >= opt.minHole) for (const i of comp) bg[i] = 1;
  }
  // The main sheet's soft white glow: a few passes that peel light, low-tint pixels off the edge
  // of the pose (only where they touch background), so no pale rim is left on dark surfaces.
  for (let pass = 0; pass < (opt.fringe ?? 0); pass++) {
    const peel = [];
    for (let i = 0; i < w * h; i++) {
      if (bg[i]) continue;
      const x = i % w;
      const y = (i - x) / w;
      const touches =
        (x > 0 && bg[i - 1]) || (x < w - 1 && bg[i + 1]) || (y > 0 && bg[i - w]) || (y < h - 1 && bg[i + w]);
      if (!touches) continue;
      const [r, g, b] = px(i);
      const max = Math.max(r, g, b);
      if (max >= opt.fringeLight && (max - Math.min(r, g, b)) / max < opt.fringeSat) peel.push(i);
    }
    for (const i of peel) bg[i] = 1;
  }
  // Small holes of foreground left inside the background (specks of tile noise) are dropped:
  // any foreground component smaller than minBlob pixels becomes background.
  const seen = new Uint8Array(w * h);
  for (let s = 0; s < w * h; s++) {
    if (bg[s] || seen[s]) continue;
    const comp = [s];
    seen[s] = 1;
    for (let k = 0; k < comp.length; k++) {
      const i = comp[k];
      const x = i % w;
      const y = (i - x) / w;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (bg[j] || seen[j]) continue;
        seen[j] = 1;
        comp.push(j);
      }
    }
    if (comp.length < opt.minBlob) for (const i of comp) bg[i] = 1;
  }
  // Feather inward: alpha is the foreground mask blurred by a small box, but never above the mask,
  // so the outer 1 to 2 px fade out and carry less of the cream they were blended with.
  const fg = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) fg[i] = bg[i] ? 0 : 1;
  const alpha = new Uint8Array(w * h);
  const R = opt.feather;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!fg[i]) continue;
      let sum = 0;
      let n = 0;
      for (let dy = -R; dy <= R; dy++) {
        for (let dx = -R; dx <= R; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) {
            sum += 1;
          } else {
            sum += fg[ny * w + nx];
          }
          n++;
        }
      }
      const a = sum / n;
      // Map so a pixel with most neighbours inside stays solid.
      alpha[i] = Math.round(255 * Math.min(1, Math.max(0, (a - 0.25) / 0.6)));
    }
  }
  const rgba = Buffer.alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = rgb[i * 3];
    rgba[i * 4 + 1] = rgb[i * 3 + 1];
    rgba[i * 4 + 2] = rgb[i * 3 + 2];
    rgba[i * 4 + 3] = alpha[i];
  }
  return rgba;
}

function bounds(rgba, w, h) {
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (rgba[(y * w + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

/**
 * Tolerances per sheet. Sheet 1 is near-white and cream, so only very light pixels count as
 * background there (its white steam puffs and book pages are a little darker). Sheet 2 adds the
 * darker cream tiles, so it accepts darker warm pixels. `step` is the largest colour change (sum
 * over RGB) the fill may cross between neighbours; `protect` boxes (crop coordinates) use the
 * stricter `protectStep` so light props there (dust, spray) are not swallowed.
 */
const SHEET_OPT = {
  1: { white: 242, minLight: 200, maxSat: 0.27, minWarm: 6, step: 40 },
  2: { white: 242, minLight: 170, maxSat: 0.27, minWarm: -6, step: 40 },
  // The painted checkerboard: white and light grey squares, both neutral. Its square edges are a
  // hard step, so the fill may cross big steps but only between neutral light pixels.
  3: { white: 0, minLight: 215, maxSat: 0.06, glowLight: 232, glowSat: 0.14, minWarm: 0, step: 90, holeAny: true, minHole: 40,
    fringe: 3, fringeLight: 232, fringeSat: 0.24, minBlob: 8 },
};
const COMMON = { minBlob: 30, feather: 1, protect: [], protectStep: 14, protectLight: 246, holeLight: 248, minHole: 60 };

const sheets = {};
async function sheet(n) {
  if (!sheets[n]) {
    sheets[n] = await sharp(join(SRC, `poses-${n}.jpg`)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  }
  return sheets[n];
}

mkdirSync(OUT, { recursive: true });
for (const f of readdirSync(OUT)) if (f.endsWith('.png')) rmSync(join(OUT, f));
mkdirSync(DRAWABLE, { recursive: true });

for (const pose of POSES) {
  const { data, info } = await sheet(pose.sheet);
  const [l, t, r, b] = pose.box;
  const w = r - l + 1;
  const h = b - t + 1;
  const rgb = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) {
    data.copy(rgb, y * w * 3, ((t + y) * info.width + l) * 3, ((t + y) * info.width + r + 1) * 3);
  }
  const opt = { ...COMMON, ...SHEET_OPT[pose.sheet], ...(pose.opt ?? {}) };
  const rgba = cutOut(rgb, w, h, opt);
  const bb = bounds(rgba, w, h);
  const side = Math.ceil(Math.max(bb.width, bb.height) * 1.06);
  const padX = side - bb.width;
  const padY = side - bb.height;
  const square = await sharp(rgba, { raw: { width: w, height: h, channels: 4 } })
    .extract(bb)
    .extend({
      left: Math.floor(padX / 2),
      right: Math.ceil(padX / 2),
      top: Math.floor(padY / 2),
      bottom: Math.ceil(padY / 2),
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();
  const out = await sharp(square)
    .resize(SIZE, SIZE, { kernel: 'lanczos3' })
    .png({ compressionLevel: 9 })
    .toBuffer();
  await sharp(out).toFile(join(OUT, `${pose.name}.png`));
  console.log(`poses/${pose.name}.png  (${bb.width}x${bb.height} source px)`);
}

for (const [mood, pose] of Object.entries(DRAWABLES)) {
  await sharp(join(OUT, `${pose}.png`))
    .resize(NOTIF_SIZE, NOTIF_SIZE, { kernel: 'lanczos3' })
    .png({ compressionLevel: 9 })
    .toFile(join(DRAWABLE, `mascot_${mood}.png`));
  console.log(`drawable-nodpi/mascot_${mood}.png`);
}
