/**
 * Exports Lumi's built-in knowledge (src/agent/knowledge/research.ts and app.ts) as knowledge-base
 * documents for Firestore vector search: knowledge/core.json. Run it with jest so the app's
 * modules (config, i18n) load as they do in tests:
 *
 *   npm run kb:export
 *
 * Then upload with: node scripts/kb/upload.mjs  (docs/KNOWLEDGE.md).
 */
jest.mock('../../modules/accessibility-reader', () => ({ __esModule: true, default: {} }));
jest.mock('../../src/db/settings', () => ({ kvGet: jest.fn(), kvSet: jest.fn() }));

import * as fs from 'fs';
import * as path from 'path';

import { APP_GUIDE } from '../../src/agent/knowledge/app';
import { doiLink, RESEARCH, STRENGTH_WORDS } from '../../src/agent/knowledge/research';

type KbDoc = { id: string; kind: 'study' | 'app' | 'article'; title: string; text: string; embedText?: string; meta: Record<string, unknown> };

export function coreDocs(): KbDoc[] {
  const studies: KbDoc[] = RESEARCH.map((e) => {
    const [main, ...more] = e.sources;
    const text = [
      e.myth ? `A common claim: ${e.myth}` : null,
      e.finding,
      `${STRENGTH_WORDS[e.strength]} ${e.caveat}`,
      `In Vera: ${e.feature}`,
    ]
      .filter(Boolean)
      .join('\n\n');
    return {
      id: `study_${e.id}`,
      kind: 'study',
      title: e.myth ? `${main.short}: ${e.myth}` : `${main.short}: ${e.topics.join(', ').replace(/_/g, ' ')}`,
      text,
      embedText: [...e.phrases, ...e.keywords].join(', '),
      meta: {
        entry_id: e.id,
        source_id: main.id,
        finding: e.finding,
        strength: e.strength,
        strength_words: STRENGTH_WORDS[e.strength],
        caveat: e.caveat,
        citation: main.short,
        year: main.year,
        url: doiLink(main.doi),
        ...(more.length ? { also: more.map((s) => s.short) } : {}),
        vera_feature: e.feature,
        ...(e.myth ? { myth: e.myth } : {}),
        topics: [...e.topics],
        verified: true,
      },
    };
  });
  const app: KbDoc[] = APP_GUIDE.map((g) => ({
    id: `app_${g.id}`,
    kind: 'app',
    title: g.title,
    text: g.answer,
    embedText: [...g.phrases, ...g.keywords].join(', '),
    meta: { entry_id: g.id, where: g.where, topics: [...g.topics] },
  }));
  return [...studies, ...app];
}

test('export knowledge/core.json', () => {
  const docs = coreDocs();
  const out = path.join(__dirname, '..', '..', 'knowledge', 'core.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, `${JSON.stringify({ generatedFrom: 'src/agent/knowledge (research.ts, app.ts)', docs }, null, 2)}\n`);
  expect(docs.length).toBeGreaterThan(40);
  expect(new Set(docs.map((d) => d.id)).size).toBe(docs.length);
});
