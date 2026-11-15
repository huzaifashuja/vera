/**
 * Sukoon design tokens. Every colour, size, font and duration in the app comes from here.
 * Palette: Deep Oud, Desert Rose, Sand Dune, Brushed Brass.
 * Brass and rose are fills only (too light for text on sand); text on them is oud.
 * Contrast on paper: ink 14:1, muted 5.4:1, brassInk 5.5:1, roseInk 5:1.
 */
export const color = {
  paper: '#F4EFEA', // Sand Dune
  paper2: '#EDE6DE',
  paper3: '#E5DCD2',
  rule: '#DED4C9',
  ink: '#2C241B', // Deep Oud
  ink2: '#4A3F33',
  muted: '#6B5F52',
  brass: '#B4905A', // Brushed Brass: primary fill, selection, focus
  brassInk: '#7A5A2B', // brass for text, links and rings on paper
  onBrass: '#2C241B',
  roseInk: '#97594C', // rose darkened for outlines and icons that need 3:1 on paper
  rose: '#C28F83', // Desert Rose: recovery states (freeze, repair)
  roseSoft: '#EBD8D2',
  onRose: '#2C241B',
  warnInk: '#8A3B2E',
  /** Text on a warnInk fill (the destructive button), 7.5:1. */
  onWarn: '#FFFCF8',
  scrim: 'rgba(44, 36, 27, 0.4)',

  // Cards and widgets
  surface: '#FFFCF8', // card face on sand
  surfaceSunk: '#F8F2EB', // well inside a card
  hairline: '#EFE6DC', // divider inside a card
  brassSoft: '#F1E5D1', // brass tint for chips and selected tiles
  brassGlow: '#D9B77E', // highlight end of the brass gradient

  // Hero surface (Deep Oud)
  night: '#2C241B',
  night2: '#3D3226',
  nightLine: 'rgba(244, 239, 234, 0.14)',
  onNight: '#F4EFEA',
  onNightMuted: '#CDBFAE',

  // Goal accents (fills and icons), each with a soft tint for its badge
  movement: '#B4905A',
  movementSoft: '#F1E5D1',
  sleep: '#6E7896',
  sleepSoft: '#E3E5EE',
  nutrition: '#7E9271',
  nutritionSoft: '#E4EADF',
  smoking: '#C28F83',
  smokingSoft: '#F3E3DE',
  screen: '#5E4E3D',
  screenSoft: '#EAE2D8',

  // Break games: outlines and pieces that must read at 3:1 or more against the sand.
  /** Nutrition green darkened for outlines and leaves on sand (3.8:1 on paper3, 5:1 on surface). */
  nutritionInk: '#5F7253',
  /** Sand already on the Oasis Blocks board, and its edge (3.1:1 on the open squares). */
  sandFill: '#D3C1A8',
  sandEdge: '#A68B6A',
} as const;

export type GoalKey = 'movement' | 'sleep' | 'nutrition' | 'smoking' | 'screen_time';

/** Accent and soft tint for a goal. */
export const goalTint: Record<GoalKey, { fg: string; bg: string }> = {
  movement: { fg: color.movement, bg: color.movementSoft },
  sleep: { fg: color.sleep, bg: color.sleepSoft },
  nutrition: { fg: color.nutrition, bg: color.nutritionSoft },
  smoking: { fg: color.smoking, bg: color.smokingSoft },
  screen_time: { fg: color.screen, bg: color.screenSoft },
};

/** The one elevation style: a soft warm shadow under cards. */
export const shadow = {
  card: {
    shadowColor: '#5A4630',
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  lift: {
    shadowColor: '#2C241B',
    shadowOpacity: 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
} as const;

export const space = {
  '3xs': 2,
  '2xs': 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 40,
  '2xl': 64,
  '3xl': 96,
} as const;

export const radius = {
  part: 6,
  chip: 12,
  tile: 18,
  panel: 20,
  card: 24,
  pill: 999,
} as const;

/** 1.2 ratio from a 17px body. */
export const text = {
  xs: 12,
  sm: 14,
  body: 17,
  md: 20,
  lg: 24,
  xl: 29,
  display: 35,
  /** Page titles at the top of a screen. */
  title: 40,
  /** Hairline hero figures on a NightCard. */
  hero: 48,
  /** Quran verse in Amiri on the Today card (Arabic reads small beside Latin at the same size). */
  arabic: 24,
  /** The smaller verse after a break. */
  arabicSm: 20,
} as const;

/** Line heights per type step (about 1.45 for body, tighter for heads). */
export const leading = {
  xs: 16,
  sm: 20,
  body: 25,
  md: 26,
  lg: 30,
  xl: 34,
  display: 40,
  title: 46,
  hero: 54,
  /** Amiri with full diacritics needs about 1.9x, or marks above and below collide. */
  arabic: 46,
  arabicSm: 38,
} as const;

/** Letter spacing for large Fraunces sizes, which read loose at default tracking. */
export const tracking = {
  head: -0.3,
  title: -0.8,
  hero: -1,
} as const;

/** Fraunces (soft serif) for heads and figures, Figtree for body and labels. Loaded with expo-font in App.tsx. */
export const font = {
  display: 'Fraunces_300Light',
  /** Hairline numerals for hero figures, used at 3x body size and up. */
  hero: 'Fraunces_200ExtraLight',
  displayMedium: 'Fraunces_700Bold',
  body: 'Figtree_400Regular',
  bodyMedium: 'Figtree_500Medium',
  /** Amiri (OFL) for Quran verses only, right to left. */
  arabic: 'Amiri_400Regular',
} as const;

export const dur = {
  micro: 120,
  short: 220,
  long: 420,
} as const;

/** Cubic-bezier control points. Arrivals ease out, exits ease in, nothing overshoots. */
export const ease = {
  out: [0.22, 1, 0.36, 1],
  in: [0.64, 0, 0.78, 0],
  inOut: [0.65, 0, 0.35, 1],
} as const;

export const hitTarget = 48;

/** Diameter of a day mark in the streak strip. */
export const mark = 22;
