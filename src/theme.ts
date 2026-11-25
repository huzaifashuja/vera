/**
 * Vera design tokens. Every colour, size, font and duration in the app comes from here.
 * Palette (brand sheet): Deep Forest Green, Nordic Sage, Terracotta Coral, Pale Mint, Soft Peach,
 * Pure Linen, Soft Slate, Deep Charcoal, Muted Pine.
 * Primary (forest) is the fill for buttons, selection and active states, with linen text on it.
 * Accent (coral) is for highlights, key figures and recovery states (freeze, repair); text on it is
 * charcoal. On the dark hero surface the primary turns to its light glow (sage mint), since forest
 * on charcoal would not read.
 * Contrast on paper: ink 14.7:1, muted 6.8:1, primaryInk 10.7:1, accentInk 4.8:1; linen on primary 10.7:1;
 * sage glow on night 8.1:1. Feed lens fills are 4.8:1 or more on white.
 */
export const color = {
  paper: '#F9FBF9', // Pure Linen: app background
  paper2: '#F0F5F2',
  paper3: '#E2E8E5', // Soft Slate: inactive tracks, sunk wells
  rule: '#E2E8E5', // Soft Slate: borders, dividers
  ink: '#152920', // Deep Charcoal: body text
  ink2: '#2B4036',
  muted: '#4A5D54', // Muted Pine: secondary text, captions, labels
  primary: '#1B4332', // Deep Forest Green: primary fill, selection, focus
  primaryInk: '#1B4332', // primary for text, links and rings on paper
  onPrimary: '#F9FBF9',
  accentInk: '#B4532E', // coral darkened for outlines and icons that need 3:1 on paper
  accent: '#D97A53', // Terracotta Coral: highlights, key figures, recovery states (freeze, repair)
  accentSoft: '#F6E3D8', // Soft Peach: warm containers
  onAccent: '#152920',
  warnInk: '#A3362A',
  /** Text on a warnInk fill (the destructive button), 6.7:1. */
  onWarn: '#FFFFFF',
  scrim: 'rgba(21, 41, 32, 0.4)',

  // Cards and widgets
  surface: '#FFFFFF', // card face on linen
  surfaceSunk: '#F2F6F3', // well inside a card
  hairline: '#E8EEEA', // divider inside a card
  primarySoft: '#E8F1ED', // Pale Mint: chips, selected tiles, tag fills
  primaryGlow: '#8FC4AC', // light sage: the primary on dark surfaces, and the light end of its gradient
  sage: '#52796F', // Nordic Sage: secondary actions, category badges

  // Hero surface (Midnight Navy): the one dark card per screen, lit by sage and coral light.
  // Linen on night 15.3:1, onNightMuted 8.8:1, sage glow 8.1:1, coral 5.2:1.
  night: '#1A2233',
  night2: '#263148',
  nightLine: 'rgba(249, 251, 249, 0.14)',
  nightGlow: '#52796F', // Nordic Sage: the soft light in the hero's top corner
  onNight: '#F9FBF9',
  onNightMuted: '#B8C1D1',

  // Goal accents (fills and icons), each with a soft tint for its badge
  movement: '#52796F',
  movementSoft: '#E8F1ED',
  sleep: '#5D6E91',
  sleepSoft: '#E4E8F0',
  nutrition: '#7C8F3E',
  nutritionSoft: '#EDF1DE',
  smoking: '#D97A53',
  smokingSoft: '#F6E3D8',
  screen: '#4A5D54',
  screenSoft: '#E2E8E5',

  // Feed lens: what the videos were (src/screens/InsightsScreen.tsx). Fills on white cards.
  positive: '#52796F',
  negative: '#B4532E',
  informational: '#5D6E91',
  ad: '#8A6D3B',
  clickbait: '#A3362A',
  shopping: '#7A4E8C',

  // Break games: outlines and pieces that must read at 3:1 or more against the background.
  /** Nutrition green darkened for outlines and leaves (4.7:1 on paper3, 5.8:1 on surface). */
  nutritionInk: '#5C6B2C',
  /** Squares already filled on the blocks board, and their edge (3:1 on the open squares). */
  sandFill: '#C5D6CD',
  sandEdge: '#6F8A7D',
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

/** The one elevation style: a soft green-grey shadow under cards. */
export const shadow = {
  card: {
    shadowColor: '#1B4332',
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  lift: {
    shadowColor: '#152920',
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
