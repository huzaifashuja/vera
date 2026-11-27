import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { color, hitTarget, radius, space } from '../theme';
import { Label } from './Text';

type Props = {
  label: string;
  onPress: () => void;
  /** 'danger' is for the one irreversible action on a confirm step. 'night' is the primary on the dark hero card. */
  variant?: 'primary' | 'secondary' | 'danger' | 'night';
  disabled?: boolean;
  loading?: boolean;
  icon?: ReactNode;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Pill button. Primary is forest with linen text, secondary a forest outline, danger warn red with light text,
 * night light sage with navy text (forest does not read on the Midnight Navy hero).
 */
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
        styles[variant],
        pressed && styles.pressed,
        disabled && styles.disabled,
        focused && styles.focus,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'danger' ? color.onWarn : variant === 'primary' ? color.onPrimary : variant === 'night' ? color.night : color.primaryInk} />
      ) : icon ? (
        <View style={styles.icon}>{icon}</View>
      ) : null}
      <Label tone={variant === 'primary' ? 'onPrimary' : 'ink'} style={variant === 'danger' ? styles.onDanger : variant === 'night' ? styles.onNight : undefined}>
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
  primary: { backgroundColor: color.primary },
  secondary: { borderWidth: 1, borderColor: color.primaryInk, backgroundColor: color.paper },
  danger: { backgroundColor: color.warnInk },
  night: { backgroundColor: color.primaryGlow },
  onNight: { color: color.night },
  onDanger: { color: color.onWarn },
  pressed: { opacity: 0.82 },
  disabled: { opacity: 0.5 },
  // Coral reads against the forest fill, the outline and the linen around them.
  focus: { borderWidth: 2, borderColor: color.accent },
  icon: { alignItems: 'center', justifyContent: 'center' },
});
