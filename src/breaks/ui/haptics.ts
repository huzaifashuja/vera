import * as Haptics from 'expo-haptics';

/**
 * Gentle haptics for the breaks. Every call is fire and forget: a phone without a vibrator, or a
 * failure, never interrupts a break.
 */
const safe = (p: () => Promise<void>) => {
  try {
    void p().catch(() => {});
  } catch {
    // Haptics unavailable.
  }
};

/** A light tap: buttons, a hold beginning. */
export const tap = () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
/** The softest pulse: a breathing phase change, a switch-sides cue. */
export const soft = () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft));
/** The end of a finished break. */
export const success = () => safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
