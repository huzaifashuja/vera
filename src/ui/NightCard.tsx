import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { color, radius, shadow, space } from '../theme';
import { Aurora } from './Atmosphere';

let next = 0;

/** A Deep Charcoal hero card lit by soft forest and coral light, with fine hill lines. */
export function NightCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [id] = useState(() => `night${next++}`);
  return (
    <View
      style={[styles.card, shadow.lift, style]}
      onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {box.w > 0 ? <Aurora id={id} width={box.w} height={box.h} /> : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: color.night,
    borderRadius: radius.card + 4,
    padding: space.lg,
    gap: space.md,
    overflow: 'hidden',
  },
});
