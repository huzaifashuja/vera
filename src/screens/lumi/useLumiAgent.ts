import { useEffect, useMemo, useRef } from 'react';

import { getLumiAgent } from '../../agent';
import type { LumiAgentApi, ToolContext } from '../../agent/types';
import { navigationRef } from '../../navigation/types';
import { useApp } from '../../state/AppState';

/**
 * The agent for a screen, built once. Its ToolContext is read fresh on every tool call from the
 * latest AppState (settings, update, bumpData) and the root navigator, so a write tool always sees
 * the settings as they are now, not as they were when the chat opened.
 */
export function useLumiAgent(): LumiAgentApi {
  const app = useApp();
  const latest = useRef(app);
  useEffect(() => {
    latest.current = app;
  }, [app]);

  return useMemo(() => {
    const provider = async (): Promise<ToolContext> => {
      const a = latest.current;
      return {
        now: new Date(),
        settings: a.settings,
        onDataChanged: () => latest.current.bumpData(),
        updateSetting: (key, value) => latest.current.update(key, value),
        navigate: (route, params) => {
          if (!navigationRef.isReady()) return false;
          if (route === 'Break') {
            const p = (params ?? {}) as Record<string, unknown>;
            if (typeof p.id !== 'string') return false;
            navigationRef.navigate('Break', { id: p.id as never, trigger: (p.trigger as never) ?? 'lumi' });
          } else {
            navigationRef.navigate('Breaks', { trigger: ((params ?? {}) as { trigger?: never }).trigger ?? 'lumi' });
          }
          return true;
        },
      };
    };
    return getLumiAgent(provider);
  }, []);
}
