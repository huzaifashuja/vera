import { StyleSheet, View } from 'react-native';

import { color, space } from '../theme';

/** Slim segmented progress for setup: filled forest pills, the current one longer. */
export function StepDots({
  step,
  total,
  accessibilityLabel,
}: {
  step: number;
  total: number;
  accessibilityLabel: string;
}) {
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={accessibilityLabel} style={styles.row}>
      {Array.from({ length: total }, (_, i) => (
        <View
          key={i}
          style={[styles.seg, i + 1 === step ? styles.current : styles.short, i + 1 <= step ? styles.on : styles.off]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space['2xs'], minHeight: space.lg },
  seg: { height: 6, borderRadius: 3 },
  short: { width: 18 },
  current: { width: 40 },
  on: { backgroundColor: color.primary },
  off: { backgroundColor: color.paper3 },
});
