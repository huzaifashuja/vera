import type { ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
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
  /**
   * Label on the start, buttons on the end, for short labels inside a list. Default stacked.
   * Falls back to stacked when the system font is enlarged, so the label never squeezes.
   */
  inline?: boolean;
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
  inline: wantInline = false,
}: Props) {
  const { fontScale } = useWindowDimensions();
  const inline = wantInline && fontScale < 1.3;
  const canDown = !disabled && canDecrement;
  const canUp = !disabled && canIncrement;
  return (
    <View style={[styles.row, inline && styles.inline]}>
      <View style={styles.text}>
        <Body>{label}</Body>
        {hint ? <Label>{hint}</Label> : null}
      </View>
      <View style={[styles.controls, inline && styles.controlsInline, disabled && styles.off]}>
        <StepButton label={decrementLabel} onPress={onDecrement} disabled={!canDown}>
          <Minus size={18} color={color.ink} />
        </StepButton>
        {/* TalkBack: swipe up or down on the value to change it. */}
        <View
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityValue={{ text: valueText }}
          accessibilityState={{ disabled: !!disabled }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => {
            if (e.nativeEvent.actionName === 'increment' && canUp) onIncrement();
            if (e.nativeEvent.actionName === 'decrement' && canDown) onDecrement();
          }}
          style={[styles.value, inline && styles.valueInline]}
        >
          <Figure size="md" style={styles.valueText}>
            {valueText}
          </Figure>
        </View>
        <StepButton label={incrementLabel} onPress={onIncrement} disabled={!canUp}>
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
  inline: { flexDirection: 'row', alignItems: 'center' },
  text: { gap: space['3xs'], flexShrink: 1 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  controlsInline: { marginStart: 'auto' },
  value: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: hitTarget },
  // Fits 23:45 in Fraunces at md without the row jumping as the value changes.
  valueInline: { flex: 0, width: hitTarget + space.xs },
  valueText: { textAlign: 'center' },
  button: {
    width: hitTarget,
    height: hitTarget,
    borderRadius: radius.pill,
    backgroundColor: color.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { backgroundColor: color.primaryGlow },
  off: { opacity: 0.45 },
});
