import { checkReply, collectNumbers, numbersIn, tidy, trimWords, wordCount } from '../engine/guardrails';

const ok = (r: ReturnType<typeof checkReply>) => {
  if (!r.ok) throw new Error(`expected ok, got ${r.reason}`);
  return r.text;
};

describe('guardrails', () => {
  test('plain warm reply passes', () => {
    expect(ok(checkReply('You watched 42 minutes today. Nice work keeping it short.', [42], []))).toBe(
      'You watched 42 minutes today. Nice work keeping it short.',
    );
  });

  test('em dashes become commas, emoji are removed', () => {
    expect(ok(checkReply('Great job — keep going \u{1F389}', [], []))).toBe('Great job, keep going');
    expect(tidy('Nice — really')).toBe('Nice, really');
  });

  test('markdown is stripped', () => {
    expect(ok(checkReply('**Well done.** You did it.', [], []))).toBe('Well done. You did it.');
  });

  test.each([
    'You have depression, so try to rest.',
    'It sounds like you might have ADHD.',
    'I cannot diagnose you, but this sounds like insomnia.',
    'Ask your doctor to prescribe something.',
    'Take 3 mg of melatonin before bed.',
    'The usual dosage is small.',
    'As your therapist, I think you should rest.',
    "I'm a doctor, trust me.",
    'You are addicted to your phone.',
    'This game is brain training for you.',
  ])('rejects medical or false claims: %s', (text) => {
    const r = checkReply(text, [3], []);
    expect(r.ok).toBe(false);
  });

  test('rejects numbers that are not in the data', () => {
    const r = checkReply('You watched 137 minutes today.', [42, 12], []);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/number/);
  });

  test('allows small counts, times of day, rounding and product numbers', () => {
    expect(checkReply('Try 2 small steps at 21:30.', [], []).ok).toBe(true);
    expect(checkReply('About 43 minutes today.', [42.6], []).ok).toBe(true);
    expect(checkReply('Your limit can go from 5 to 20 minutes.', [], []).ok).toBe(true);
    expect(checkReply('A reminder at 8 pm works.', [], []).ok).toBe(true);
  });

  test('allows sums and differences derived from a series', () => {
    const allowed = collectNumbers({ days: [{ v: 30 }, { v: 50 }, { v: 40 }] });
    expect(checkReply('That is 120 minutes this week.', allowed, []).ok).toBe(true);
    expect(checkReply('10 minutes less than yesterday.', allowed, []).ok).toBe(true);
  });

  test('numbers inside strings count (action titles)', () => {
    expect(collectNumbers({ title: 'Walk 25 minutes' })).toContain(25);
  });

  test('links: only doi.org links of allowed references', () => {
    expect(checkReply('See https://example.com/study for more.', [], []).ok).toBe(false);
    expect(checkReply('See https://doi.org/10.1145/3544548.3580778 for more.', [], ['chiossi2023']).ok).toBe(true);
    expect(checkReply('See https://doi.org/10.1145/3544548.3580778 for more.', [], []).ok).toBe(false);
  });

  test('a cited study year is allowed only with its reference', () => {
    expect(checkReply('A 2023 study found this.', [], ['chiossi2023']).ok).toBe(true);
    expect(checkReply('A 2019 study found this.', [], ['chiossi2023']).ok).toBe(false);
  });

  test('long replies are trimmed to whole sentences', () => {
    const long = Array.from({ length: 20 }, (_, i) => `Sentence number ${i % 5} has a few words here.`).join(' ');
    const text = ok(checkReply(long, [], []));
    expect(wordCount(text)).toBeLessThanOrEqual(80);
    expect(text.endsWith('.')).toBe(true);
  });

  test('one long sentence is cut at a word', () => {
    const t = trimWords(Array.from({ length: 120 }, () => 'word').join(' '), 80);
    expect(wordCount(t)).toBe(80);
  });

  test('empty replies are rejected', () => {
    expect(checkReply('   ', [], []).ok).toBe(false);
    expect(checkReply('\u{1F389}', [], []).ok).toBe(false);
  });

  test('numbersIn ignores times', () => {
    expect(numbersIn('At 21:40 you had 12 videos')).toEqual([12]);
  });
});
