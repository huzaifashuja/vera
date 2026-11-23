import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, View, type StyleProp, type ViewStyle } from 'react-native';

import { color, hitTarget, space } from '../theme';
import { Body, Label } from './Text';

type RowProps = {
  children: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  accessibilityState?: { expanded?: boolean; selected?: boolean; checked?: boolean; disabled?: boolean };
  /** Draw the hairline above the row (default). The first row in a list can switch it off. */
  rule?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** A list row separated by a hairline. Tappable only when onPress is given. */
export function Row({
  children,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  accessibilityState,
  rule = true,
  style,
}: RowProps) {
  const [focused, setFocused] = useState(false);
  const base = [styles.row, rule && styles.rule, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={accessibilityState}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [base, pressed && styles.pressed, focused && styles.focus]}
    >
      {children}
    </Pressable>
  );
}

type SwitchRowProps = {
  label: string;
  hint?: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  rule?: boolean;
};

/** Label on the start, switch on the end, 48dp tall at least. */
export function SwitchRow({ label, hint, value, onValueChange, disabled, accessibilityLabel, rule = true }: SwitchRowProps) {
  return (
    <Row rule={rule} style={styles.switchRow}>
      <View style={styles.switchText}>
        <Body>{label}</Body>
        {hint ? <Label>{hint}</Label> : null}
      </View>
      <Switch
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ checked: value, disabled: !!disabled }}
        disabled={disabled}
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: color.paper3, true: color.primary }}
        // Off: an oud thumb on a light track (6:1 on a card), so the off state reads without colour.
        thumbColor={value ? color.surface : color.muted}
      />
    </Row>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: hitTarget, paddingVertical: space.sm, justifyContent: 'center' },
  rule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.rule },
  pressed: { backgroundColor: color.paper2 },
  focus: { borderWidth: 2, borderColor: color.primary },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  switchText: { flex: 1, gap: space['3xs'] },
});
