import * as Haptics from 'expo-haptics';

/**
 * The few haptics the puzzle breaks use, all light. Failures (no vibrator, haptics off) are
 * ignored: feedback is a nicety, never a requirement.
 */
const quiet = (p: Promise<void>) => {
  p.catch(() => {});
};

export const haptic = {
  /** Picking up a block. */
  pick: () => quiet(Haptics.selectionAsync()),
  /** A block settles, or an item is found. */
  place: () => quiet(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** Lines wash away. */
  clear: () => quiet(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  /** A gentle no: a block that does not fit, a tap on empty sand. */
  soft: () => quiet(Haptics.selectionAsync()),
  /** The round is done. */
  done: () => quiet(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
};
