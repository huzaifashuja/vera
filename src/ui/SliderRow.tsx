import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';

import type { Scale5 } from '../db/settings';
import { t } from '../i18n';
import { color, dur, ease, hitTarget, space } from '../theme';
import { Body, Label } from './Text';
import { useReduceMotion } from './useReduceMotion';

const POINTS: Scale5[] = [1, 2, 3, 4, 5];
const DOT_ON = 24;
const DOT_OFF = 16;

type Props = {
  label: string;
  hint?: string;
  value: Scale5 | undefined;
  onChange: (value: Scale5) => void;
  lowLabel: string;
  highLabel: string;
};

/** A question answered on a five-point scale, with a word at each end. */
export function SliderRow({ label, hint, value, onChange, lowLabel, highLabel }: Props) {
  return (
    <View style={styles.root}>
      <Body>{label}</Body>
      {hint ? <Label>{hint}</Label> : null}
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.row}>
        <View style={styles.track} />
        {POINTS.map((n) => {
          const selected = n === value;
          const position = t.setup.scalePoint(n, POINTS.length);
          const anchor = n === 1 ? lowLabel : n === POINTS.length ? highLabel : null;
          return (
            <Pressable
              key={n}
              accessibilityRole="radio"
              accessibilityLabel={anchor ? `${position}, ${anchor}` : position}
              accessibilityState={{ checked: selected }}
              onPress={() => onChange(n)}
              style={styles.cell}
            >
              <Dot selected={selected} />
            </Pressable>
          );
        })}
      </View>
      <View style={styles.anchors}>
        <Label style={styles.anchor}>{lowLabel}</Label>
        <Label style={styles.anchor}>{highLabel}</Label>
      </View>
    </View>
  );
}

function Dot({ selected }: { selected: boolean }) {
  const reduce = useReduceMotion();
  const target = selected ? 1 : DOT_OFF / DOT_ON;
  const scale = useRef(new Animated.Value(target)).current;

  useEffect(() => {
    if (reduce) {
      scale.setValue(target);
      return;
    }
    Animated.timing(scale, {
      toValue: target,
      duration: dur.short,
      easing: Easing.bezier(...ease.out),
      useNativeDriver: true,
    }).start();
  }, [reduce, scale, target]);

  return <Animated.View style={[styles.dot, selected && styles.dotOn, { transform: [{ scale }] }]} />;
}

const styles = StyleSheet.create({
  root: { gap: space.xs },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: hitTarget },
  // Runs between the centres of the first and last of five equal cells.
  track: { position: 'absolute', start: '10%', end: '10%', height: 2, backgroundColor: color.paper3 },
  cell: { flex: 1, minHeight: hitTarget, alignItems: 'center', justifyContent: 'center' },
  dot: { width: DOT_ON, height: DOT_ON, borderRadius: DOT_ON / 2, backgroundColor: color.paper3 },
  dotOn: { backgroundColor: color.primary },
  anchors: { flexDirection: 'row', justifyContent: 'space-between', gap: space.sm },
  anchor: { flexShrink: 1 },
});
