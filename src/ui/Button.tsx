import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { color, hitTarget, radius, space } from '../theme';
import { Label } from './Text';

type Props = {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
  loading?: boolean;
  icon?: ReactNode;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** Pill button. Primary is brass with oud text; secondary is a hairline outline. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  icon,
  accessibilityLabel,
  style,
}: Props) {
  const [focused, setFocused] = useState(false);
  const inactive = !!disabled || !!loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        styles.base,
        variant === 'primary' ? styles.primary : styles.secondary,
        pressed && styles.pressed,
        disabled && styles.disabled,
        focused && styles.focus,
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={color.onBrass} /> : <View style={styles.icon}>{icon}</View>}
      <Label tone="ink">
        {label}
      </Label>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: hitTarget,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: space.xs,
  },
  primary: { backgroundColor: color.brass },
  secondary: { borderWidth: 1, borderColor: color.brassInk, backgroundColor: color.paper },
  pressed: { opacity: 0.82 },
  disabled: { opacity: 0.5 },
  focus: { borderWidth: 2, borderColor: color.ink },
  icon: { alignItems: 'center', justifyContent: 'center' },
});
