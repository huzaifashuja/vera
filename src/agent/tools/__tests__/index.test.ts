jest.mock('../../../../modules/accessibility-reader', () => ({ __esModule: true, default: {} }));
jest.mock('../../../db/actions', () => ({}));
jest.mock('../../../db/plans', () => ({}));
jest.mock('../../../db/streak', () => ({}));
jest.mock('../../../db/breaks', () => ({}));
jest.mock('../../../db/settings', () => ({}));
jest.mock('../../../sync', () => ({}));
jest.mock('../../../sync/actions', () => ({}));
jest.mock('../../../streak/notifications', () => ({}));

import { getTools, TOOL_NAMES } from '..';

describe('tool registry', () => {
  const tools = getTools();

  it('has every tool once, by the names in docs/AGENT.md', () => {
    expect(tools.map((t) => t.name)).toEqual([...TOOL_NAMES]);
    expect(new Set(TOOL_NAMES).size).toBe(TOOL_NAMES.length);
  });

  it('gives every write tool a describe, and read tools none', () => {
    const writes = tools.filter((t) => t.kind === 'write').map((t) => t.name);
    expect(writes).toEqual(['swap_action', 'mark_action_done', 'set_limit', 'set_reminder', 'snooze_checkins', 'remember', 'forget']);
    for (const t of tools) expect(typeof t.describe === 'function').toBe(t.kind === 'write');
  });

  it('declares valid schemas: required params exist, enums only on strings, no long dashes', () => {
    for (const t of tools) {
      expect(t.parameters.type).toBe('object');
      for (const r of t.parameters.required ?? []) expect(t.parameters.properties[r]).toBeDefined();
      for (const p of Object.values(t.parameters.properties)) {
        if (p.enum) expect(p.type).toBe('string');
        expect(p.description.length).toBeGreaterThan(0);
      }
      expect(t.description).not.toMatch(/[—–]/);
      expect(t.description.length).toBeLessThan(700);
    }
  });
});
