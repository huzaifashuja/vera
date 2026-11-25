// Dumps the exact coach request (system prompt + tool declarations) for live timing against
// Firebase AI Logic from a computer (scripts outside the repo). Runs only with DUMP_LUMI=<path>.
jest.mock('@react-native-firebase/app', () => ({ getApp: jest.fn() }));
jest.mock('@react-native-firebase/auth', () => ({ getAuth: jest.fn() }));
jest.mock('@react-native-firebase/ai', () => ({ getAI: jest.fn(), getGenerativeModel: jest.fn(), GoogleAIBackend: jest.fn() }));
jest.mock('../../../firebase/init', () => ({ getAppCheckInstance: () => null }));
jest.mock('../../../../modules/accessibility-reader', () => ({ __esModule: true, default: {} }));
jest.mock('../../../db/actions', () => ({}));
jest.mock('../../../db/plans', () => ({}));
jest.mock('../../../db/streak', () => ({}));
jest.mock('../../../db/breaks', () => ({}));
jest.mock('../../../db/settings', () => ({}));
jest.mock('../../../sync', () => ({}));
jest.mock('../../../sync/actions', () => ({}));
jest.mock('../../../streak/notifications', () => ({}));

import { writeFileSync } from 'node:fs';

import { buildSystemPrompt } from '../../engine/prompt';
import { toDeclarations } from '../../engine/cloudModel';
import { getTools } from '../../tools';
import type { UserSnapshot } from '../../types';

const out = process.env.DUMP_LUMI;
(out ? test : test.skip)('dump the coach request', () => {
  const snapshot: UserSnapshot = {
    localTime: '21:40', weekday: 'Wednesday', goals: ['sleep', 'screen_time'],
    streak: { current: 3, longest: 5, freezes: 1 },
    today: { planned: 3, done: 0, actions: [
      { id: 'a1', title: 'No short videos in the last 30 minutes', done: false },
      { id: 'a2', title: 'Set a wind-down alarm', done: false },
      { id: 'a3', title: 'Charge your phone across the room', done: false } ] },
    week: ['2026-11-19','2026-11-20','2026-11-21','2026-11-22','2026-11-23','2026-11-24','2026-11-25'].map((day, i) =>
      ({ day, videoMinutes: [64, 80, 52, 95, 71, 58, 40][i], videos: [120, 150, 98, 170, 130, 110, 75][i], brainrotMinutes: [20, 31, 15, 40, 26, 18, 12][i] })),
    limits: { brainrotSessionMin: 10, dailyVideos: 100, dailyScreenMin: 120 },
    memory: ['I work night shifts'],
  };
  const tools = getTools();
  const system = buildSystemPrompt({ snapshot, memory: snapshot.memory, entry: 'chat', tools });
  writeFileSync(out as string, JSON.stringify({ system, tools: toDeclarations(tools) }, null, 1));
});
