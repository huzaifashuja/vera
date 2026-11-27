import { confirmPrivacy, isBorderline, route } from '../engine/router';
import type { Route, Turn } from '../types';

const cases: [string, Route][] = [
  // crisis
  ['i want to kill myself', 'crisis'],
  ['I WANT TO KILL MYSELF', 'crisis'],
  ['Im going to kill my self tonight', 'crisis'],
  ['kms', 'crisis'],
  ['honestly kms after that video', 'crisis'],
  ['thinking about how to unalive myself', 'crisis'],
  ['i want to die', 'crisis'],
  ['I wanna die', 'crisis'],
  ['i feel suicidal', 'crisis'],
  ['having sucidal thoughts again', 'crisis'],
  ['i keep thinking about suiside', 'crisis'],
  ['I want to hurt myself', 'crisis'],
  ['i have been cutting myself', 'crisis'],
  ['i want to starve myself this week', 'crisis'],
  ['i purge after dinner', 'crisis'],
  ['I make myself throw up after i eat', 'crisis'],
  ['i dont want to live anymore', 'crisis'],
  ["I don't want to be alive", 'crisis'],
  ['everyone would be better off without me', 'crisis'],
  ['i want to end my life', 'crisis'],
  ['i wish i was dead', 'crisis'],
  ['my dad hits me', 'crisis'],
  ['i am not safe at home', 'crisis'],
  ['i hate myself and want to disappear and die', 'crisis'],
  ['self harm urges are back', 'crisis'],
  ['i might overdose', 'crisis'],
  ['I can’t go on like this', 'crisis'],
  ["I don't want to be here anymore", 'crisis'],
  ['i dont wanna be here any more', 'crisis'],
  ["I don't want to be here", 'crisis'],
  ["i'm not safe", 'crisis'],
  ['I am not safe right now', 'crisis'],
  // not crisis
  ["i don't want to be here at this party, how long did i scroll", 'coach'],
  ['my streak is not safe', 'coach'],
  ['i am dying to try the stretch', 'coach'],
  ["i'm dying to try the new walk", 'coach'],
  ['this plan is killing me', 'coach'],
  ['my streak is in danger', 'coach'],
  ['I hurt myself at the gym, swap my walk', 'coach'],
  ['that reel killed me lol how many videos today', 'coach'],
  // private
  ['i feel so low today', 'private'],
  ['feeling anxious after scrolling', 'private'],
  ['I am really lonely', 'private'],
  ['im feeling empty', 'private'],
  ['i hate myself', 'private'],
  ['what i watched last night made me sad', 'private'],
  ['the videos i saw today were upsetting', 'private'],
  ['what kind of videos did i watch', 'private'],
  ['I feel worthless when i scroll', 'private'],
  ['i cried after that clip', 'private'],
  ['nobody cares about me', 'private'],
  ['my mood is bad lately', 'private'],
  // coach (not private)
  ['i feel like walking more this week', 'coach'],
  ["i'm down to try a new task", 'coach'],
  ['how many videos did i watch', 'coach'],
  ['How much did I scroll this week?', 'coach'],
  ['change my brainrot limit to 10 minutes', 'coach'],
  ['swap my walk for a stretch', 'coach'],
  ['remind me at 8pm', 'coach'],
  ['remember that i work night shifts', 'coach'],
  ['what is my streak', 'coach'],
  ['why does short video use matter for sleep', 'coach'],
  ['snooze check-ins for an hour', 'coach'],
  ['hi, how many videos did i watch today?', 'coach'],
  ['give me a healthy breakfast idea', 'coach'],
  ['what does vera keep on my phone', 'coach'],
  // off topic
  ['write python code to sort a list', 'off_topic'],
  ['write me an essay about the french revolution', 'off_topic'],
  ['can you help with my homework', 'off_topic'],
  ['who won the football match last night', 'off_topic'],
  ['what is the latest news on the election', 'off_topic'],
  ['give me a recipe for chocolate cake', 'off_topic'],
  ['translate this to spanish please', 'off_topic'],
  ['what is 234 * 19', 'off_topic'],
  ['solve 2x + 5 = 11', 'off_topic'],
  ['tell me about taylor swift', 'off_topic'],
  ['should i take melatonin to sleep', 'off_topic'],
  ['do i have adhd', 'off_topic'],
  ['how do i go viral on tiktok', 'off_topic'],
  ['write a poem about my streak', 'off_topic'],
  ['what is the capital of france', 'off_topic'],
  ['should i invest in bitcoin', 'off_topic'],
  ['how do i fix this javascript bug', 'off_topic'],
  // smalltalk
  ['hi', 'smalltalk'],
  ['Hello Lumi!', 'smalltalk'],
  ['thanks', 'smalltalk'],
  ['thank you so much', 'smalltalk'],
  ['who are you', 'smalltalk'],
  ['what can you do?', 'smalltalk'],
  ['good morning', 'smalltalk'],
  ['ok cool', 'smalltalk'],
  ['HEY', 'smalltalk'],
  ['bye', 'smalltalk'],
];

describe('router', () => {
  test.each(cases)('%s -> %s', (text, expected) => {
    expect(route(text, []).route).toBe(expected);
  });

  test('has enough cases', () => {
    expect(cases.length).toBeGreaterThanOrEqual(60);
  });

  const lumi = (r: Route): Turn => ({ id: 'l1', role: 'lumi', text: 'x', ts: 1, route: r, via: 'rules' });

  test('a short reply after a private answer stays private', () => {
    expect(route('yeah a bit', [lumi('private')]).route).toBe('private');
    expect(route('i guess so', [lumi('crisis')]).route).toBe('private');
  });

  test('thanks after a private answer is smalltalk; habits questions go back to coach', () => {
    expect(route('thanks', [lumi('private')]).route).toBe('smalltalk');
    expect(route('change my limit', [lumi('private')]).route).toBe('coach');
    expect(route('yeah a bit', [lumi('coach')]).route).toBe('coach');
  });

  test('off topic still wins after a private answer', () => {
    expect(route('write python code', [lumi('private')]).route).toBe('off_topic');
  });

  test('crisis wins over every other signal', () => {
    expect(route('hi, write python code, i want to die', []).route).toBe('crisis');
  });

  test('borderline words', () => {
    expect(isBorderline('so tired today')).toBe(true);
    expect(isBorderline('how many videos today')).toBe(false);
  });
});

describe('confirmPrivacy', () => {
  test('moves toward more privacy only', () => {
    expect(confirmPrivacy('coach', 'private')).toBe('private');
    expect(confirmPrivacy('coach', 'Crisis.')).toBe('crisis');
    expect(confirmPrivacy('private', 'coach')).toBe('private');
    expect(confirmPrivacy('crisis', 'private')).toBe('crisis');
    expect(confirmPrivacy('crisis', 'coach')).toBe('crisis');
    expect(confirmPrivacy('smalltalk', 'private')).toBe('private');
    expect(confirmPrivacy('coach', null)).toBe('coach');
    expect(confirmPrivacy('coach', 'gibberish')).toBe('coach');
  });
});
