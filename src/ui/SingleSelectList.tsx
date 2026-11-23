import { Fragment } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { color, hitTarget, space } from '../theme';
import { Card } from './Card';
import { Body } from './Text';
import type { PickerOption } from './SegmentedPicker';

type Props<T extends string> = {
  accessibilityLabel: string;
  options: readonly PickerOption<T>[];
  value: T | undefined;
  onChange: (value: T) => void;
};

/** One card of radio rows, for answers too long to fit on a chip. */
export function SingleSelectList<T extends string>({ accessibilityLabel, options, value, onChange }: Props<T>) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel}>
      <Card pad={0} style={styles.card}>
        {options.map((o, i) => {
          const selected = o.value === value;
          return (
            <Fragment key={o.value}>
              {i > 0 ? <View style={styles.divider} /> : null}
              <Pressable
                accessibilityRole="radio"
                accessibilityLabel={o.label}
                accessibilityState={{ checked: selected }}
                onPress={() => onChange(o.value)}
                android_ripple={{ color: color.hairline }}
                style={[styles.row, selected && styles.rowOn]}
              >
                <View style={styles.radio}>{selected ? <View style={styles.radioFill} /> : null}</View>
                <Body style={styles.text}>{o.label}</Body>
              </Pressable>
            </Fragment>
          );
        })}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: color.rule, marginStart: space.md },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: hitTarget + space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  rowOn: { backgroundColor: color.primarySoft },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: color.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioFill: { width: 12, height: 12, borderRadius: 6, backgroundColor: color.primary },
  text: { flex: 1 },
});
