import type { ContentEvent, StoredItem } from '../../modules/accessibility-reader';

export type ParseInput = Pick<
  ContentEvent,
  'app' | 'ts' | 'texts' | 'ocrTexts' | 'frameOcrUsed' | 'behaviorHint'
>;

/** Stored items keep accessibility and OCR text apart; merge them like a live event. */
export function storedToParseInput(item: StoredItem): ParseInput {
  return {
    app: item.app,
    ts: new Date(item.startTs).toISOString(),
    texts: Array.from(new Set([...item.texts, ...item.ocrTexts])),
    ocrTexts: item.ocrTexts,
    frameOcrUsed: item.frameCount > 0 || item.ocrTexts.length > 0,
    behaviorHint: { scrollVelocity: item.scrollVelocity },
  };
}

/** Structured view of one ContentEvent (display only; derived on-device). */
export type ParsedEvent = {
  app: ContentEvent['app'];
  capturedAt: string;
  titleOrCaption: string | null;
  hashtags: string[];
  creator: string | null;
  script: string;
  ocrOverlayText: string[];
  sourceTier: 'a11y' | 'a11y+ocr';
  likes: string | null;
  comments: string | null;
  /** TikTok exposes unlabeled numbers; kept raw because the order is unconfirmed. */
  rawCounts: string[];
  durationSec: number | null;
  aiLabeled: boolean;
  scrollVelocity: string;
};

const ZERO_WIDTH = /[​-‏⁠﻿]/g;

const NOISE = new Set([
  'following', 'friends', 'for you', 'explore', 'inbox', 'me', 'creative home plus',
  'common iv content', 'see more', 'see translation', 'ai', 'live',
]);

const COUNT_RE = /^\d+(\.\d+)?\s?[KkMmBb]?$/;
const TIME_RE = /^\d{1,2}:\d{2}(\s?\d*)?$/;

function clean(s: string): string {
  return s.replace(ZERO_WIDTH, '').trim();
}

function isNoise(s: string): boolean {
  const t = s.toLowerCase();
  return (
    NOISE.has(t) ||
    COUNT_RE.test(s) ||
    TIME_RE.test(s) ||
    s.length < 3 ||
    t.startsWith('following friends')
  );
}

function detectScript(text: string): string {
  if (/[؀-ۿ]/.test(text)) return 'Arabic / Urdu';
  if (/[ऀ-ॿ]/.test(text)) return 'Devanagari (Hindi)';
  if (/[ঀ-৿]/.test(text)) return 'Bengali';
  if (/[A-Za-z]/.test(text)) return 'Latin';
  return 'unknown';
}

function parseDurationSec(texts: string[]): number | null {
  // e.g. "0 minutes 4 seconds of 2 minutes 59 seconds" -> total = 179
  for (const t of texts) {
    const m = t.match(/ of (?:(\d+) minutes?)?\s*(?:(\d+) seconds?)?$/);
    if (m && (m[1] || m[2])) {
      return Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0);
    }
  }
  return null;
}

export function parseEvent(event: ParseInput): ParsedEvent {
  const texts = event.texts.map(clean).filter(Boolean);
  let creator: string | null = null;
  let caption: string | null = null;
  let likes: string | null = null;
  let comments: string | null = null;
  const rawCounts: string[] = [];

  if (event.app === 'youtube') {
    const subIdx = texts.findIndex((t) => /^Subscribe to @/.test(t));
    const chan = texts.find((t) => /^Go to channel @/.test(t));
    if (chan) creator = chan.replace(/^Go to channel /, '');
    if (subIdx >= 0) {
      caption =
        texts.slice(subIdx + 1).find(
          (t) =>
            !/^\d{1,2} \w+ \d{4}$/.test(t) &&
            !/^\w+ \d{1,2}, \d{4}$/.test(t) &&
            !/^like this video/i.test(t) &&
            !/^AI:/.test(t)
        ) ?? null;
    }
    const likeText = texts.find((t) => /^like this video along with/i.test(t));
    const lm = likeText?.match(/along with (.+?) other people/i);
    likes = lm ? lm[1] : null;
    const cm = texts.map((t) => t.match(/^View ([\d,.]+\w*) comments?$/)).find(Boolean);
    comments = cm ? cm[1] : null;
  } else {
    // TikTok / Instagram layout: [creator, caption, "See more", ...]
    const moreIdx = texts.findIndex((t) => t.toLowerCase() === 'see more');
    if (moreIdx >= 2) {
      creator = texts[moreIdx - 2];
      caption = texts[moreIdx - 1];
    } else if (moreIdx === 1) {
      caption = texts[0];
    } else {
      caption = texts.find((t) => !isNoise(t)) ?? null;
    }
    for (const t of texts) if (COUNT_RE.test(t) && /[KkMm]|\./.test(t)) rawCounts.push(t);
    if (rawCounts.length >= 1) likes = rawCounts[0];
  }

  const hashtags = Array.from(
    new Set(
      texts
        .join(' ')
        .match(/#[^\s#…]+/g)
        ?.map((h) => h.replace(/[.,;:!?]+$/, '')) ?? []
    )
  ).filter((h) => h.length > 1);

  const known = [caption, creator].filter(Boolean).map((s) => (s as string).toLowerCase());
  const ocrOverlayText = event.ocrTexts
    .map(clean)
    .filter((t) => t.length >= 6 && !isNoise(t))
    .filter((t) => !known.some((k) => k.includes(t.toLowerCase().replace(/\.+$/, ''))));

  return {
    app: event.app,
    capturedAt: event.ts,
    titleOrCaption: caption,
    hashtags,
    creator,
    script: detectScript(caption ?? texts.join(' ')),
    ocrOverlayText,
    sourceTier: event.frameOcrUsed ? 'a11y+ocr' : 'a11y',
    likes,
    comments,
    rawCounts,
    durationSec: parseDurationSec(texts),
    aiLabeled: texts.some((t) => /^AI: Content was made with AI/.test(t)),
    scrollVelocity: event.behaviorHint?.scrollVelocity ?? 'unknown',
  };
}
