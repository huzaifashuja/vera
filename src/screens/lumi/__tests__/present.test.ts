import type { Turn } from '../../../agent/types';
import { t } from '../../../i18n';
import {
  HEADER_GAP_MS,
  needsTimeHeader,
  parseEntry,
  quickReplies,
  scaleBars,
  startsGroup,
  traceLabel,
  traceLabels,
  viaBadge,
} from '../present';

const turn = (over: Partial<Turn>): Turn => ({ id: 'x', role: 'lumi', text: 'hi', ts: 0, ...over });

describe('traceLabel', () => {
  it('names usage checks by range', () => {
    expect(traceLabel({ tool: 'get_usage', args: { range: 'week' }, ok: true })).toBe(t.lumi.trace.usageWeek);
    expect(traceLabel({ tool: 'get_usage', args: { range: 'today' }, ok: true })).toBe(t.lumi.trace.usageToday);
    expect(traceLabel({ tool: 'get_usage', args: { range: 'two weeks' }, ok: true })).toBe(t.lumi.trace.usageTwoWeeks);
    expect(traceLabel({ tool: 'get_usage', args: {}, ok: true })).toBe(t.lumi.trace.usageWeek);
  });

  it('hides failed calls and has a fallback for unknown tools', () => {
    expect(traceLabel({ tool: 'get_streak', args: {}, ok: false })).toBeNull();
    expect(traceLabel({ tool: 'something_new', args: {}, ok: true })).toBe(t.lumi.trace.other);
  });

  it('dedupes labels in call order', () => {
    const labels = traceLabels([
      { tool: 'get_usage', args: { range: 'week' }, ok: true, ms: 3 },
      { tool: 'get_streak', args: {}, ok: true, ms: 1 },
      { tool: 'get_usage', args: { range: 'week' }, ok: true, ms: 2 },
    ]);
    expect(labels).toEqual([t.lumi.trace.usageWeek, t.lumi.trace.streak]);
  });
});

describe('viaBadge', () => {
  it('maps the model to the privacy line', () => {
    expect(viaBadge(turn({ via: 'nano' }))).toBe('phone');
    expect(viaBadge(turn({ via: 'cloud' }))).toBe('gemini');
    expect(viaBadge(turn({ via: 'rules', route: 'crisis' }))).toBe('phone');
    expect(viaBadge(turn({ via: 'rules', route: 'private' }))).toBe('phone');
    expect(viaBadge(turn({ via: 'rules', route: 'off_topic' }))).toBeNull();
    expect(viaBadge(turn({ role: 'user', via: 'cloud' }))).toBeNull();
  });
});

describe('grouping', () => {
  it('starts a group on a new speaker or a long pause', () => {
    const a = turn({ ts: 0 });
    expect(startsGroup(undefined, a)).toBe(true);
    expect(startsGroup(a, turn({ ts: 1000 }))).toBe(false);
    expect(startsGroup(a, turn({ role: 'user', ts: 1000 }))).toBe(true);
    expect(startsGroup(a, turn({ ts: 10 * 60_000 }))).toBe(true);
  });

  it('adds a time header after a long gap', () => {
    const a = turn({ ts: 0 });
    expect(needsTimeHeader(undefined, a)).toBe(true);
    expect(needsTimeHeader(a, turn({ ts: HEADER_GAP_MS - 1 }))).toBe(false);
    expect(needsTimeHeader(a, turn({ ts: HEADER_GAP_MS }))).toBe(true);
  });
});

describe('scaleBars', () => {
  it('fills the measured width and scales to the tallest', () => {
    const bars = scaleBars([10, 20, 0, 5], 100, 50, 4, 4);
    expect(bars).toHaveLength(4);
    const last = bars[3];
    expect(last.x + last.width).toBeCloseTo(100);
    expect(bars[1].height).toBe(50);
    expect(bars[1].y).toBe(0);
    expect(bars[0].height).toBe(25);
    expect(bars[2].height).toBe(0);
    // A small non-zero value still shows.
    expect(scaleBars([1, 1000], 100, 50)[0].height).toBe(4);
  });

  it('handles empty, unmeasured and all-zero charts', () => {
    expect(scaleBars([], 100, 50)).toEqual([]);
    expect(scaleBars([1, 2], 0, 50)).toEqual([]);
    expect(scaleBars([0, 0], 100, 50).every((b) => b.height === 0)).toBe(true);
    expect(scaleBars([Number.NaN, -3], 100, 50).every((b) => b.value === 0)).toBe(true);
  });
});

describe('quickReplies and parseEntry', () => {
  it('shows starters until the user speaks, then the latest offer', () => {
    const opening = turn({ suggestions: ['a'] });
    expect(quickReplies([opening], t.lumi.starters)).toEqual([...t.lumi.starters]);
    const user = turn({ id: 'u', role: 'user', ts: 1 });
    const reply = turn({ id: 'r', ts: 2, suggestions: ['one', ' ', 'two', 'three', 'four'] });
    expect(quickReplies([opening, user, reply], t.lumi.starters)).toEqual(['one', 'two', 'three']);
    expect(quickReplies([opening, user], t.lumi.starters)).toEqual([]);
  });

  it('accepts only known entries', () => {
    expect(parseEntry('checkin_brainrot')).toBe('checkin_brainrot');
    expect(parseEntry('nope')).toBe('chat');
    expect(parseEntry(undefined)).toBe('chat');
  });
});

describe('mergeTurns', () => {
  const { mergeTurns } = require('../present') as typeof import('../present');
  const lumi = (id: string, pending?: { id: string; state?: 'confirmed' | 'declined' }) =>
    ({ id, role: 'lumi', text: id, ts: 1, ...(pending ? { pending: { tool: 'set_limit', args: {}, summary: 's', ...pending } } : {}) }) as never;

  it('replaces a turn the engine returns again (a typed yes) instead of adding a copy', () => {
    const prev = [lumi('a', { id: 'p1' })];
    const out = mergeTurns(prev, [{ id: 'u1', role: 'user', text: 'yes', ts: 2 } as never, lumi('a', { id: 'p1', state: 'confirmed' }), lumi('b')]);
    expect(out.map((t: { id: string }) => t.id)).toEqual(['a', 'u1', 'b']);
    expect((out[0] as { pending: { state: string } }).pending.state).toBe('confirmed');
  });

  it('a new open change closes the older open one on screen', () => {
    const out = mergeTurns([lumi('a', { id: 'p1' })], [lumi('b', { id: 'p2' })]);
    expect((out[0] as { pending: { state: string } }).pending.state).toBe('declined');
    expect((out[1] as { pending: { state?: string } }).pending.state).toBeUndefined();
  });
});
