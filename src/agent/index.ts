/**
 * Lumi, wired for the app. The UI calls:
 *
 *   getLumiAgent(toolContextProvider): LumiAgentApi
 *     One shared agent for the whole app (a stable singleton). The provider is called fresh for
 *     every message, so it always sees the current settings; the latest provider passed wins.
 *     The snapshot is built from the provider's settings (engine/context.ts).
 *   getLumiMemory(): MemoryStore
 *     Settings > What Lumi remembers (list() and remove(id)).
 *   createLumiAgent(deps?): a new agent with any port replaced (tests, previews).
 *   clearLumiData(): empties the conversation and memory. Log out and delete account already do
 *     this through clearAllData (src/db/index.ts).
 *
 * Behaviour the screen relies on: opening(entry) returns a turn that is not saved to history;
 * send() returns [userTurn, ...lumiTurns]; confirm() returns the answered turn (with its final
 * pending.state) and then Lumi's follow-up.
 */
import { buildSnapshot } from './engine/context';
import { cloudModel } from './engine/cloudModel';
import { LumiAgent, type LumiDeps } from './engine/agent';
import { conversationStore, memoryStore } from './engine/store';
import { setKbSearch } from './knowledge/cloud';
import { firebaseKbSearch } from './knowledge/cloudSearch';
import { nanoPort } from './nanoPort';
import { supportInfo } from '../support/contact';
import { getTools, setMemoryStore } from './tools';
import type { LumiAgentApi, MemoryStore, ToolContext } from './types';

export { clearLumiData } from './engine/store';
export { LumiAgent } from './engine/agent';
export type { LumiDeps } from './engine/agent';
export * from './types';

export type ToolContextProvider = () => Promise<ToolContext>;

const noContext: ToolContextProvider = () => Promise.reject(new Error('Lumi has no tool context yet'));

export function createLumiAgent(deps: Partial<LumiDeps> = {}): LumiAgent {
  setMemoryStore(deps.memory ?? memoryStore);
  const toolContext = deps.toolContext ?? noContext;
  return new LumiAgent({
    model: cloudModel,
    nano: nanoPort,
    tools: getTools(),
    store: conversationStore,
    memory: memoryStore,
    toolContext,
    snapshot: async () => {
      const ctx = await toolContext();
      return buildSnapshot(ctx.settings, ctx.now);
    },
    // The trusted contact and emergency number, for crisis replies only (phone only, never a prompt).
    support: supportInfo,
    ...deps,
  });
}

let singleton: LumiAgent | null = null;
let provider: ToolContextProvider = noContext;

export function getLumiAgent(toolContextProvider: ToolContextProvider): LumiAgentApi {
  provider = toolContextProvider;
  if (!singleton) {
    // The app's knowledge base on Firebase (Firestore vector search); tests use createLumiAgent
    // without it, so they never touch the network.
    setKbSearch(firebaseKbSearch);
    singleton = createLumiAgent({ toolContext: () => provider() });
  }
  return singleton;
}

export function getLumiMemory(): MemoryStore {
  return memoryStore;
}
