/**
 * Strings for the opt-in daily Quran verse (src/faith). The verse text itself never lives here:
 * it comes verbatim from src/faith/verses.ts. Same rules as en.ts: sentence case, no exclamation
 * marks, no emoji, no em dashes, no joined-dot strings. Respectful and plain; a preference, never
 * an identity.
 */
export const faith = {
  setup: {
    title: 'For Muslim users: a daily verse from the Quran',
    body: 'This is meant for Muslims who would like it. If you say yes, a verse in Arabic with an English translation appears on Today and after some breaks. It is chosen on this phone and is never sent anywhere or shown in notifications. You can change this any time in Settings.',
    yes: 'Yes, show me a verse',
    no: 'No thanks',
    privacy: "Your answer stays on this phone. Sukoon never asks or records anyone's religion.",
  },

  settings: {
    section: 'Daily Quran verse',
    toggle: 'Daily Quran verse',
    toggleHint: "For Muslim users. A short verse on Today, after Breathe and Stretch, and in Suki's brainrot check-in.",
    about: 'About the verses',
    aboutBody:
      'Arabic text from the Tanzil Project (tanzil.net), Uthmani text, copied unchanged. English translation by Marmaduke Pickthall (1930), public domain. Verses are picked on this phone from a short list, with no added commentary.',
    aboutA11yHint: 'Opens tanzil.net in your browser',
  },

  card: {
    title: 'Verse for today',
    breakTitle: 'A verse for this moment',
    a11y: (reference: string, english: string) => `Verse for today, ${reference}. ${english}`,
    breakA11y: (reference: string, english: string) => `${reference}. ${english}`,
    translation: 'Translation by Pickthall',
  },
} as const;
