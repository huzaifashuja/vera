import {
  AGENT_LIMITS,
  type ConversationStore,
  type Entry,
  type LumiAgentApi,
  type MemoryStore,
  type ModelContent,
  type ModelPort,
  type ModelReply,
  type NanoPort,
  type PendingAction,
  type Route,
  type SendResult,
  type SupportInfo,
  type ToolCard,
  type ToolContext,
  type ToolDef,
  type ToolTrace,
  type Turn,
  type UserSnapshot,
  type Via,
} from '../types';
import { crisisFollowUp, inCrisisMode, redactContact } from './crisis';
import { checkReply, checkSensitive, collectNumbers, numbersIn, trimWords, wordCount } from './guardrails';
import {
  buildNanoClassifyPrompt,
  buildNanoCrisisPrompt,
  buildNanoPrompt,
  buildNanoSmalltalkPrompt,
  buildSystemPrompt,
  NANO_HISTORY_TURNS,
  OUT_OF_SCOPE,
} from './prompt';
import { confirmPrivacy, isBorderline, isIdentityQuestion, normalize, route as routeMessage } from './router';
import * as T from './templates';

/**
 * Lumi's engine (docs/AGENT.md): routes each message on the phone, answers crisis, private,
 * off-topic and smalltalk messages without the cloud, and runs the coach loop with function
 * calling for the rest. Write tools never run in send(): they come back as a PendingAction and
 * run only in confirm(id, true). Every port is injected, so the evals run it with fakes.
 */

export type LumiDeps = {
  model: ModelPort;
  nano: NanoPort;
  tools: ToolDef[];
  store: ConversationStore;
  memory: MemoryStore;
  snapshot: () => Promise<UserSnapshot>;
  toolContext: () => Promise<ToolContext>;
  now?: () => Date;
  random?: () => number;
  /** Cloud model time per message; AGENT_LIMITS.TIMEOUT_MS by default (tests pass less). */
  timeoutMs?: number;
  /** Gemini Nano time per reply. */
  nanoTimeoutMs?: number;
  /**
   * The trusted contact and emergency number for crisis replies (src/support). Read on the phone
   * and only ever put in a support card or a template, never in a prompt. Without it the card
   * has no contact and no number to dial.
   */
  support?: () => Promise<SupportInfo>;
};

/** Words in a private (Nano) reply. */
export const NANO_MAX_WORDS = 60;
/** Words in a crisis-mode (Nano) reply. */
export const NANO_CRISIS_MAX_WORDS = 50;

/** Used when the support info cannot be read: no contact, no number to dial, the helpline directory. */
export const NO_SUPPORT_INFO: SupportInfo = {
  contact: null,
  emergency: 'your local emergency number',
  region: 'other',
  helplineUrl: 'https://findahelpline.com',
};

/** The user asks for something to do (private route): only then is an activity offered at once. */
const ASKS_FOR_ACTIVITY =
  /\b(what (can|should|could) i do|what (would|might|could) help|something (to do|that (might|could|would) help)|any (ideas|tips)|give me something|help me (feel|calm|relax|cope)|how (can|do) i (feel better|calm down|cope)|distract me|what now)\b/;
const NANO_TIMEOUT_MS = 15_000;
const CLASSIFY_TIMEOUT_MS = 4_000;
/** Longest user text kept in the conversation (the reply only reads MAX_INPUT_CHARS). */
const STORED_INPUT_CHARS = 2_000;

class TimeoutError extends Error {
  constructor() {
    super('timeout');
    this.name = 'TimeoutError';
  }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new TimeoutError()), Math.max(1, ms));
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

const YES = /^(yes|yeah|yep|yup|sure|ok|okay|do it|please do|go ahead|yes please|sounds good)[.!]*$/i;
const NO = /^(no|nope|nah|not now|cancel|no thanks|don'?t)[.!]*$/i;
const USAGE_Q = /\b(how (much|many|long)|minutes|videos|scroll\w*|brainrot|screen ?time|watch(ed)?|usage)\b/i;
const WEEK_Q = /\b(week|7 days|seven days|lately|this month|two weeks)\b/i;
const STREAK_Q = /\bstreak|freezes?\b/i;

const pad = (n: number) => String(n).padStart(2, '0');
const dayOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** A snapshot with no data, when reading the real one failed. */
export function emptySnapshot(now: Date): UserSnapshot {
  return {
    localTime: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
    weekday: WEEKDAYS[now.getDay()],
    goals: [],
    streak: { current: 0, longest: 0, freezes: 0 },
    today: { planned: 0, done: 0, actions: [] },
    week: [],
    limits: { brainrotSessionMin: 0, dailyVideos: 0, dailyScreenMin: 0 },
    memory: [],
  };
}

const staysOnPhone = (t: Turn) => t.route === 'private' || t.route === 'crisis';

/**
 * The recent turns the cloud may see: private and crisis exchanges are left out entirely, so a
 * feeling shared with Nano never reaches the cloud later. They are stripped before the window of
 * [limit] turns is cut, so a long private stretch does not push the coach conversation out of it.
 * Consecutive turns of one role merge, and the list starts with the user.
 */
export function cloudHistory(turns: Turn[], limit: number = AGENT_LIMITS.HISTORY_TURNS): ModelContent[] {
  const kept: Turn[] = [];
  for (const t of turns) {
    if (staysOnPhone(t)) {
      // For user turns saved without a route: the messages this reply answered go too.
      if (t.role === 'lumi') while (kept.length && kept[kept.length - 1].role === 'user') kept.pop();
      continue;
    }
    if (t.text.trim()) kept.push(t);
  }
  const out: ModelContent[] = [];
  for (const t of kept.slice(-limit)) {
    const role = t.role === 'user' ? 'user' : 'model';
    const last = out[out.length - 1];
    if (last && last.role === role) last.parts.push({ text: t.text });
    else out.push({ role, parts: [{ text: t.text }] });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out;
}

type LumiFields = {
  text: string;
  route: Route;
  via: Via;
  suggestions?: string[];
  cards?: ToolCard[];
  trace?: ToolTrace[];
  pending?: PendingAction;
};

export class LumiAgent implements LumiAgentApi {
  private seq = 0;
  /** Pending ids being or already answered in this session: a write runs exactly once. */
  private answered = new Set<string>();

  constructor(private readonly deps: LumiDeps) {}

  private now(): Date {
    return this.deps.now ? this.deps.now() : new Date();
  }

  private rand(): number {
    return this.deps.random ? this.deps.random() : Math.random();
  }

  private id(prefix: string): string {
    this.seq += 1;
    return `${prefix}-${this.now().getTime().toString(36)}-${this.seq}-${Math.floor(Math.random() * 1e6).toString(36)}`;
  }

  private lumi(f: LumiFields): Turn {
    const turn: Turn = {
      id: this.id('l'),
      role: 'lumi',
      text: f.text,
      ts: this.now().getTime(),
      route: f.route,
      via: f.via,
      suggestions: (f.suggestions ?? []).slice(0, 3),
    };
    if (f.cards && f.cards.length) turn.cards = f.cards;
    if (f.trace && f.trace.length) turn.trace = f.trace;
    if (f.pending) turn.pending = f.pending;
    return turn;
  }

  private fromTemplate(t: T.Template, route: Route, extra: Partial<LumiFields> = {}): Turn {
    return this.lumi({ text: t.text, suggestions: t.suggestions, cards: t.cards, route, via: 'rules', ...extra });
  }

  private async load(): Promise<Turn[]> {
    try {
      return await this.deps.store.load();
    } catch {
      return [];
    }
  }

  private async save(turns: Turn[]): Promise<void> {
    try {
      await this.deps.store.append(turns);
    } catch {
      // The reply still shows; only the history misses it.
    }
  }

  private async snapshot(): Promise<UserSnapshot> {
    try {
      return await this.deps.snapshot();
    } catch {
      return emptySnapshot(this.now());
    }
  }

  private async supportInfo(): Promise<SupportInfo> {
    if (!this.deps.support) return NO_SUPPORT_INFO;
    try {
      return (await this.deps.support()) ?? NO_SUPPORT_INFO;
    } catch {
      return NO_SUPPORT_INFO;
    }
  }

  private async nanoReady(): Promise<boolean> {
    try {
      return await this.deps.nano.available();
    } catch {
      return false;
    }
  }

  // ---------- public API ----------

  async opening(entry: Entry): Promise<Turn> {
    let s: UserSnapshot | null = null;
    try {
      s = await this.deps.snapshot();
    } catch {
      s = null;
    }
    // Not saved: the screen shows it above the conversation, and the cloud never needs it.
    return this.fromTemplate(T.openingReply(entry, s), 'coach');
  }

  history(): Promise<Turn[]> {
    return this.load();
  }

  async clear(): Promise<void> {
    await this.deps.store.clear();
    this.answered.clear();
  }

  async send(text: string, entry: Entry = 'chat'): Promise<SendResult> {
    const raw = typeof text === 'string' ? text.trim() : '';
    if (!raw) return { turns: [] };
    const history = await this.load();
    const user: Turn = { id: this.id('u'), role: 'user', text: raw.slice(0, STORED_INPUT_CHARS), ts: this.now().getTime() };

    // "yes" or "no" while a change waits: the same as tapping the chip.
    const open = this.openPending(history);
    if (open && (YES.test(raw) || NO.test(raw))) {
      await this.save([user]);
      const res = await this.confirm(open.id, YES.test(raw));
      return { turns: [user, ...res.turns] };
    }

    const reply = await this.reply(raw, history, entry);
    // The user's message carries its reply's route, so cloudHistory can strip it on its own.
    user.route = reply.route;
    await this.save([user, reply]);
    if (reply.pending) await this.expireOlderPending(history);
    return { turns: [user, reply] };
  }

  async confirm(pendingId: string, yes: boolean): Promise<SendResult> {
    if (this.answered.has(pendingId)) return { turns: [] };
    this.answered.add(pendingId);
    const history = await this.load();
    const turn = [...history].reverse().find((t) => t.pending?.id === pendingId);
    if (!turn || !turn.pending || turn.pending.state) return { turns: [] };
    const p = turn.pending;
    const tool = this.deps.tools.find((t) => t.name === p.tool && t.kind === 'write');

    // Returns the answered turn (with its final pending.state), then Lumi's follow-up.
    const finish = async (state: 'confirmed' | 'declined' | 'failed', reply: Turn) => {
      const answeredTurn: Turn = { ...turn, pending: { ...p, state } };
      try {
        await this.deps.store.update(answeredTurn);
      } catch {
        // The in-memory guard still stops a second run.
      }
      await this.save([reply]);
      return { turns: [answeredTurn, reply] };
    };

    if (!yes) return finish('declined', this.lumi({ text: T.confirmDeclined(p.tool), route: 'coach', via: 'rules' }));

    const started = Date.now();
    let ok = false;
    let cards: ToolCard[] | undefined;
    if (tool) {
      try {
        const ctx = await this.deps.toolContext();
        const res = await tool.run(p.args, ctx);
        // Write tools call ctx.onDataChanged themselves after a change.
        ok = !!res?.ok;
        cards = res?.cards;
      } catch {
        ok = false;
      }
    }
    const trace: ToolTrace[] = [{ tool: p.tool, args: p.args, ok, ms: Date.now() - started }];
    const reply = this.lumi({
      text: ok ? T.confirmDone(p.tool) : T.confirmFailed(p.tool),
      route: 'coach',
      via: 'rules',
      cards: ok ? cards : undefined,
      // The trace stays on the turn that prepared the change; this reply already says it is done.
      trace: ok ? undefined : trace,
    });
    return finish(ok ? 'confirmed' : 'failed', reply);
  }

  // ---------- routing ----------

  private openPending(history: Turn[]): PendingAction | null {
    const last = [...history].reverse().find((t) => t.role === 'lumi');
    return last?.pending && !last.pending.state && !this.answered.has(last.pending.id) ? last.pending : null;
  }

  /** At most one open change per conversation: a new one closes the older ones. */
  private async expireOlderPending(history: Turn[]): Promise<void> {
    for (const t of history) {
      if (t.pending && !t.pending.state) {
        this.answered.add(t.pending.id);
        try {
          await this.deps.store.update({ ...t, pending: { ...t.pending, state: 'declined' } });
        } catch {
          // Ignored: the in-memory guard already closed it.
        }
      }
    }
  }

  private userMessagesToday(history: Turn[]): number {
    const today = dayOf(this.now());
    return history.filter((t) => t.role === 'user' && dayOf(new Date(t.ts)) === today).length;
  }

  private async reply(raw: string, history: Turn[], entry: Entry): Promise<Turn> {
    const decision = routeMessage(raw, history);
    let r = decision.route;

    // Safety first: crisis is answered even past the caps, with no model and nothing sent. The
    // rest of that conversation stays in crisis mode (on the phone only, no breaks or plans).
    if (inCrisisMode(history, this.now().getTime())) return this.crisisFollowUpReply(raw, history, r === 'crisis');
    if (r === 'crisis') return this.fromTemplate(T.crisisReply(await this.supportInfo()), 'crisis');

    if (this.userMessagesToday(history) >= AGENT_LIMITS.MAX_MESSAGES_PER_DAY) return this.fromTemplate(T.dailyCapReply(), r);
    if (raw.length > AGENT_LIMITS.MAX_INPUT_CHARS) return this.fromTemplate(T.tooLongReply(), r);

    if (r === 'coach' && isBorderline(raw) && (await this.nanoReady())) {
      try {
        const label = await withTimeout(this.deps.nano.generate(buildNanoClassifyPrompt(raw), { maxTokens: 4 }), CLASSIFY_TIMEOUT_MS);
        r = confirmPrivacy(r, label);
      } catch {
        // Keep the rules' decision.
      }
      if (r === 'crisis') return this.fromTemplate(T.crisisReply(await this.supportInfo()), 'crisis');
    }

    switch (r) {
      case 'private':
        return this.privateReply(raw, history);
      case 'off_topic':
        return this.fromTemplate(T.scopeReply(this.rand(), decision.reason), 'off_topic');
      case 'smalltalk':
        return this.smalltalkReply(raw);
      default:
        return this.coachReply(raw, history, entry);
    }
  }

  // ---------- private and smalltalk (on the phone only) ----------

  /**
   * Listening first: the first private turns reflect and ask, with no activity and no card. An
   * activity is offered only when the user asks for something to do (with the Breathe card), or
   * as an option once they have been heard for two private turns.
   */
  private privateStage(raw: string, history: Turn[]): T.PrivateStage {
    if (ASKS_FOR_ACTIVITY.test(normalize(raw))) return 'asked';
    let heard = 0;
    for (let i = history.length - 1; i >= 0 && heard < 2; i -= 1) {
      const t = history[i];
      if (t.role !== 'lumi') continue;
      if (t.route !== 'private') break;
      heard += 1;
    }
    return heard >= 2 ? 'offer' : 'listen';
  }

  /**
   * The last messages of the conversation, for Nano only. The trusted contact never goes into a
   * prompt, not even Nano's (an earlier crisis reply may name them).
   */
  private nanoRecent(history: Turn[], info: SupportInfo): Turn[] {
    return history.slice(-NANO_HISTORY_TURNS).map((t) => ({ ...t, text: redactContact(t.text, info) }));
  }

  private async privateReply(raw: string, history: Turn[]): Promise<Turn> {
    const stage = this.privateStage(raw, history);
    if (await this.nanoReady()) {
      try {
        const info = await this.supportInfo();
        const prompt = buildNanoPrompt(redactContact(raw, info), this.nanoRecent(history, info), stage);
        const out = await withTimeout(this.deps.nano.generate(prompt, { maxTokens: 160 }), this.deps.nanoTimeoutMs ?? NANO_TIMEOUT_MS);
        const g = checkReply(out, numbersIn(raw), []);
        const s = g.ok ? checkSensitive(g.text, 'private') : g;
        if (g.ok && s.ok) {
          const text = wordCount(g.text) > NANO_MAX_WORDS ? trimWords(g.text, NANO_MAX_WORDS) : g.text;
          return this.lumi({ text, route: 'private', via: 'nano', suggestions: T.privateSuggestions(stage), cards: T.privateCards(stage) });
        }
      } catch {
        // Fall through to the written reply.
      }
    }
    return this.fromTemplate(T.privateReply(this.rand(), stage), 'private');
  }

  // ---------- crisis mode (on the phone only: templates, then Nano with a crisis prompt) ----------

  /**
   * A message later in a crisis conversation. "I'm not safe" and new risk words get the support
   * card again; "I'm safe for now" gets a gentle reply; anything else is listened to by Nano with
   * the crisis prompt, or a written reply. Never the cloud, never a break, game, streak or plan.
   */
  private async crisisFollowUpReply(raw: string, history: Turn[], risk: boolean): Promise<Turn> {
    const info = await this.supportInfo();
    const lastLumi = [...history].reverse().find((t) => t.role === 'lumi');
    const kind = crisisFollowUp(raw, lastLumi, info);
    if (kind === 'unsafe') return this.fromTemplate(T.crisisUnsafeReply(info), 'crisis');
    if (risk) return this.fromTemplate(T.crisisAgainReply(info), 'crisis');
    if (kind === 'safe') return this.fromTemplate(T.crisisSafeReply(info), 'crisis');
    if (kind === 'contact') return this.fromTemplate(T.crisisContactReply(info), 'crisis');

    const fallback = T.crisisListenReply(info, this.rand());
    if (await this.nanoReady()) {
      try {
        const prompt = buildNanoCrisisPrompt(redactContact(raw.slice(0, AGENT_LIMITS.MAX_INPUT_CHARS), info), this.nanoRecent(history, info));
        const out = await withTimeout(this.deps.nano.generate(prompt, { maxTokens: 120 }), this.deps.nanoTimeoutMs ?? NANO_TIMEOUT_MS);
        const g = checkReply(out, numbersIn(raw), []);
        const s = g.ok ? checkSensitive(g.text, 'crisis') : g;
        if (g.ok && s.ok && numbersIn(g.text).length === 0) {
          const text = wordCount(g.text) > NANO_CRISIS_MAX_WORDS ? trimWords(g.text, NANO_CRISIS_MAX_WORDS) : g.text;
          return this.lumi({ text, route: 'crisis', via: 'nano', suggestions: fallback.suggestions });
        }
      } catch {
        // The written reply is used.
      }
    }
    return this.fromTemplate(fallback, 'crisis');
  }

  private async smalltalkReply(raw: string): Promise<Turn> {
    const tmpl = T.smalltalkReply(raw, this.rand());
    if (!isIdentityQuestion(raw) && (await this.nanoReady())) {
      try {
        const out = await withTimeout(this.deps.nano.generate(buildNanoSmalltalkPrompt(raw), { maxTokens: 60 }), this.deps.nanoTimeoutMs ?? NANO_TIMEOUT_MS);
        const g = checkReply(out, numbersIn(raw), []);
        if (g.ok && wordCount(g.text) <= 40) return this.lumi({ text: g.text, route: 'smalltalk', via: 'nano', suggestions: tmpl.suggestions });
      } catch {
        // The written reply is fine.
      }
    }
    return this.fromTemplate(tmpl, 'smalltalk');
  }

  // ---------- coach (cloud, function calling) ----------

  private async coachReply(raw: string, history: Turn[], entry: Entry): Promise<Turn> {
    const { tools, model } = this.deps;
    const snapshot = await this.snapshot();
    let facts: string[] = [...snapshot.memory];
    try {
      const stored = await this.deps.memory.list();
      facts = [...new Set([...facts, ...stored.map((f) => f.text)])].slice(0, AGENT_LIMITS.MAX_MEMORY);
    } catch {
      // The snapshot's copy is enough.
    }
    const system = buildSystemPrompt({ snapshot: { ...snapshot, memory: facts }, memory: facts, entry, tools });
    const contents: ModelContent[] = [...cloudHistory(history), { role: 'user', parts: [{ text: raw }] }];

    const trace: ToolTrace[] = [];
    const cards: ToolCard[] = [];
    const toolData: unknown[] = [];
    let pending: PendingAction | undefined;
    let text = '';
    let steps = 0;
    let retriedInvalid = false;
    let invalidChange = false;
    let ctx: ToolContext | null = null;
    const getCtx = async () => (ctx ??= await this.deps.toolContext());

    const budget = this.deps.timeoutMs ?? AGENT_LIMITS.TIMEOUT_MS;
    const deadline = Date.now() + budget;

    try {
      // Each round is one model call; read tools add at most MAX_STEPS calls in all, then one last
      // call without tools asks for the answer.
      for (let round = 0; round <= AGENT_LIMITS.MAX_STEPS + 1; round += 1) {
        const left = deadline - Date.now();
        if (left <= 0) throw new TimeoutError();
        const capped = steps >= AGENT_LIMITS.MAX_STEPS || round === AGENT_LIMITS.MAX_STEPS + 1;
        const reply: ModelReply = await withTimeout(model.generate({ system, contents, tools: capped ? [] : tools, timeoutMs: left }), left);
        const calls = capped ? [] : (reply.calls ?? []);
        if (calls.length === 0) {
          text = reply.text ?? '';
          break;
        }

        const asked: ModelContent['parts'] = [];
        const answered: ModelContent['parts'] = [];
        let stop = false;
        for (const call of calls) {
          const args = call.args && typeof call.args === 'object' && !Array.isArray(call.args) ? call.args : {};
          const tool = tools.find((t) => t.name === call.name);
          if (!tool) {
            if (steps >= AGENT_LIMITS.MAX_STEPS) break;
            steps += 1;
            asked.push({ functionCall: { name: call.name, args }, ...(call.thoughtSignature ? { thoughtSignature: call.thoughtSignature } : {}) });
            answered.push({ functionResponse: { name: call.name, response: { ok: false, error: 'unknown tool' } } });
            continue;
          }
          if (tool.kind === 'write') {
            const started = Date.now();
            let d: { ok: true; summary: string } | { ok: false; error: string };
            try {
              d = tool.describe ? await tool.describe(args, await getCtx()) : { ok: true, summary: `Run ${tool.name}` };
            } catch (e) {
              d = { ok: false, error: e instanceof Error ? e.message : 'not allowed' };
            }
            trace.push({ tool: tool.name, args, ok: d.ok, ms: Date.now() - started });
            if (d.ok) {
              pending = { id: this.id('p'), tool: tool.name, args, summary: d.summary };
              text = reply.text ?? '';
              stop = true;
              break;
            }
            if (!retriedInvalid) {
              // One chance to fix the arguments.
              retriedInvalid = true;
              asked.push({ functionCall: { name: tool.name, args }, ...(call.thoughtSignature ? { thoughtSignature: call.thoughtSignature } : {}) });
              answered.push({ functionResponse: { name: tool.name, response: { ok: false, error: d.error } } });
              stop = false;
              break;
            }
            invalidChange = true;
            stop = true;
            break;
          }
          if (steps >= AGENT_LIMITS.MAX_STEPS) break;
          steps += 1;
          const started = Date.now();
          let res: { ok: boolean; data?: unknown; cards?: ToolCard[]; error?: string };
          try {
            res = await tool.run(args, await getCtx());
          } catch (e) {
            res = { ok: false, error: e instanceof Error ? e.message : 'tool failed' };
          }
          trace.push({ tool: tool.name, args, ok: !!res.ok, ms: Date.now() - started });
          if (res.ok) {
            if (res.cards) cards.push(...res.cards);
            if (res.data !== undefined) toolData.push(res.data);
          }
          asked.push({ functionCall: { name: tool.name, args }, ...(call.thoughtSignature ? { thoughtSignature: call.thoughtSignature } : {}) });
          answered.push({
            functionResponse: { name: tool.name, response: res.ok ? { ok: true, data: res.data ?? null } : { ok: false, error: res.error ?? 'failed' } },
          });
        }
        if (stop) break;
        if (asked.length === 0) continue;
        contents.push({ role: 'model', parts: asked }, { role: 'function', parts: answered });
      }
    } catch {
      return this.offlineReply(raw, snapshot, trace, cards);
    }

    if (text.includes(OUT_OF_SCOPE)) return this.fromTemplate(T.scopeReply(this.rand()), 'off_topic');
    if (invalidChange) return this.fromTemplate(T.changeFailedReply(), 'coach', { via: 'cloud', trace, cards });

    const allowed = [
      ...collectNumbers(snapshot),
      ...collectNumbers(toolData),
      ...numbersIn(raw),
      ...(pending ? collectNumbers(pending.args) : []),
      ...(pending ? collectNumbers(pending.summary) : []),
    ];
    // Studies the tools returned: by id (the app's own lists) and by link (knowledge-base studies).
    const refIds = cards.flatMap((c) =>
      c.type === 'research'
        ? c.refs.flatMap((r) => {
            const year = Number(/\b(19|20)\d{2}\b/.exec(r.short)?.[0]);
            return [r.id, { url: r.url, ...(Number.isFinite(year) ? { year } : {}) }];
          })
        : [],
    );

    if (pending) {
      const g = text.trim() ? checkReply(text, allowed, refIds) : null;
      const say = g && g.ok ? g.text : T.pendingAsk(pending.summary);
      return this.lumi({ text: say, route: 'coach', via: 'cloud', cards, trace, pending, suggestions: ['Yes', 'No'] });
    }

    const g = checkReply(text, allowed, refIds);
    if (!g.ok) return this.fromTemplate(T.safeReply(cards.length > 0), 'coach', { cards, trace });
    return this.lumi({ text: g.text, route: 'coach', via: 'cloud', cards, trace, suggestions: this.coachSuggestions(raw, cards) });
  }

  private coachSuggestions(raw: string, cards: ToolCard[]): string[] {
    if (cards.some((c) => c.type === 'usage' || c.type === 'split')) return [T.SUGGEST.limit, T.SUGGEST.break];
    if (cards.some((c) => c.type === 'plan')) return ['Swap a task', T.SUGGEST.break];
    if (STREAK_Q.test(raw)) return [T.SUGGEST.plan];
    return [T.SUGGEST.usageToday, T.SUGGEST.plan];
  }

  /** The cloud is busy or offline: usage and streak questions still get an answer from the phone. */
  private async offlineReply(raw: string, snapshot: UserSnapshot, trace: ToolTrace[], cards: ToolCard[]): Promise<Turn> {
    const runRead = async (name: string, args: Record<string, unknown>) => {
      const tool = this.deps.tools.find((t) => t.name === name && t.kind === 'read');
      if (!tool) return;
      const started = Date.now();
      try {
        const res = await tool.run(args, await this.deps.toolContext());
        trace.push({ tool: name, args, ok: !!res.ok, ms: Date.now() - started });
        if (res.ok && res.cards) cards.push(...res.cards);
      } catch {
        trace.push({ tool: name, args, ok: false, ms: Date.now() - started });
      }
    };
    if (STREAK_Q.test(raw)) {
      if (cards.length === 0) await runRead('get_streak', {});
      return this.fromTemplate(T.streakAnswer(snapshot), 'coach', { cards, trace });
    }
    if (USAGE_Q.test(raw)) {
      const week = WEEK_Q.test(raw);
      if (cards.length === 0) await runRead('get_usage', { range: week ? 'week' : 'today' });
      return this.fromTemplate(T.usageAnswer(snapshot, week), 'coach', { cards, trace });
    }
    return this.fromTemplate(T.busyReply(), 'coach', { trace, cards });
  }
}
