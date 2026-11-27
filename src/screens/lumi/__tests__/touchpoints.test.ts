import { AGENT_LIMITS } from '../../../agent/types';
import { t } from '../../../i18n';
import { scrollDirection, SCROLL_STEP, SCROLL_TOP } from '../../../ui/scrollSignal';
import { traceSummary } from '../present';
import { feedPrompt, insightsPrompt, parseLumiParams, todayContextLine, todaySuggestions, type TodayContext } from '../touchpoints';

const p = t.lumi.touch.prompts;
const ctx = (over: Partial<TodayContext> = {}): TodayContext => ({
  done: 0,
  total: 0,
  videoMinutes: null,
  streak: 0,
  paused: false,
  over: false,
  late: false,
  ...over,
});

describe('parseLumiParams', () => {
  it('reads route params and defaults', () => {
    expect(parseLumiParams(undefined)).toEqual({ entry: 'chat', prompt: null, focus: false });
    expect(parseLumiParams({ entry: 'today', prompt: 'How am I doing?', focus: true })).toEqual({
      entry: 'today',
      prompt: 'How am I doing?',
      focus: true,
    });
  });

  it('accepts deep-link strings and rejects unknown entries', () => {
    expect(parseLumiParams({ entry: 'nope', focus: '1' })).toEqual({ entry: 'chat', prompt: null, focus: true });
    expect(parseLumiParams({ focus: 'TRUE' }).focus).toBe(true);
    expect(parseLumiParams({ focus: 'no' }).focus).toBe(false);
    expect(parseLumiParams({ focus: 1 }).focus).toBe(false);
  });

  it('tidies the prompt, drops empty ones and cuts long ones', () => {
    expect(parseLumiParams({ prompt: '  hello \n  there ' }).prompt).toBe('hello there');
    expect(parseLumiParams({ prompt: '   ' }).prompt).toBeNull();
    expect(parseLumiParams({ prompt: 42 }).prompt).toBeNull();
    expect(parseLumiParams({ prompt: 'a'.repeat(AGENT_LIMITS.MAX_INPUT_CHARS + 50) }).prompt).toHaveLength(AGENT_LIMITS.MAX_INPUT_CHARS);
  });
});

describe('todayContextLine', () => {
  const c = t.lumi.touch.context;

  it('says nothing without readings', () => {
    expect(todayContextLine(ctx())).toBeNull();
  });

  it('joins the real numbers it has', () => {
    expect(todayContextLine(ctx({ done: 1, total: 3, videoMinutes: 42.4, streak: 5 }))).toBe(
      `${c.actionsLeft(2, 3)}. ${c.videoMinutes(42)}. ${c.streak(5)}.`,
    );
    expect(todayContextLine(ctx({ done: 3, total: 3 }))).toBe(`${c.allDone(3)}.`);
  });

  it('shows a measured zero but never a missing reading, and hides a paused streak', () => {
    expect(todayContextLine(ctx({ videoMinutes: 0 }))).toBe(`${c.videoMinutes(0)}.`);
    expect(todayContextLine(ctx({ videoMinutes: null, streak: 4, paused: true }))).toBeNull();
  });
});

describe('todaySuggestions', () => {
  it('always starts with how today is going and keeps two or three', () => {
    for (const c of [ctx(), ctx({ total: 3, done: 1 }), ctx({ over: true, paused: true, total: 2 }), ctx({ total: 2, done: 2, late: true })]) {
      const out = todaySuggestions(c);
      expect(out[0]).toBe(p.howToday);
      expect(out.length).toBeGreaterThanOrEqual(2);
      expect(out.length).toBeLessThanOrEqual(3);
      expect(new Set(out).size).toBe(out.length);
    }
  });

  it('fits the moment', () => {
    expect(todaySuggestions(ctx({ total: 3, done: 1 }))).toEqual([p.howToday, p.easier, p.scrolling]);
    expect(todaySuggestions(ctx({ total: 3, done: 1, over: true }))).toEqual([p.howToday, p.scrolling, p.easier]);
    expect(todaySuggestions(ctx({ paused: true }))).toContain(p.streakBack);
    expect(todaySuggestions(ctx({ total: 2, done: 2, late: true }))).toEqual([p.howToday, p.keepGoing, p.breakNow]);
  });
});

describe('insightsPrompt and feedPrompt', () => {
  it('asks about today when it is above the other days', () => {
    expect(insightsPrompt([10, 20, 30, 50])).toBe(p.todayHeavier);
    expect(insightsPrompt([40, 50, 20])).toBe(p.week);
    expect(insightsPrompt([0, 0, 0])).toBe(p.week);
    expect(insightsPrompt([])).toBe(p.week);
    expect(insightsPrompt([Number.NaN, 30])).toBe(p.week);
  });

  it('asks for help with a limit, or after passing it', () => {
    expect(feedPrompt(false)).toBe(p.limit);
    expect(feedPrompt(true)).toBe(p.overLimit);
  });
});

describe('traceSummary', () => {
  it('collapses labels into one line', () => {
    expect(traceSummary([])).toBeNull();
    expect(traceSummary(['Checked your week'])).toBe('Checked your week');
    expect(traceSummary(['Checked your week', "Checked today's plan"])).toBe("Checked your week and today's plan");
    expect(traceSummary(['Checked your week', 'Checked your streak', 'Picked a break'])).toBe(
      'Checked your week, your streak and picked a break',
    );
  });
});

describe('scrollDirection', () => {
  it('ignores small moves and always shows near the top', () => {
    expect(scrollDirection(200, 200 + SCROLL_STEP - 1)).toBeNull();
    expect(scrollDirection(200, 200 + SCROLL_STEP)).toBe('down');
    expect(scrollDirection(400, 300)).toBe('up');
    expect(scrollDirection(300, SCROLL_TOP)).toBe('up');
  });
});
