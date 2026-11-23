import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { color, radius, space } from '../theme';

type Props = { children: ReactNode; tone?: 'plain' | 'accent'; style?: StyleProp<ViewStyle> };

/** A tinted linen area for a note or a banner. No border, never nested in another well. */
export function Well({ children, tone = 'plain', style }: Props) {
  return <View style={[styles.well, tone === 'accent' && styles.accent, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  well: { backgroundColor: color.paper2, borderRadius: radius.panel, padding: space.md, gap: space.xs },
  accent: { backgroundColor: color.accentSoft },
});
