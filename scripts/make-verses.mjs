// Builds src/faith/verses.ts, the curated daily verses, from the downloaded source files.
// Nobody types verse text: every Arabic and English line is copied byte for byte from the files.
//
// Sources (download each into its own empty folder outside the repo; they are data only):
//   Arabic:  Tanzil Quran Text, Uthmani, version 1.1, "Text with aya numbers" (sura|aya|text), from
//            https://tanzil.net/download/ (pause marks and sajdah signs included, the Tanzil defaults).
//   English: Pickthall (en.pickthall, Tanzil "Text with aya numbers"), from https://tanzil.net/trans/en.pickthall
//   Names:   Tanzil metadata, https://tanzil.net/res/text/metadata/quran-data.xml (transliterated sura names, aya counts)
//
// Run:   node scripts/make-verses.mjs --quran <quran-uthmani.txt> --trans <en.pickthall.txt> --meta <quran-data.xml>
// Check: the same with --check. It writes nothing; it rebuilds the file in memory, then checks that the
//        file on disk is identical and that every ayah in it equals its line in the source files.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(root, 'src', 'faith', 'verses.ts');

/**
 * The curated list: surah:ayah or surah:from-to, and the theme its plain meaning fits.
 * Themes: time (time and attention), speech (mindful speech), rest (rest and sleep), patience,
 * hope (hope and ease), gratitude, moderation, calm (calm hearts).
 */
const CURATED = [
  ['103:1-3', 'time'],
  ['23:1-3', 'time'],
  ['25:72', 'time'],
  ['17:36', 'time'],
  ['59:18', 'time'],
  ['94:7-8', 'time'],

  ['25:63', 'speech'],
  ['28:55', 'speech'],
  ['17:53', 'speech'],
  ['2:263', 'speech'],

  ['78:9-11', 'rest'],
  ['30:23', 'rest'],
  ['25:47', 'rest'],
  ['28:73', 'rest'],
  ['10:67', 'rest'],

  ['2:153', 'patience'],
  ['2:286', 'patience'],
  ['39:10', 'patience'],
  ['3:200', 'patience'],

  ['94:5-6', 'hope'],
  ['39:53', 'hope'],
  ['2:186', 'hope'],
  ['4:28', 'hope'],

  ['14:7', 'gratitude'],
  ['2:152', 'gratitude'],
  ['16:18', 'gratitude'],
  ['55:13', 'gratitude'],

  ['7:31', 'moderation'],
  ['25:67', 'moderation'],
  ['17:29', 'moderation'],
  ['31:19', 'moderation'],

  ['13:28', 'calm'],
  ['33:41-42', 'calm'],
  ['7:205', 'calm'],
  ['3:191', 'calm'],
];

/** The verse the brainrot box shows (time and attention). */
const BOX_KEY = '103:1-3';

function args() {
  const a = process.argv.slice(2);
  const get = (name) => {
    const i = a.indexOf(name);
    if (i < 0 || !a[i + 1]) throw new Error(`missing ${name} <file>`);
    return a[i + 1];
  };
  return { quran: get('--quran'), trans: get('--trans'), meta: get('--meta'), check: a.includes('--check') };
}

/** Reads "sura|aya|text" lines into a map. Comment lines (#) and blank lines are skipped. */
function readAyat(path) {
  const map = new Map();
  for (const line of readFileSync(path, 'utf8').replace(/^﻿/, '').split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const m = /^(\d+)\|(\d+)\|(.*)$/.exec(line.replace(/\r$/, ''));
    if (!m) throw new Error(`unexpected line in ${path}: ${line.slice(0, 40)}`);
    map.set(`${Number(m[1])}:${Number(m[2])}`, m[3]);
  }
  if (map.size !== 6236) throw new Error(`${path}: expected 6236 ayat, found ${map.size}`);
  return map;
}

/** The comment block at the end of a Tanzil file, kept verbatim for the header. */
function readNotice(path) {
  return readFileSync(path, 'utf8')
    .replace(/\r/g, '')
    .split('\n')
    .filter((l) => l.startsWith('#'))
    .join('\n')
    .trim();
}

function readMeta(path) {
  const xml = readFileSync(path, 'utf8');
  const suras = [];
  for (const m of xml.matchAll(/<sura\s+([^>]*?)\/>/g)) {
    const attr = Object.fromEntries([...m[1].matchAll(/(\w+)="([^"]*)"/g)].map((x) => [x[1], x[2]]));
    suras[Number(attr.index)] = { ayas: Number(attr.ayas), tname: attr.tname };
  }
  if (suras.filter(Boolean).length !== 114) throw new Error('metadata: expected 114 suras');
  return suras;
}

function parseKey(key) {
  const m = /^(\d+):(\d+)(?:-(\d+))?$/.exec(key);
  if (!m) throw new Error(`bad key ${key}`);
  const surah = Number(m[1]);
  const from = Number(m[2]);
  const to = m[3] ? Number(m[3]) : from;
  if (to < from) throw new Error(`bad range ${key}`);
  return { surah, from, to };
}

function build({ quran, trans, meta }) {
  const ar = readAyat(quran);
  const en = readAyat(trans);
  const suras = readMeta(meta);
  // Tanzil puts the basmala at the start of the first aya of every sura except 1 and 9. It is split
  // off unchanged (basmala + ' ' + arabic[0] is the source line), so it can sit on its own line.
  const basmala = ar.get('1:1');
  const seen = new Set();
  const verses = CURATED.map(([key, theme]) => {
    if (seen.has(key)) throw new Error(`duplicate ${key}`);
    seen.add(key);
    const { surah, from, to } = parseKey(key);
    const sura = suras[surah];
    if (!sura || to > sura.ayas) throw new Error(`${key} is not in the Quran (sura ${surah} has ${sura?.ayas} ayat)`);
    const arabic = [];
    const english = [];
    let lead;
    for (let a = from; a <= to; a++) {
      let line = ar.get(`${surah}:${a}`);
      const tr = en.get(`${surah}:${a}`);
      if (line == null || tr == null) throw new Error(`missing ${surah}:${a}`);
      if (a === 1 && surah !== 1 && surah !== 9 && line.startsWith(`${basmala} `)) {
        lead = basmala;
        line = line.slice(basmala.length + 1);
      }
      arabic.push(line);
      english.push(tr);
    }
    if (english.some((l) => l.includes('—'))) console.warn(`note: ${key} has an em dash in the translation (kept verbatim)`);
    return { key, surah, from, to, surahName: sura.tname, theme, ...(lead ? { basmala: lead } : {}), arabic, english };
  });
  if (!seen.has(BOX_KEY)) throw new Error(`box verse ${BOX_KEY} is not curated`);

  const header = `/**
 * Curated daily verses for the opt-in "Daily Quran verse" (src/faith). Not the whole Quran.
 *
 * GENERATED by scripts/make-verses.mjs from the downloaded source files. Never edit by hand:
 * change the curated list in the script and run it again (it also has a --check mode).
 *
 * Arabic: Tanzil Quran Text (Uthmani, Version 1.1), https://tanzil.net
 *   Copied verbatim, one string per ayah. Tanzil puts the basmala at the start of the first ayah of
 *   each surah (except 1 and 9); it is split into \`basmala\` unchanged, so basmala + ' ' + arabic[0]
 *   is the Tanzil line. Tanzil's notice, which its terms ask to keep with derived files:
 *
${readNotice(quran)
  .split('\n')
  .map((l) => ` *   ${l}`.trimEnd())
  .join('\n')}
 *
 * English: Mohammed Marmaduke William Pickthall, The Meaning of the Glorious Koran (1930).
 *   Public domain: published 1930 (public domain in the US from 1 January 2026) and the translator
 *   died in 1936 (public domain where copyright lasts for the author's life plus 70 years).
 *   Text from Tanzil's en.pickthall file, copied verbatim, one string per ayah:
 *
${readNotice(trans)
  .split('\n')
  .map((l) => ` *   ${l}`.trimEnd())
  .join('\n')}
 *
 * Surah names: transliterated names (tname) from Tanzil's quran-data.xml metadata (CC BY).
 * No verse text here was written, paraphrased or interpreted by a person or a model, and there is no tafsir.
 */

/** time: time and attention, speech: mindful speech, rest: rest and sleep, hope: hope and ease, calm: calm hearts. */
export type VerseTheme = 'time' | 'speech' | 'rest' | 'patience' | 'hope' | 'gratitude' | 'moderation' | 'calm';

export type Verse = {
  /** surah:ayah, or surah:from-to for a range. */
  key: string;
  surah: number;
  from: number;
  to: number;
  /** Transliterated surah name, from Tanzil's metadata. */
  surahName: string;
  theme: VerseTheme;
  /** Only on a surah's first ayah: the basmala Tanzil puts before it, unchanged. */
  basmala?: string;
  /** Tanzil Uthmani text, one string per ayah, verbatim. */
  arabic: readonly string[];
  /** Pickthall, one string per ayah, verbatim. */
  english: readonly string[];
};

/** The time-and-attention verse the brainrot box shows. */
export const BOX_VERSE_KEY = ${JSON.stringify(BOX_KEY)};

/** Ayah count of each surah (index 0 is surah 1), from Tanzil's metadata, so tests can check every key. */
export const AYAH_COUNTS: readonly number[] = ${JSON.stringify(suras.slice(1).map((s) => s.ayas))};
`;

  const body = verses.map((v) => '  ' + JSON.stringify(v, null, 2).replace(/\n/g, '\n  ')).join(',\n');
  const out = `${header}
/* data:start */
export const VERSES: readonly Verse[] = [
${body},
];
/* data:end */
`;
  return { out, verses, ar, en, basmala };
}

function check({ out, ar, en }) {
  const disk = readFileSync(OUT, 'utf8');
  let problems = 0;
  if (disk !== out) {
    console.error('src/faith/verses.ts differs from a fresh build (edited by hand, or the sources changed)');
    problems++;
  }
  // Independent of the build: read the file on disk and compare each ayah with the source lines.
  const json = disk.split('/* data:start */')[1]?.split('/* data:end */')[0];
  const arr = json?.slice(json.indexOf('= [') + 2, json.lastIndexOf(']') + 1).replace(/,\s*\]$/, ']');
  const list = JSON.parse(arr ?? '[]');
  for (const v of list) {
    const { surah, from, to } = parseKey(v.key);
    if (v.arabic.length !== to - from + 1 || v.english.length !== to - from + 1) {
      console.error(`${v.key}: wrong number of ayat`);
      problems++;
      continue;
    }
    for (let a = from; a <= to; a++) {
      const i = a - from;
      const arabic = i === 0 && v.basmala ? `${v.basmala} ${v.arabic[0]}` : v.arabic[i];
      if (arabic !== ar.get(`${surah}:${a}`)) {
        console.error(`${surah}:${a}: Arabic does not match Tanzil`);
        problems++;
      }
      if (v.english[i] !== en.get(`${surah}:${a}`)) {
        console.error(`${surah}:${a}: English does not match Pickthall`);
        problems++;
      }
    }
  }
  if (list.length !== CURATED.length) {
    console.error(`expected ${CURATED.length} entries, found ${list.length}`);
    problems++;
  }
  if (problems) process.exit(1);
  const ayat = list.reduce((n, v) => n + v.arabic.length, 0);
  console.log(`ok: ${list.length} entries (${ayat} ayat) match Tanzil Uthmani and Pickthall byte for byte`);
}

const opts = args();
const built = build(opts);
if (opts.check) check(built);
else {
  writeFileSync(OUT, built.out);
  console.log(`wrote ${built.verses.length} verses to src/faith/verses.ts`);
}
