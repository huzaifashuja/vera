jest.mock('@react-native-firebase/app', () => ({ getApp: jest.fn() }));
jest.mock('@react-native-firebase/auth', () => ({ getAuth: jest.fn() }));
jest.mock('@react-native-firebase/ai', () => ({ getAI: jest.fn(), getGenerativeModel: jest.fn(), GoogleAIBackend: jest.fn() }));
jest.mock('../../firebase/init', () => ({ getAppCheckInstance: () => null }));
jest.mock('../../config', () => ({ config: { firebaseConfigured: false, geminiModel: 'gemini-3.5-flash' } }));

import { cloudHistory } from '../engine/agent';
import { cloudModel, toDeclarations, toRnfbContents } from '../engine/cloudModel';
import type { Turn } from '../types';

describe('cloud model adapter', () => {
  test('parts get the RNFB type tags', () => {
    expect(
      toRnfbContents([
        { role: 'user', parts: [{ text: 'hi' }] },
        { role: 'model', parts: [{ functionCall: { name: 'get_usage', args: { range: 'today' } }, thoughtSignature: 'sig1' }] },
        { role: 'function', parts: [{ functionResponse: { name: 'get_usage', response: { ok: true } } }] },
      ]),
    ).toEqual([
      { role: 'user', parts: [{ type: 'text', text: 'hi' }] },
      // The signature goes back with its call (Gemini 3 requires it) and tool results use the user role.
      { role: 'model', parts: [{ type: 'functionCall', functionCall: { name: 'get_usage', args: { range: 'today' } }, thoughtSignature: 'sig1' }] },
      { role: 'user', parts: [{ type: 'functionResponse', functionResponse: { name: 'get_usage', response: { ok: true } } }] },
    ]);
  });

  test('tools without parameters leave parameters out', () => {
    const run = async () => ({ ok: true });
    const d = toDeclarations([
      { name: 'get_streak', description: 'streak', parameters: { type: 'object', properties: {} }, kind: 'read', run },
      { name: 'get_usage', description: 'usage', parameters: { type: 'object', properties: { range: { type: 'string', description: 'r' } } }, kind: 'read', run },
    ]);
    expect(d[0]).toEqual({ name: 'get_streak', description: 'streak' });
    expect(d[1].parameters).toBeDefined();
  });

  test('refuses to run without Firebase', async () => {
    await expect(cloudModel.generate({ system: '', contents: [], tools: [], timeoutMs: 1000 })).rejects.toThrow(/not configured/);
  });

  test('history for the cloud drops private exchanges and starts with the user', () => {
    const t = (role: 'user' | 'lumi', text: string, route?: Turn['route']): Turn => ({ id: text, role, text, ts: 1, route });
    expect(
      cloudHistory([t('lumi', 'opening', 'coach'), t('user', 'i feel sad'), t('lumi', 'kind', 'private'), t('user', 'my plan?'), t('lumi', 'here', 'coach')]),
    ).toEqual([
      { role: 'user', parts: [{ text: 'my plan?' }] },
      { role: 'model', parts: [{ text: 'here' }] },
    ]);
  });

  const turn = (role: 'user' | 'lumi', text: string, route: Turn['route']): Turn => ({ id: text, role, text, ts: 1, route });
  const planExchange = [
    { role: 'user', parts: [{ text: 'my plan?' }] },
    { role: 'model', parts: [{ text: 'here' }] },
  ];

  test('private turns do not use up the history window', () => {
    const coach = [turn('user', 'my plan?', 'coach'), turn('lumi', 'here', 'coach')];
    const quiet = Array.from({ length: 10 }, (_, i) => [turn('user', `sad ${i}`, 'private'), turn('lumi', `kind ${i}`, 'private')]).flat();
    expect(cloudHistory([...coach, ...quiet], 12)).toEqual(planExchange);
  });

  test('the window keeps the latest cloud turns and starts with the user', () => {
    const turns = ['a', 'b', 'c'].flatMap((x) => [turn('user', `q${x}`, 'coach'), turn('lumi', `r${x}`, 'coach')]);
    expect(cloudHistory(turns, 3)).toEqual([
      { role: 'user', parts: [{ text: 'qc' }] },
      { role: 'model', parts: [{ text: 'rc' }] },
    ]);
  });

  test('a private message is dropped even when another reply was saved in between', () => {
    const turns = [turn('user', 'i feel sad', 'private'), turn('user', 'my plan?', 'coach'), turn('lumi', 'here', 'coach'), turn('lumi', 'kind', 'private')];
    expect(cloudHistory(turns)).toEqual(planExchange);
  });
});
