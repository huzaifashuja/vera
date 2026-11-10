import type { LucideIcon } from 'lucide-react-native';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { radius } from '../theme';

type Props = {
  icon: LucideIcon;
  fg: string;
  bg: string;
  size?: number;
  /** 'square' is a rounded tile, 'circle' a disc. */
  shape?: 'square' | 'circle';
  style?: StyleProp<ViewStyle>;
};

/** A tinted tile holding one icon. The visual anchor of list items and widgets. */
export function IconBadge({ icon: Icon, fg, bg, size = 44, shape = 'square', style }: Props) {
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          width: size,
          height: size,
          borderRadius: shape === 'circle' ? size / 2 : radius.chip + 2,
          backgroundColor: bg,
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}
    >
      <Icon size={Math.round(size * 0.5)} color={fg} strokeWidth={2} />
    </View>
  );
}
