import { AGENT_LIMITS, type MemoryFact, type MemoryStore, type ToolCard, type ToolDef, type ToolResult } from '../types';
import { fail, idArg, textArg, type Checked } from './args';

/**
 * What the user asked Lumi to remember. The engine owns the store (SQLite on the phone) and hands
 * it over with setMemoryStore; the tools only read, add and remove through it.
 */
let store: MemoryStore | null = null;

export function setMemoryStore(s: MemoryStore | null): void {
  store = s;
}

export const FACT_MIN = 3;
export const FACT_MAX = 160;

const NO_STORE = 'Memory is not available right now.';

const memoryCard = (facts: MemoryFact[]): ToolCard => ({ type: 'memory', facts: facts.map((f) => ({ id: f.id, text: f.text })) });

const norm = (s: string) => s.toLowerCase().replace(/[.!?\s]+$/g, '').trim();

export const getMemory: ToolDef = {
  name: 'get_memory',
  description:
    'What the user asked Lumi to remember, with ids (at most 20 facts). Use when the user asks what Lumi knows or remembers about them, or before forget to find the id.',
  parameters: { type: 'object', properties: {} },
  kind: 'read',
  async run(): Promise<ToolResult> {
    if (!store) return { ok: false, error: NO_STORE };
    const facts = await store.list();
    return {
      ok: true,
      data: { facts: facts.map((f) => ({ id: f.id, text: f.text })), max: AGENT_LIMITS.MAX_MEMORY },
      cards: [memoryCard(facts)],
    };
  },
};

async function checkRemember(args: Record<string, unknown>): Promise<Checked<string>> {
  if (!store) return fail(NO_STORE);
  const text = textArg(args, 'text', FACT_MIN, FACT_MAX);
  if (!text.ok) return text;
  const facts = await store.list();
  if (facts.some((f) => norm(f.text) === norm(text.value))) return fail('Lumi already remembers that.');
  if (facts.length >= AGENT_LIMITS.MAX_MEMORY) {
    return fail(`Memory is full (${AGENT_LIMITS.MAX_MEMORY} facts). Ask the user which one to forget first.`);
  }
  return { ok: true, value: text.value };
}

export const remember: ToolDef = {
  name: 'remember',
  description:
    'Save one short fact about the user, only when they ask Lumi to remember it (for example "remember that I work night shifts"). Write it in the second person or as the user said it, at most 160 characters. Never save health conditions, medication or anything about other people unless the user asked in those words. The user confirms first.',
  parameters: {
    type: 'object',
    properties: { text: { type: 'string', description: 'The fact, short, as the user would read it in Settings.' } },
    required: ['text'],
  },
  kind: 'write',
  async describe(args) {
    const c = await checkRemember(args);
    if (!c.ok) return c;
    return { ok: true, summary: `Remember: '${c.value}'` };
  },
  async run(args, ctx): Promise<ToolResult> {
    const c = await checkRemember(args);
    if (!c.ok || !store) return { ok: false, error: c.ok ? NO_STORE : c.error };
    const fact = await store.add(c.value);
    ctx.onDataChanged();
    const facts = await store.list();
    return { ok: true, data: { id: fact.id, text: fact.text, count: facts.length }, cards: [memoryCard(facts)] };
  },
};

async function checkForget(args: Record<string, unknown>): Promise<Checked<MemoryFact>> {
  if (!store) return fail(NO_STORE);
  const id = idArg(args, 'id');
  if (!id.ok) return id;
  const facts = await store.list();
  const fact = facts.find((f) => f.id === id.value);
  if (!fact) {
    const ids = facts.length ? facts.map((f) => `${f.id} (${f.text})`).join(', ') : 'none, nothing is remembered';
    return fail(`Unknown id "${id.value}". Remembered facts: ${ids}.`);
  }
  return { ok: true, value: fact };
}

export const forget: ToolDef = {
  name: 'forget',
  description: 'Delete one remembered fact when the user asks Lumi to forget it. Needs the id from get_memory. The user confirms first.',
  parameters: {
    type: 'object',
    properties: { id: { type: 'string', description: 'The fact id, from get_memory.' } },
    required: ['id'],
  },
  kind: 'write',
  async describe(args) {
    const c = await checkForget(args);
    if (!c.ok) return c;
    return { ok: true, summary: `Forget: '${c.value.text}'` };
  },
  async run(args, ctx): Promise<ToolResult> {
    const c = await checkForget(args);
    if (!c.ok || !store) return { ok: false, error: c.ok ? NO_STORE : c.error };
    await store.remove(c.value.id);
    ctx.onDataChanged();
    const facts = await store.list();
    return { ok: true, data: { forgot: c.value.id, count: facts.length }, cards: [memoryCard(facts)] };
  },
};
