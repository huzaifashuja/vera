import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MAX_K, chunkText, hashDoc, toHits, validateDoc, validateQuery } from './kb.js';

const study = {
  id: 'nguyen2025-attention',
  kind: 'study',
  title: 'Short videos and attention',
  text: 'Heavier short-video use is linked with weaker attention.',
  meta: { verified: true, url: 'https://doi.org/10.1037/bul0000498', citation: 'Nguyen and others, Psychological Bulletin 2025', year: 2025 },
};

test('a verified study with a doi.org link is accepted', () => {
  const v = validateDoc(study);
  assert.equal(v.ok, true);
  assert.equal(v.doc.meta.year, 2025);
});

test('a study that is not verified, or has no doi.org link, is refused', () => {
  assert.equal(validateDoc({ ...study, meta: { ...study.meta, verified: false } }).ok, false);
  assert.equal(validateDoc({ ...study, meta: { ...study.meta, url: 'https://example.com/paper' } }).ok, false);
  assert.equal(validateDoc({ ...study, meta: { ...study.meta, citation: '' } }).ok, false);
});

test('bad ids, kinds and empty text are refused', () => {
  assert.equal(validateDoc({ ...study, id: 'Bad Id!' }).ok, false);
  assert.equal(validateDoc({ ...study, kind: 'blog' }).ok, false);
  assert.equal(validateDoc({ ...study, text: '  ' }).ok, false);
});

test('articles and app topics need no doi, but links must be https', () => {
  assert.equal(validateDoc({ id: 'sleep-guide', kind: 'article', title: 'Sleep', text: 'Keep a regular bedtime.' }).ok, true);
  assert.equal(validateDoc({ id: 'sleep-guide', kind: 'article', title: 'Sleep', text: 'x', meta: { url: 'http://a.b' } }).ok, false);
});

test('metadata keeps only short plain values', () => {
  const v = validateDoc({ ...study, meta: { ...study.meta, nested: { a: 1 }, 'Bad Key': 'x', list: ['a', 'b'] } });
  assert.deepEqual(Object.keys(v.doc.meta).sort(), ['citation', 'list', 'url', 'verified', 'year']);
});

test('short text is one chunk; long text splits on paragraphs and stays under the limit', () => {
  assert.deepEqual(chunkText('One short paragraph.'), ['One short paragraph.']);
  const para = 'A sentence about sleep. '.repeat(30).trim();
  const chunks = chunkText([para, para, para].join('\n\n'), 1200);
  assert.ok(chunks.length >= 2);
  for (const c of chunks) assert.ok(c.length <= 1200, `chunk of ${c.length}`);
  const huge = 'x'.repeat(3000);
  for (const c of chunkText(huge, 1200)) assert.ok(c.length <= 1200);
});

test('the hash changes with the content only', () => {
  const a = validateDoc(study).doc;
  assert.equal(hashDoc(a), hashDoc({ ...a }));
  assert.notEqual(hashDoc(a), hashDoc({ ...a, text: `${a.text} More.` }));
});

test('queries are cleaned and capped', () => {
  assert.equal(validateQuery({}).ok, false);
  const q = validateQuery({ query: ' is brainrot real?\n', k: 99, kinds: ['study', 'nope'] });
  assert.deepEqual([q.query, q.k, q.kinds], ['is brainrot real?', MAX_K, ['study']]);
  assert.equal(validateQuery({ query: 'x', kinds: ['nope'] }).ok, false);
});

test('hits: one per doc, best first, far rows dropped', () => {
  const rows = [
    { docId: 'a', kind: 'study', title: 'A', text: 'a1', distance: 0.3 },
    { docId: 'a', kind: 'study', title: 'A', text: 'a2', distance: 0.2 },
    { docId: 'b', kind: 'app', title: 'B', text: 'b', distance: 0.25 },
    { docId: 'c', kind: 'app', title: 'C', text: 'c', distance: 0.9 },
  ];
  const hits = toHits(rows, 5, 0.45);
  assert.deepEqual(hits.map((h) => [h.docId, h.text]), [['a', 'a2'], ['b', 'b']]);
  assert.equal(hits[0].score, 0.8);
});

test('hits far behind the best one are dropped', () => {
  const rows = [
    { docId: 'a', kind: 'app', title: 'A', text: 'a', distance: 0.22 },
    { docId: 'b', kind: 'app', title: 'B', text: 'b', distance: 0.3 },
    { docId: 'c', kind: 'app', title: 'C', text: 'c', distance: 0.38 },
  ];
  assert.deepEqual(toHits(rows, 5, 0.45).map((h) => h.docId), ['a', 'b']);
});
