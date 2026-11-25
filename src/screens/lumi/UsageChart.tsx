import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { t } from '../../i18n';
import { color, font, leading, radius, space, text } from '../../theme';
import { dayLabel, scaleBars } from './present';

type Props = {
  days: { day: string; value: number }[];
  format: (v: number) => string;
  height?: number;
};

const STUB = 4;

/**
 * Daily bars for a usage card. The SVG is drawn at the width it measures (percentages render wrong
 * in react-native-svg here). The last day is today and gets the full primary; a zero day is a flat
 * grey stub so it never reads as a value. The highest day and today carry their numbers.
 */
export function UsageChart({ days, format, height: tall = 112 }: Props) {
  const [width, setWidth] = useState(0);
  const values = days.map((d) => d.value);
  // A week with nothing to show is a row of grey stubs, not a tall empty box.
  const height = values.some((v) => v > 0) ? tall : STUB + 4;
  const bars = scaleBars(values, width, height - STUB);
  const maxIndex = values.reduce((best, v, i) => (v > (values[best] ?? 0) ? i : best), 0);
  const last = days.length - 1;
  const many = days.length > 7;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={days.map((d) => `${dayLabel(d.day, 'short')} ${format(d.value)}`).join(', ')}
    >
      <View style={styles.figures} importantForAccessibility="no-hide-descendants">
        {days.length ? (
          <View style={styles.figure}>
            <Text style={styles.figureValue}>{format(values[last] ?? 0)}</Text>
            <Text style={styles.figureLabel}>{t.lumi.cards.today}</Text>
          </View>
        ) : null}
        {days.length > 1 && maxIndex !== last && (values[maxIndex] ?? 0) > 0 ? (
          <View style={styles.figure}>
            <Text style={styles.figureValue}>{format(values[maxIndex])}</Text>
            <Text style={styles.figureLabel}>
              {t.lumi.cards.highest}, {dayLabel(days[maxIndex].day, 'short')}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)} importantForAccessibility="no-hide-descendants">
        {width > 0 ? (
          <Svg width={width} height={height}>
            {bars.map((b, i) => {
              const isToday = i === last;
              const isMax = i === maxIndex && b.value > 0;
              if (b.height === 0) {
                return <Rect key={i} x={b.x} y={height - STUB} width={b.width} height={STUB} rx={STUB / 2} fill={color.paper3} />;
              }
              return (
                <Rect
                  key={i}
                  x={b.x}
                  y={b.y}
                  width={b.width}
                  height={b.height + STUB}
                  rx={Math.min(radius.part, b.width / 2)}
                  fill={isToday ? color.primary : isMax ? color.sage : color.primaryGlow}
                />
              );
            })}
          </Svg>
        ) : null}
      </View>

      <View style={styles.letters} importantForAccessibility="no-hide-descendants">
        {/* Placed under each bar by its measured x, so letters line up with the bars exactly. */}
        {bars.map((b, i) =>
          many && (last - i) % 2 === 1 ? null : (
            <Text
              key={days[i].day + i}
              style={[styles.letter, { left: b.x - space.xs, width: b.width + space.xs * 2 }, i === last && styles.letterToday]}
              numberOfLines={1}
            >
              {dayLabel(days[i].day, 'narrow')}
            </Text>
          ),
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  figures: { flexDirection: 'row', gap: space.lg, marginBottom: space.sm },
  figure: { gap: 0 },
  figureValue: { fontFamily: font.display, fontSize: text.lg, lineHeight: leading.lg, color: color.ink, fontVariant: ['tabular-nums'] },
  figureLabel: { fontFamily: font.body, fontSize: text.xs, lineHeight: leading.xs, color: color.muted },
  letters: { height: leading.xs, marginTop: space['2xs'] },
  letter: { position: 'absolute', top: 0, textAlign: 'center', fontFamily: font.bodyMedium, fontSize: text.xs, lineHeight: leading.xs, color: color.muted },
  letterToday: { color: color.primaryInk },
});
