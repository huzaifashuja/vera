import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { color, space } from '../theme';
import { HillBackdrop } from './Atmosphere';

type Props = {
  children: ReactNode;
  /** Leave room for the status bar and cut-out. Tab and stack headers are hidden, so default true. */
  padTop?: boolean;
  padBottom?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  contentStyle?: StyleProp<ViewStyle>;
  /** Soft mint wash behind the top of the page. Default true. */
  backdrop?: boolean;
};

/** Scrolling page on paper with the standard side gutter. */
export function Screen({ children, padTop = true, padBottom = true, refreshing, onRefresh, contentStyle, backdrop = true }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[
        styles.content,
        { paddingTop: padTop ? insets.top + space.md : space.md, paddingBottom: padBottom ? insets.bottom + space.lg : space.lg },
        contentStyle,
      ]}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? (
          <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={color.primary} colors={[color.primary]} />
        ) : undefined
      }
    >
      {backdrop ? <HillBackdrop height={insets.top + 320} /> : null}
      {children}
    </ScrollView>
  );
}

/** A block of content with space above it. */
export function Section({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.section, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: color.paper },
  content: { paddingHorizontal: space.md, gap: space.lg },
  section: { gap: space.xs },
});
