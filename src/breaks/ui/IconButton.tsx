import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { color, hitTarget, radius } from '../../theme';

type Props = {
  icon: LucideIcon;
  accessibilityLabel: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
};

/** A round 48dp icon control, used for close and stop on the break screens. */
export function IconButton({ icon: Icon, accessibilityLabel, onPress, style }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      android_ripple={{ color: color.hairline, borderless: true, radius: hitTarget / 2 }}
      style={({ pressed }) => [styles.btn, pressed && styles.pressed, style]}
    >
      <Icon size={24} color={color.ink2} strokeWidth={2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: hitTarget,
    height: hitTarget,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.surface,
  },
  pressed: { backgroundColor: color.paper2 },
});
