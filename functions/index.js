/**
 * Vera's knowledge base on Firebase (docs/KNOWLEDGE.md).
 *
 *   kbSearch  (callable, signed-in users with App Check): embeds the question with
 *             gemini-embedding-001 (Vertex AI) and runs a Firestore vector search over kb_chunks.
 *   kbUpsert  (HTTPS, admin key only): validates articles, splits them into chunks, embeds them
 *             and writes kb_docs and kb_chunks. Used by scripts/kb/upload.mjs.
 *
 * Clients never read kb_docs or kb_chunks directly (firestore.rules closes them); only these
 * functions do, with the Admin SDK. Only the user's question is sent, never their data.
 */
import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { defineSecret, defineString } from 'firebase-functions/params';
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
import { logger, setGlobalOptions } from 'firebase-functions/v2';
import { GoogleGenAI } from '@google/genai';

import { EMBED_DIM, chunkText, embedInput, hashDoc, toHits, validateDoc, validateQuery } from './kb.js';

setGlobalOptions({ region: 'europe-west1', maxInstances: 10 });
initializeApp();
const db = getFirestore();

const KB_ADMIN_KEY = defineSecret('KB_ADMIN_KEY');
const EMBED_MODEL = defineString('EMBED_MODEL', { default: 'gemini-embedding-001' });
const EMBED_LOCATION = defineString('EMBED_LOCATION', { default: 'europe-west1' });
/** Cosine distance above which a chunk is not a match (0 = same meaning, 2 = opposite). */
const MAX_DISTANCE = defineString('KB_MAX_DISTANCE', { default: '0.45' });

let genai = null;
function ai() {
  if (!genai) {
    const project = process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT;
    genai = new GoogleGenAI({ vertexai: true, project, location: EMBED_LOCATION.value() });
  }
  return genai;
}

/** One embedding per call (gemini-embedding-001 takes one input per request on Vertex AI). */
async function embed(text, taskType, title) {
  const res = await ai().models.embedContent({
    model: EMBED_MODEL.value(),
    contents: text,
    config: { taskType, outputDimensionality: EMBED_DIM, ...(title && taskType === 'RETRIEVAL_DOCUMENT' ? { title } : {}) },
  });
  const values = res.embeddings?.[0]?.values;
  if (!Array.isArray(values) || values.length !== EMBED_DIM) throw new Error(`embedding has ${values?.length ?? 0} values`);
  return values;
}

export const kbSearch = onCall({ enforceAppCheck: true, memory: '256MiB', timeoutSeconds: 20 }, async (req) => {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  const q = validateQuery(req.data);
  if (!q.ok) throw new HttpsError('invalid-argument', q.error);
  const started = Date.now();
  const vector = await embed(q.query, 'RETRIEVAL_QUERY');
  let query = db.collection('kb_chunks');
  if (q.kinds.length < 3) query = query.where('kind', 'in', q.kinds);
  const snap = await query
    .findNearest({
      vectorField: 'embedding',
      queryVector: FieldValue.vector(vector),
      limit: Math.min(q.k * 3, 24),
      distanceMeasure: 'COSINE',
      distanceResultField: 'distance',
    })
    .get();
  const rows = snap.docs.map((d) => {
    const { embedding: _e, ...rest } = d.data();
    return rest;
  });
  const max = Number(MAX_DISTANCE.value()) || 0.45;
  const hits = toHits(rows, q.k, max);
  logger.info('kbSearch', { kinds: q.kinds, k: q.k, rows: rows.length, hits: hits.length, best: rows[0]?.distance, ms: Date.now() - started });
  return { hits };
});

/** Writes one doc and its chunks; skips the embedding when nothing changed. */
async function upsertDoc(doc, force) {
  const hash = hashDoc(doc);
  const ref = db.collection('kb_docs').doc(doc.id);
  const prev = await ref.get();
  if (!force && prev.exists && prev.get('hash') === hash) return 'unchanged';
  const chunks = chunkText(doc.text);
  const vectors = [];
  for (let i = 0; i < chunks.length; i++) vectors.push(await embed(embedInput(doc, chunks[i], chunks.length), 'RETRIEVAL_DOCUMENT', doc.title));
  const old = await db.collection('kb_chunks').where('docId', '==', doc.id).get();
  const batch = db.batch();
  old.docs.forEach((d) => batch.delete(d.ref));
  chunks.forEach((text, i) => {
    batch.set(db.collection('kb_chunks').doc(`${doc.id}__${i}`), {
      docId: doc.id,
      kind: doc.kind,
      title: doc.title,
      text,
      meta: doc.meta,
      chunk: i,
      embedding: FieldValue.vector(vectors[i]),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });
  batch.set(ref, { kind: doc.kind, title: doc.title, text: doc.text, meta: doc.meta, chunks: chunks.length, hash, updatedAt: FieldValue.serverTimestamp() });
  await batch.commit();
  return prev.exists ? 'updated' : 'added';
}

async function deleteDoc(id) {
  const old = await db.collection('kb_chunks').where('docId', '==', id).get();
  const batch = db.batch();
  old.docs.forEach((d) => batch.delete(d.ref));
  batch.delete(db.collection('kb_docs').doc(id));
  await batch.commit();
}

export const kbUpsert = onRequest({ secrets: [KB_ADMIN_KEY], timeoutSeconds: 540, memory: '512MiB', invoker: 'public' }, async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'POST only' });
    return;
  }
  const key = req.get('x-kb-key') ?? '';
  const secret = KB_ADMIN_KEY.value();
  if (!secret || key.length !== secret.length || key !== secret) {
    res.status(403).json({ error: 'forbidden' });
    return;
  }
  const body = req.body ?? {};
  const docs = Array.isArray(body.docs) ? body.docs : [];
  if (docs.length > 100) {
    res.status(400).json({ error: 'at most 100 docs per call' });
    return;
  }
  const results = {};
  const errors = [];
  for (const raw of docs) {
    const v = validateDoc(raw);
    if (!v.ok) {
      errors.push(v.error);
      continue;
    }
    try {
      results[v.doc.id] = await upsertDoc(v.doc, body.force === true);
    } catch (e) {
      errors.push(`${v.doc.id}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  // Optional cleanup: remove docs that are no longer in the uploaded set.
  if (Array.isArray(body.keep)) {
    const keep = new Set(body.keep.filter((x) => typeof x === 'string'));
    const all = await db.collection('kb_docs').select().get();
    for (const d of all.docs) {
      if (!keep.has(d.id)) {
        await deleteDoc(d.id);
        results[d.id] = 'deleted';
      }
    }
  }
  logger.info('kbUpsert', { docs: docs.length, errors: errors.length });
  res.status(errors.length ? 207 : 200).json({ results, errors });
});
