// Lumi's coach model: cloud Gemini through Firebase AI Logic, with function calling.
//
// Cloud only, on purpose, and only for the coach route: the router keeps crisis and private
// messages on the phone, and the snapshot holds totals only, never captions or video text.
// App Check (src/firebase/init.ts) guards every call, as for the daily plan.
import { getApp } from '@react-native-firebase/app';
import { getAI, getGenerativeModel, GoogleAIBackend, type Content, type FunctionDeclaration, type Part } from '@react-native-firebase/ai';
import { getAuth } from '@react-native-firebase/auth';

import { config } from '../../config';
import { getAppCheckInstance } from '../../firebase/init';
import { modelChain, stopsChain, thinkingFor } from '../../plan/ai/models';
import type { ModelContent, ModelPort, ModelReply, ToolDef } from '../types';

const TEMPERATURE = 0.5;
/** Below this much time left, another model is not worth starting. */
const MIN_TRY_MS = 3_000;

/** ModelContent (the contract) to RNFB Content: RNFB parts carry a `type` tag, stripped on send. */
export function toRnfbContents(contents: ModelContent[]): Content[] {
  return contents.map((c) => ({
    // Gemini takes tool results in a user turn; it rejects a 'function' role.
    role: c.role === 'function' ? 'user' : c.role,
    parts: c.parts.map((p): Part => {
      if ('functionCall' in p) {
        return {
          type: 'functionCall',
          functionCall: { name: p.functionCall.name, args: p.functionCall.args },
          // Gemini 3 refuses tool turns whose calls come back without their signature.
          ...(p.thoughtSignature ? { thoughtSignature: p.thoughtSignature } : {}),
        } as Part;
      }
      if ('functionResponse' in p) return { type: 'functionResponse', functionResponse: { name: p.functionResponse.name, response: p.functionResponse.response } };
      return { type: 'text', text: p.text };
    }),
  }));
}

export function toDeclarations(tools: ToolDef[]): FunctionDeclaration[] {
  return tools.map((t) => {
    const hasParams = Object.keys(t.parameters?.properties ?? {}).length > 0;
    return {
      name: t.name,
      description: t.description,
      ...(hasParams ? { parameters: t.parameters as unknown as FunctionDeclaration['parameters'] } : {}),
    };
  });
}

async function callOnce(model: string, req: Parameters<ModelPort['generate']>[0], timeoutMs: number, think = true): Promise<ModelReply> {
  const ai = getAI(getApp(), {
    backend: new GoogleAIBackend(),
    appCheck: getAppCheckInstance() ?? undefined,
    auth: getAuth(),
  });
  const thinkingConfig = think ? thinkingFor(model) : undefined;
  const gm = getGenerativeModel(ai, {
    model,
    systemInstruction: req.system,
    ...(req.tools.length ? { tools: [{ functionDeclarations: toDeclarations(req.tools) }] } : {}),
    generationConfig: {
      temperature: TEMPERATURE,
      // Thinking counts against this, so it leaves room for a short answer after it.
      maxOutputTokens: 1024,
      ...(thinkingConfig ? { thinkingConfig: thinkingConfig as never } : {}),
    },
  });
  let result;
  try {
    result = await gm.generateContent({ contents: toRnfbContents(req.contents) }, { timeout: timeoutMs });
  } catch (e) {
    // The SDK fails while reading a reply that has no parts (a safety stop, a malformed call, all
    // tokens spent thinking). Say so plainly, so the caller retries instead of giving up.
    if (/reading 'some'|property 'some'/.test(String(e))) throw new Error('empty answer from Gemini');
    throw e;
  }
  // Read the calls from the raw parts, so each keeps its thought signature.
  const rawParts = (result.response.candidates?.[0]?.content?.parts ?? []) as {
    functionCall?: { name: string; args?: unknown };
    thoughtSignature?: string;
  }[];
  const calls = rawParts
    .filter((p) => p.functionCall?.name)
    .map((p) => ({
      name: p.functionCall!.name,
      args: p.functionCall!.args && typeof p.functionCall!.args === 'object' ? (p.functionCall!.args as Record<string, unknown>) : {},
      ...(p.thoughtSignature ? { thoughtSignature: p.thoughtSignature } : {}),
    }));
  let text: string | undefined;
  try {
    text = result.response.text() || undefined;
  } catch {
    text = undefined;
  }
  if (!calls.length && !text) throw new Error('empty answer from Gemini');
  return { text, calls: calls.length ? calls : undefined };
}

/**
 * The configured model, then the plan's backup chain (src/plan/ai/models.ts), all within the
 * caller's timeout. Errors that would fail every model the same way (App Check, keys) stop at once.
 */
export const cloudModel: ModelPort = {
  async generate(req) {
    if (!config.firebaseConfigured) throw new Error('Firebase is not configured in this build');
    const started = Date.now();
    let lastError: unknown = new Error('no model tried');
    const chain = modelChain(config.geminiModel);
    for (let i = 0; i < chain.length; i += 1) {
      const left = req.timeoutMs - (Date.now() - started);
      if (left < MIN_TRY_MS) break;
      // The first model may use most of the time; backups share what is left.
      const each = i === 0 ? Math.min(left, Math.max(MIN_TRY_MS, Math.round(req.timeoutMs * 0.6))) : left;
      try {
        try {
          return await callOnce(chain[i], req, each);
        } catch (e) {
          // An empty answer is usually a one-off: the same model again, without thinking, is fastest.
          const left2 = req.timeoutMs - (Date.now() - started);
          if (!/empty answer/.test(String(e)) || left2 < MIN_TRY_MS) throw e;
          console.warn(`[lumi] ${chain[i]} gave an empty answer, retrying without thinking`);
          return await callOnce(chain[i], req, Math.min(each, left2), false);
        }
      } catch (e) {
        lastError = e;
        // The error only: never the user's words.
        console.warn(`[lumi] ${chain[i]} failed: ${String(e).slice(0, 300)}`);
        if (stopsChain(String(e))) break;
      }
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  },
};
