jest.mock('@react-native-firebase/app', () => ({ getApp: jest.fn() }));
jest.mock('@react-native-firebase/remote-config', () => ({}));
jest.mock('../../config', () => ({ config: { firebaseConfigured: false, geminiModel: 'gemini-3.5-flash' } }));

import { overridesFrom } from '../remoteConfig';

describe('Remote Config overrides', () => {
  test('empty console keeps every .env default', () => {
    expect(overridesFrom({})).toEqual({});
    expect(overridesFrom({ nudge_max_per_day: '', nudges_enabled: '' })).toEqual({});
  });

  test('reads numbers, switches and the plan model', () => {
    expect(
      overridesFrom({
        nudges_enabled: 'false',
        nudge_max_per_day: '2',
        nudge_late_night_min: '10',
        model_frames: '1',
        nano_preview: 'true',
        gemini_model: 'gemini-3.5-flash-lite',
      }),
    ).toEqual({
      nudgesEnabled: false,
      nudgeMaxPerDay: 2,
      nudgeThresholds: { late_night: 10 },
      modelFrames: 1,
      nanoPreview: true,
      geminiModel: 'gemini-3.5-flash-lite',
    });
  });

  test('ignores bad or out-of-range values', () => {
    expect(
      overridesFrom({ nudge_max_per_day: 'lots', model_frames: '9', model_queue_max: '-1', gemini_model: 'gpt-x', nano_preview: 'maybe' }),
    ).toEqual({});
  });
});
