/**
 * Strings for the opt-in daily Quran verse (src/faith). The verse text itself never lives here:
 * it comes verbatim from src/faith/verses.ts. Same rules as en.ts: sentence case, no exclamation
 * marks, no emoji, no em dashes, no joined-dot strings. Respectful and plain; a preference, never
 * an identity.
 */
export const faith = {
  setup: {
    title: 'For Muslim users: a daily verse from the Quran',
    body: 'This is meant for Muslims who would like it. If you say yes, a verse in Arabic with an English translation appears on Today and after some breaks. Each verse is picked on this phone and never shown in notifications. You can change this any time in Settings.',
    yes: 'Yes, show me a verse',
    no: 'No thanks',
    privacy:
      'Your answer is saved to your account only so another phone knows whether to show verses. It is used for nothing else, never sent to the plan writer and shared with no one. Sukoon never asks about anyone\'s religion.',
  },

  settings: {
    section: 'Daily Quran verse',
    toggle: 'Daily Quran verse',
    toggleHint: "For Muslim users. A short verse on Today, after Breathe and Stretch, and in Suki's brainrot check-in. Tap a verse to hear its recitation.",
    about: 'About the verses',
    aboutBody:
      'Arabic text from the Tanzil Project (tanzil.net), Uthmani text, copied unchanged. English translation by Marmaduke Pickthall (1930), public domain. Recitation by Mishary Rashid Alafasy, from EveryAyah (everyayah.com), stored on this phone. Verses are picked on this phone from a short list, with no added commentary. Tap a verse to hear it.',
    aboutA11yHint: 'Opens tanzil.net in your browser',
  },

  card: {
    title: 'Verse for today',
    breakTitle: 'A verse for this moment',
    a11y: (reference: string, english: string) => `Verse for today, ${reference}. ${english}`,
    breakA11y: (reference: string, english: string) => `${reference}. ${english}`,
    translation: 'Translation by Pickthall',
    openHint: 'Opens the verse with its recitation',
  },

  /** The full-screen verse with its recitation (src/screens/VerseScreen.tsx). */
  screen: {
    close: 'Close the verse',
    recitedBy: (reciter: string) => `Recited by ${reciter}`,
    translation: 'Translation by Pickthall',
    play: 'Play the recitation',
    pause: 'Pause the recitation',
    replay: 'Play the recitation again',
    back: 'Back 5 seconds',
    forward: 'Forward 5 seconds',
    progress: 'Recitation position',
    progressValue: (at: string, total: string) => `${at} of ${total}`,
    silent: 'Your phone is on silent, so the recitation is paused. Tap play to listen.',
    noAudio: 'The recitation for this verse is not available.',
    notFound: 'This verse could not be found.',
    goBack: 'Go back',
  },
} as const;
