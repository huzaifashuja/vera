#!/usr/bin/env node
/**
 * Uploads Vera's knowledge base to Firestore through the kbUpsert Cloud Function, which embeds each
 * document and writes kb_docs and kb_chunks (docs/KNOWLEDGE.md).
 *
 *   npm run kb:export          # refresh knowledge/core.json from the app's library
 *   npm run kb:upload          # upload core.json plus knowledge/articles/*.md
 *   npm run kb:upload -- --dry # validate only
 *   npm run kb:upload -- --force   # embed everything again
 *
 * Reads KB_ADMIN_KEY from .env (never committed) and the project id from google-services.json.
 * Documents that are no longer in the set are deleted, so the folder is the source of truth.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { validateDoc } from '../../functions/kb.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = new Set(process.argv.slice(2));
const DRY = args.has('--dry');
const FORCE = args.has('--force');
const REGION = 'europe-west1';

function envValue(name) {
  if (process.env[name]) return process.env[name];
  const file = path.join(root, '.env');
  if (!fs.existsSync(file)) return '';
  const line = fs.readFileSync(file, 'utf8').split(/\r?\n/).find((l) => l.startsWith(`${name}=`));
  return line ? line.slice(name.length + 1).trim() : '';
}

/**
 * An article file: front matter between --- lines (key: value, lists as [a, b]), then the text.
 *   ---
 *   id: sleep-regular-bedtime
 *   kind: article            # or study (then url: https://doi.org/..., citation, year, verified: true)
 *   title: Why a regular bedtime helps
 *   source: Vera team
 *   ---
 *   Text in plain paragraphs...
 */
export function parseArticle(file, raw) {
  const m = raw.replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`${file}: front matter missing`);
  const fm = {};
  for (const line of m[1].split('\n')) {
    const kv = line.replace(/\s+#.*$/, '').match(/^([a-z_]+):\s*(.*)$/);
    if (!kv) continue;
    let v = kv[2].trim();
    if (/^\[.*\]$/.test(v)) v = v.slice(1, -1).split(',').map((x) => x.trim()).filter(Boolean);
    else if (v === 'true' || v === 'false') v = v === 'true';
    else if (/^\d+$/.test(v)) v = Number(v);
    fm[kv[1]] = v;
  }
  const { id, kind = 'article', title, ...meta } = fm;
  return { id, kind, title, text: m[2].trim(), meta };
}

function loadDocs() {
  const core = JSON.parse(fs.readFileSync(path.join(root, 'knowledge', 'core.json'), 'utf8')).docs;
  const dir = path.join(root, 'knowledge', 'articles');
  const articles = fs.existsSync(dir)
    ? fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.md') && !f.startsWith('_'))
        .map((f) => parseArticle(f, fs.readFileSync(path.join(dir, f), 'utf8')))
    : [];
  return [...core, ...articles];
}

async function main() {
  const docs = loadDocs();
  const errors = docs.map(validateDoc).filter((v) => !v.ok).map((v) => v.error);
  const ids = docs.map((d) => d.id);
  const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (dupes.length) errors.push(`duplicate ids: ${[...new Set(dupes)].join(', ')}`);
  if (errors.length) {
    console.error(`Invalid documents:\n- ${errors.join('\n- ')}`);
    process.exit(1);
  }
  const kinds = docs.reduce((acc, d) => ({ ...acc, [d.kind]: (acc[d.kind] ?? 0) + 1 }), {});
  console.log(`${docs.length} documents valid`, kinds);
  if (DRY) return;

  const key = envValue('KB_ADMIN_KEY');
  if (!key) throw new Error('KB_ADMIN_KEY missing in .env');
  const project = JSON.parse(fs.readFileSync(path.join(root, 'google-services.json'), 'utf8')).project_info.project_id;
  const url = `https://${REGION}-${project}.cloudfunctions.net/kbUpsert`;
  console.log(`Uploading to ${project}`);

  const summary = {};
  const BATCH = 20;
  for (let i = 0; i < docs.length; i += BATCH) {
    const last = i + BATCH >= docs.length;
    const body = { docs: docs.slice(i, i + BATCH), force: FORCE, ...(last ? { keep: ids } : {}) };
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-kb-key': key }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok && res.status !== 207) throw new Error(`HTTP ${res.status}: ${JSON.stringify(json)}`);
    for (const r of Object.values(json.results ?? {})) summary[r] = (summary[r] ?? 0) + 1;
    if (json.errors?.length) console.error(json.errors.join('\n'));
    process.stdout.write(`  ${Math.min(i + BATCH, docs.length)}/${docs.length}\n`);
  }
  console.log('Done', summary);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
