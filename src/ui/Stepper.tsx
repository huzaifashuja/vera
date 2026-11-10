import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Minus, Plus } from 'lucide-react-native';

import { color, hitTarget, radius, space } from '../theme';
import { Body, Figure, Label } from './Text';

type Props = {
  label: string;
  /** Text shown between the buttons, for example "19:00". */
  valueText: string;
  onDecrement: () => void;
  onIncrement: () => void;
  decrementLabel: string;
  incrementLabel: string;
  hint?: string;
  disabled?: boolean;
  canDecrement?: boolean;
  canIncrement?: boolean;
};

/** Label with a value and minus/plus buttons. Used for times and small counts. */
export function Stepper({
  label,
  valueText,
  onDecrement,
  onIncrement,
  decrementLabel,
  incrementLabel,
  hint,
  disabled,
  canDecrement = true,
  canIncrement = true,
}: Props) {
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <Body>{label}</Body>
        {hint ? <Label>{hint}</Label> : null}
      </View>
      <View style={[styles.controls, disabled && styles.off]}>
        <StepButton label={decrementLabel} onPress={onDecrement} disabled={disabled || !canDecrement}>
          <Minus size={18} color={color.ink} />
        </StepButton>
        <Figure size="md" style={styles.value} accessibilityLabel={`${label}: ${valueText}`}>
          {valueText}
        </Figure>
        <StepButton label={incrementLabel} onPress={onIncrement} disabled={disabled || !canIncrement}>
          <Plus size={18} color={color.ink} />
        </StepButton>
      </View>
    </View>
  );
}

function StepButton({
  label,
  onPress,
  disabled,
  children,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed, disabled && styles.off]}
    >
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: hitTarget,
    // Label on top, buttons underneath: reads well at any width and with large system text.
    gap: space.sm,
    paddingVertical: space.sm,
  },
  text: { gap: space['3xs'] },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  value: { flex: 1, textAlign: 'center' },
  button: {
    width: hitTarget,
    height: hitTarget,
    borderRadius: radius.pill,
    backgroundColor: color.brassSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { backgroundColor: color.brassGlow },
  off: { opacity: 0.45 },
});
