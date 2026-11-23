import { Pressable, StyleSheet, Text, View } from 'react-native';

import { color, font, hitTarget, leading, radius, space, text } from '../theme';
import { Body } from './Text';

export type PickerOption<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  label: string;
  options: readonly PickerOption<T>[];
  value: T | undefined;
  onChange: (value: T) => void;
};

/** A question answered with one chip. Chips wrap so every option stays in view. */
export function SegmentedPicker<T extends string>({ label, options, value, onChange }: Props<T>) {
  return (
    <View style={styles.root}>
      <Body>{label}</Body>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.row}>
        {options.map((o) => {
          const selected = o.value === value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityLabel={o.label}
              accessibilityState={{ checked: selected }}
              onPress={() => onChange(o.value)}
              android_ripple={{ color: color.hairline, foreground: true }}
              style={[styles.chip, selected ? styles.chipOn : styles.chipOff]}
            >
              <Text style={[styles.text, selected && styles.textOn]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  chip: {
    minHeight: hitTarget,
    minWidth: hitTarget,
    paddingHorizontal: space.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.chip,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  chipOff: { backgroundColor: color.surface, borderColor: color.paper3 },
  chipOn: { backgroundColor: color.primarySoft, borderColor: color.primary },
  text: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.muted },
  textOn: { color: color.ink },
});
