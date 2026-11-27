import { useRef, type ReactNode } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { color, space } from '../theme';
import { HillBackdrop } from './Atmosphere';
import { reportScrollDirection, scrollDirection } from './scrollSignal';

/** Room the floating Lumi button needs under a tab page's last item (56dp button plus its gap). */
export const FAB_CLEARANCE = 56 + space.md;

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
  /**
   * A main tab with the floating Lumi button: leaves room for it under the last item and tells it
   * which way the page scrolls, so it steps aside while reading down.
   */
  fab?: boolean;
};

/** Scrolling page on paper with the standard side gutter. */
export function Screen({ children, padTop = true, padBottom = true, refreshing, onRefresh, contentStyle, backdrop = true, fab = false }: Props) {
  const insets = useSafeAreaInsets();
  const lastY = useRef(0);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    const dir = scrollDirection(lastY.current, y);
    if (dir) {
      lastY.current = y;
      reportScrollDirection(dir);
    }
  };
  const bottom = (padBottom ? insets.bottom + space.lg : space.lg) + (fab ? FAB_CLEARANCE : 0);
  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.content, { paddingTop: padTop ? insets.top + space.md : space.md, paddingBottom: bottom }, contentStyle]}
      onScroll={fab ? onScroll : undefined}
      scrollEventThrottle={fab ? 32 : undefined}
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
