import { StyleSheet, Text, View } from 'react-native';

import { color, font, leading, space, text } from '../theme';

type Props = {
  /** Day keys (YYYY-MM-DD), oldest first. */
  days: string[];
  /** One value per day, same order. */
  values: number[];
  /** 'night' bars sit on the dark hero card, 'light' on a white card. */
  surface?: 'night' | 'light';
  height?: number;
  accessibilityLabel: string;
};

function weekday(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'narrow' });
}

/** Seven rounded-top bars with a weekday letter under each. The last bar (today) is highlighted. */
export function WeekBars({ days, values, surface = 'light', height = 96, accessibilityLabel }: Props) {
  const max = Math.max(...values, 1);
  const night = surface === 'night';
  return (
    <View style={[styles.chart, { height }]} accessible accessibilityLabel={accessibilityLabel}>
      {days.map((d, i) => {
        const v = values[i] ?? 0;
        const today = i === days.length - 1;
        const fill = today ? (night ? color.brassGlow : color.brass) : night ? color.brass : color.brassGlow;
        return (
          <View key={d} style={styles.col}>
            <View style={styles.wrap}>
              <View
                style={[
                  styles.bar,
                  { height: `${Math.max(4, (v / max) * 100)}%`, backgroundColor: fill },
                  !today && styles.dim,
                ]}
              />
            </View>
            <Text style={[styles.letter, night ? styles.letterNight : styles.letterLight, today && styles.today]}>
              {weekday(d)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { flexDirection: 'row', gap: space.xs },
  col: { flex: 1, alignItems: 'center', gap: space['2xs'] },
  wrap: { flex: 1, width: '100%', justifyContent: 'flex-end' },
  bar: { width: '100%', borderTopLeftRadius: 8, borderTopRightRadius: 8, borderBottomLeftRadius: 3, borderBottomRightRadius: 3 },
  dim: { opacity: 0.8 },
  letter: { fontFamily: font.bodyMedium, fontSize: text.xs, lineHeight: leading.xs },
  letterNight: { color: color.onNightMuted },
  letterLight: { color: color.muted },
  today: { color: color.brassInk },
});
