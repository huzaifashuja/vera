import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { color, radius, space } from '../theme';

type Props = { children: ReactNode; tone?: 'sand' | 'rose'; style?: StyleProp<ViewStyle> };

/** A tinted sand area for a note or a banner. No border, never nested in another well. */
export function Well({ children, tone = 'sand', style }: Props) {
  return <View style={[styles.well, tone === 'rose' && styles.rose, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  well: { backgroundColor: color.paper2, borderRadius: radius.panel, padding: space.md, gap: space.xs },
  rose: { backgroundColor: color.roseSoft },
});
