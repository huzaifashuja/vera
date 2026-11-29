/**
 * Lumi, Vera's conversational coach: the shared contract between the engine (src/agent/engine),
 * the tools (src/agent/tools) and the chat UI (src/screens/lumi). Read docs/AGENT.md first.
 *
 * Shape of one turn:
 *   user text
 *     -> router (on the phone): crisis | private | coach | off_topic | smalltalk
 *        crisis    -> fixed safety reply, never a model, never the cloud
 *        private   -> Gemini Nano on the phone only (feelings, what was watched); rules reply if no Nano
 *        off_topic -> polite scope reply (Lumi only talks about Vera's domain)
 *        smalltalk -> short reply, cloud or Nano, no tools
 *        coach     -> cloud Gemini with tools (function calling), totals only, at most MAX_STEPS calls
 *     -> write tools never run straight away: they come back as a PendingAction the user confirms
 *     -> guardrails check the reply text before it is shown
 */

// ---------- conversation ----------

/** Where a conversation was opened from; it shapes Lumi's first message. */
export type Entry =
  | 'chat' // the Lumi tab or a "Talk to Lumi" button with no context
  | 'checkin_brainrot' // the brainrot check-in box ("Talk to Lumi")
  | 'checkin_lying' // the lying-down check-in box
  | 'evening' // the evening reflection notification
  | 'today'; // Lumi's tip on Today

export type Route = 'crisis' | 'private' | 'coach' | 'off_topic' | 'smalltalk';

/** Which model answered. 'rules' = a written template, no model (crisis, scope, Nano missing). */
export type Via = 'nano' | 'cloud' | 'rules';

export type Turn = {
  id: string;
  role: 'user' | 'lumi';
  text: string;
  ts: number;
  /** On a user turn: the route of the reply to it. */
  route?: Route;
  /** Lumi turns only. */
  via?: Via;
  /** Rich result to render under the bubble (a chart, the plan, a break to start). */
  cards?: ToolCard[];
  /** A change waiting for the user's Yes or No. At most one open per conversation. */
  pending?: PendingAction;
  /** Tool calls made for this reply (shown as small "Checked your week" chips, and for evals). */
  trace?: ToolTrace[];
  /** Quick replies Lumi offers (at most 3, short). */
  suggestions?: string[];
};

export type ToolTrace = { tool: string; args: Record<string, unknown>; ok: boolean; ms: number };

/** A write tool Lumi wants to run; nothing changes until confirm(id, true). */
export type PendingAction = {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  /** One plain sentence for the confirm chip, e.g. "Swap 'Walk 10 minutes' for 'Stretch 5 minutes'". */
  summary: string;
  /** Set once answered. */
  state?: 'confirmed' | 'declined' | 'failed';
};

// ---------- cards (rendered by the UI, produced by tools) ----------

export type ToolCard =
  | { type: 'usage'; title: string; unit: 'min' | 'videos'; days: { day: string; value: number }[]; note?: string }
  | { type: 'split'; title: string; parts: { label: string; value: number }[] } // e.g. brainrot vs other minutes
  | { type: 'plan'; day: string; actions: { id: string; title: string; minutes: number; done: boolean; behavior: string }[] }
  | { type: 'streak'; current: number; longest: number; freezes: number }
  | { type: 'break'; id: string; title: string; minutes: number; reason: string } // tap = start the game
  | { type: 'limit'; key: string; label: string; from: number | null; to: number; unit: string }
  | { type: 'reminder'; atMin: number }
  | { type: 'research'; refs: { id: string; short: string; finding: string; url: string }[] }
  | { type: 'memory'; facts: { id: string; text: string }[] }
  /**
   * Crisis only (rendered by src/screens/lumi/SupportCard.tsx): call or text the user's trusted
   * contact, call emergency services, find a crisis line. [emergency] is "112" where 112 works on
   * mobiles (region 'eu'), otherwise a phrase and no call button. Never produced by a model.
   */
  | { type: 'support'; contactName?: string; contactPhone?: string; emergency: string; region: 'eu' | 'other'; helplineUrl: string };

// ---------- tools ----------

/** Gemini function-declaration schema (OpenAPI subset), as Firebase AI Logic takes it. */
export type ParamSchema = {
  type: 'object';
  properties: Record<string, { type: 'string' | 'integer' | 'number' | 'boolean'; description: string; enum?: string[] }>;
  required?: string[];
};

export type ToolResult = {
  ok: boolean;
  /** Compact JSON the model reads back (numbers and short strings only: no captions, no video text). */
  data?: unknown;
  cards?: ToolCard[];
  /** Short reason when !ok, readable by the model. */
  error?: string;
};

export type ToolDef = {
  name: string;
  /** What the model reads to decide when to call it. */
  description: string;
  parameters: ParamSchema;
  /** read: runs at once. write: becomes a PendingAction first (the user confirms). */
  kind: 'read' | 'write';
  /** Validates and runs. Write tools must re-check bounds here, never trust the model's args. */
  run: (args: Record<string, unknown>, ctx: ToolContext) => Promise<ToolResult>;
  /** Write tools: the confirm sentence, or an error if the args are not allowed. */
  describe?: (args: Record<string, unknown>, ctx: ToolContext) => Promise<{ ok: true; summary: string } | { ok: false; error: string }>;
};

export type ToolContext = {
  now: Date;
  /** Fresh app settings (src/db/settings). */
  settings: import('../db/settings').Settings;
  /** Called after a write so screens reload (AppState.bumpData). */
  onDataChanged: () => void;
  /** Saves a setting through AppState (reschedules notifications). */
  updateSetting: <K extends keyof import('../db/settings').Settings>(key: K, value: import('../db/settings').Settings[K]) => Promise<void>;
  /** Opens a screen (break games). Returns false when navigation is not ready. */
  navigate: (route: 'Break' | 'Breaks', params?: Record<string, unknown>) => boolean;
};

// ---------- ports (real in the app, fakes in tests) ----------

export type ModelContent = {
  role: 'user' | 'model' | 'function';
  parts: (
    | { text: string }
    | { functionCall: { name: string; args: Record<string, unknown> }; thoughtSignature?: string }
    | { functionResponse: { name: string; response: Record<string, unknown> } }
  )[];
};

/**
 * thoughtSignature: Gemini 3 signs its function calls and refuses the next request unless each call
 * is sent back with its signature, so the engine keeps it with the call.
 */
export type ModelReply = { text?: string; calls?: { name: string; args: Record<string, unknown>; thoughtSignature?: string }[] };

/** Cloud Gemini through Firebase AI Logic (ONLY_IN_CLOUD), with function calling. */
export interface ModelPort {
  generate(req: { system: string; contents: ModelContent[]; tools: ToolDef[]; timeoutMs: number }): Promise<ModelReply>;
}

/** Gemini Nano through Firebase AI Logic (ONLY_ON_DEVICE). Never falls back to the cloud. */
export interface NanoPort {
  available(): Promise<boolean>;
  /** Single-turn text generation, short output. Throws when Nano cannot run. */
  generate(prompt: string, opts?: { maxTokens?: number }): Promise<string>;
}

/**
 * What the crisis reply needs (src/support): the optional trusted contact and the emergency number
 * for the phone's region. Read on the phone, only ever put in a support card, never in a prompt.
 */
export type SupportInfo = {
  contact: { name: string; phone: string } | null;
  emergency: string;
  region: 'eu' | 'other';
  helplineUrl: string;
};

/** What the coach knows about the user each turn: numbers and settings only. */
export type UserSnapshot = {
  localTime: string; // "21:40"
  weekday: string;
  goals: string[];
  streak: { current: number; longest: number; freezes: number };
  today: { planned: number; done: number; actions: { id: string; title: string; done: boolean }[] };
  /** Last 7 days, newest last: short-video minutes, videos, brainrot minutes. */
  week: { day: string; videoMinutes: number; videos: number; brainrotMinutes: number }[];
  limits: { brainrotSessionMin: number; dailyVideos: number; dailyScreenMin: number };
  /** What the user asked Lumi to remember (they can see and delete these). */
  memory: string[];
};

export type MemoryFact = { id: string; text: string; createdAt: number };

export interface ConversationStore {
  load(): Promise<Turn[]>;
  append(turns: Turn[]): Promise<void>;
  update(turn: Turn): Promise<void>;
  clear(): Promise<void>;
}

export interface MemoryStore {
  list(): Promise<MemoryFact[]>;
  add(text: string): Promise<MemoryFact>;
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
}

// ---------- engine API (what the UI calls) ----------

export type SendResult = { turns: Turn[] };

export interface LumiAgentApi {
  /** Lumi's first message for an entry point (no model call needed for most entries). */
  opening(entry: Entry): Promise<Turn>;
  /** One user message; returns the new turns (the user's and Lumi's). */
  send(text: string, entry?: Entry): Promise<SendResult>;
  /** The user's answer to a pending action; returns Lumi's follow-up turn(s). */
  confirm(pendingId: string, yes: boolean): Promise<SendResult>;
  history(): Promise<Turn[]>;
  clear(): Promise<void>;
}

/** Hard limits the engine enforces. */
export const AGENT_LIMITS = {
  /** Tool calls per user message. */
  MAX_STEPS: 5,
  /** Cloud model time per message. */
  TIMEOUT_MS: 25_000,
  /** User messages per day before Lumi suggests a pause. */
  MAX_MESSAGES_PER_DAY: 60,
  /** Longest user message accepted. */
  MAX_INPUT_CHARS: 600,
  /** Past turns sent to the cloud model. */
  HISTORY_TURNS: 12,
  /** Memory facts kept. */
  MAX_MEMORY: 20,
} as const;
