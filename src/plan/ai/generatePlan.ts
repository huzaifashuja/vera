// Today's plan, written by cloud Gemini through Firebase AI Logic.
//
// This used to be the generate-plan edge function. The planning logic moved here unchanged:
// progression.ts (adaptive difficulty), features.ts (feature engineering and the check-in
// recommendation), validate.ts (validation and baseline sanitising), guidelines.ts (the evidence
// layer) and prompt.ts (the prompt). Only the model call is new.
//
// Cloud only, on purpose: the plan needs only numeric daily totals and allowlisted setup answers,
// never what the user watched, and keeping it off the phone leaves Gemini Nano free for labelling
// videos (modules/accessibility-reader, NanoClassifier.kt), which never leaves the phone.
// App Check (src/firebase/init.ts) guards every call; the Gemini key stays inside Firebase.
import { getApp } from '@react-native-firebase/app';
import { getAI, getGenerativeModel, GoogleAIBackend, type GenerativeModel } from '@react-native-firebase/ai';
import { getAuth } from '@react-native-firebase/auth';

import { config } from '../../config';
import { getAppCheckInstance } from '../../firebase/init';
import { computeFeatures, recommendBrainrotLimit, type Aggregate } from './features';
import { sanitizeUsage } from './limits';
import { modelChain, stopsChain, thinkingFor, timeoutFor } from './models';
import { nextTargets, progression, sanitizeHistory, type PlanLoop } from './progression';
import { buildPrompt, RESPONSE_SCHEMA, SYSTEM } from './prompt';
import {
  BEHAVIORS,
  sanitizeBaseline,
  validatePlan,
  type Action,
  type Behavior,
  type Language,
  type Method,
  type Plan,
} from './validate';

export type { Plan } from './validate';

export interface PlanInput {
  day: string;
  goals: string[];
  baseline: unknown;
  previousDay: unknown;
  history: unknown;
  usage: unknown;
  language: Language;
  localTime?: string;
  weekday?: string;
  /** The last 14 daily_aggregates docs, newest first. */
  aggregates: Record<string, unknown>[];
  /** The last 3 plans before `day`, newest first. */
  recentPlans: { plan: unknown }[];
}

const FALLBACK_ACTIONS: Record<Behavior, Omit<Action, 'id' | 'behavior'>> = {
  movement: {
    title: 'Walk for 10 minutes after lunch',
    why: 'A short walk after a meal is an easy way to add movement.',
    minutes: 10,
    technique: 'Right after you finish eating, walk indoors or in the shade before you sit down again.',
    method: 'habit_stacking',
  },
  sleep: {
    title: 'Charge your phone outside the bedroom tonight',
    why: 'A calmer wind-down makes it easier to fall asleep.',
    minutes: 2,
    technique: 'Plug the charger in by the door before you start getting ready for bed.',
    method: 'environment_restructuring',
  },
  nutrition: {
    title: 'Drink a glass of water before your first scroll',
    why: 'Pairing water with a habit you already have keeps it simple.',
    minutes: 2,
    technique: 'Keep a glass next to where your phone charges and drink it before you unlock.',
    method: 'habit_stacking',
  },
  smoking: {
    title: 'Delay your next cigarette by 10 minutes',
    why: 'Waiting a little each time makes cravings easier to ride out.',
    minutes: 10,
    technique: 'When the urge starts, set a 10 minute timer and drink water until it ends.',
    method: 'graded_task',
  },
  screen_time: {
    title: 'Set a stopping point before opening a video app',
    why: 'Deciding the end before you start makes it easier to stop.',
    minutes: 2,
    technique: 'Before you tap the app, say how many videos or minutes you will watch.',
    method: 'implementation_intention',
  },
};

export function fallbackPlan(goals: string[], day: string): Plan {
  const wanted = BEHAVIORS.filter((b) => goals.includes(b));
  const behaviors = [...new Set<Behavior>([...wanted, 'movement', 'sleep', 'nutrition'])].slice(0, 5);
  return {
    actions: behaviors.map((b, i) => ({ id: `${day}:fallback-${b}:${i}`, behavior: b, ...FALLBACK_ACTIONS[b] })),
    note: 'Small steps count. Pick one and start whenever you are ready.',
  };
}

/** Titles (for repetition) and methods (for variety) from the last three plans. */
export function planContext(recent: { plan: unknown }[]): { titles: string[]; methods: Method[] } {
  const actions: Action[] = recent.flatMap((r) => (r.plan as Plan | null)?.actions ?? []);
  return {
    titles: actions.map((a) => a.title).slice(0, 15),
    methods: [...new Set(actions.map((a) => a.method))].filter((m): m is Method => typeof m === 'string'),
  };
}

/** One Firebase AI Logic model per Gemini name, cloud only (see the note at the top). */
function cloudModel(model: string): GenerativeModel {
  const ai = getAI(getApp(), {
    backend: new GoogleAIBackend(),
    appCheck: getAppCheckInstance() ?? undefined,
    auth: getAuth(),
  });
  const thinkingConfig = thinkingFor(model);
  return getGenerativeModel(ai, {
    model,
    systemInstruction: SYSTEM,
    generationConfig: {
      responseMimeType: 'application/json',
      // The same Gemini schema the edge function sent (prompt.ts).
      responseSchema: RESPONSE_SCHEMA as never,
      temperature: 0.6,
      ...(thinkingConfig ? { thinkingConfig: thinkingConfig as never } : {}),
    },
  });
}

async function callGemini(model: string, prompt: string, timeoutMs: number): Promise<unknown> {
  const result = await cloudModel(model).generateContent(prompt, { timeout: timeoutMs });
  return JSON.parse(result.response.text());
}

/** Never throws: a plan that Gemini could not write comes back as model 'fallback'. */
export async function generatePlan(input: PlanInput): Promise<{ plan: Plan; model: string }> {
  const { day } = input;
  const goals = input.goals.filter((g) => typeof g === 'string' && g.trim().length > 0);
  try {
    const baseline = sanitizeBaseline(input.baseline, day);
    const { previousDay, history } = sanitizeHistory(input.previousDay, input.history, day, BEHAVIORS);
    const loop: PlanLoop = {
      previousDay,
      history,
      progression: progression(previousDay, history),
      suggestedTargets: nextTargets(previousDay),
    };
    const usage = sanitizeUsage(input.usage);
    const features = computeFeatures(input.aggregates as unknown as Aggregate[], day);
    const brainrotRecommended = recommendBrainrotLimit(features, goals);
    const context = planContext(input.recentPlans);
    const prompt = buildPrompt({
      goals,
      language: input.language === 'ar' ? 'ar' : 'en',
      features,
      recentTitles: context.titles,
      recentMethods: context.methods,
      baseline,
      loop,
      brainrotRecommended,
      usage,
      localTime: input.localTime && /^\d{2}:\d{2}$/.test(input.localTime) ? input.localTime : undefined,
      weekday: input.weekday?.slice(0, 12),
    });

    const started = Date.now();
    for (const [i, model] of modelChain(config.geminiModel).entries()) {
      const timeoutMs = timeoutFor(i, Date.now() - started);
      if (timeoutMs == null) {
        console.warn(`[plan] out of time before ${model}`);
        break;
      }
      try {
        const plan = validatePlan(await callGemini(model, prompt, timeoutMs), day, brainrotRecommended, usage);
        if (plan) return { plan, model };
        console.warn(`[plan] invalid plan from ${model}`);
      } catch (err) {
        console.warn(`[plan] ${model} failed: ${String(err).slice(0, 200)}`);
        // A missing App Check token or a blocked project fails every model the same way.
        if (stopsChain(String(err))) break;
      }
    }
  } catch (err) {
    console.warn(`[plan] could not build the prompt: ${String(err).slice(0, 200)}`);
  }
  return { plan: fallbackPlan(goals, day), model: 'fallback' };
}
