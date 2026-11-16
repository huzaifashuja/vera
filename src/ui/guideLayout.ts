/**
 * Pure layout for the first-time guide (GuideTour). The bottom tab bar has five equal tabs and a
 * known height (68 + the bottom inset, see tabBarStyle in RootNavigator), so nothing is measured.
 */
export const TAB_COUNT = 5;
/** Content height of the tab bar before the bottom inset (tabBarStyle height). */
export const TAB_BAR_BASE = 68;

/** Horizontal centre of tab [index] in a bar [width] wide. */
export function tabCenterX(index: number, width: number, count = TAB_COUNT): number {
  const i = Math.min(Math.max(Math.round(index), 0), count - 1);
  return (width / count) * (i + 0.5);
}

export type Ring = { left: number; bottom: number; width: number; height: number };

/**
 * The highlight ring around tab [index], placed from the bottom of the screen.
 * [pad] is the tab bar's top padding; the bottom padding is max(inset, pad), as in tabBarStyle.
 */
export function tabRing(index: number, width: number, insetBottom: number, pad: number, count = TAB_COUNT): Ring {
  const barHeight = TAB_BAR_BASE + insetBottom;
  const padBottom = Math.max(insetBottom, pad);
  const content = barHeight - pad - padBottom;
  const ringW = Math.min(width / count - 4, 76);
  const ringH = Math.min(content + pad, 64);
  return {
    left: tabCenterX(index, width, count) - ringW / 2,
    bottom: padBottom + content / 2 - ringH / 2,
    width: ringW,
    height: ringH,
  };
}

/** Height of the whole tab bar, for placing the bubble above it. */
export function tabBarHeight(insetBottom: number): number {
  return TAB_BAR_BASE + insetBottom;
}
