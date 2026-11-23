import { ChevronLeft } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { color, font, hitTarget, leading, space, text, tracking } from '../theme';
import { Body, Label } from './Text';

type Props = {
  title: string;
  /** Short line above the title, for example "Reminders, data and privacy". */
  kicker?: string;
  /** A sentence under the title. */
  subtitle?: string;
  /** Shows a back link above the header, labelled with the screen it returns to. */
  back?: { label: string; onPress: () => void; accessibilityLabel?: string };
};

/** The page title block at the top of a screen: optional back link, kicker, Fraunces title, subtitle. */
export function PageHeader({ title, kicker, subtitle, back }: Props) {
  return (
    <View style={styles.root}>
      {back ? (
        <Pressable
          onPress={back.onPress}
          accessibilityRole="button"
          accessibilityLabel={back.accessibilityLabel ?? back.label}
          style={({ pressed }) => [styles.back, pressed && styles.pressed]}
        >
          <ChevronLeft size={22} color={color.primaryInk} />
          <Text style={styles.backText}>{back.label}</Text>
        </Pressable>
      ) : null}
      <View style={styles.text}>
        {kicker ? <Label>{kicker}</Label> : null}
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
        {subtitle ? <Body tone="ink2">{subtitle}</Body> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space['2xs'] },
  // 48dp tall, pulled left so the chevron lines up with the gutter.
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['3xs'],
    minHeight: hitTarget,
    paddingEnd: space.sm,
    marginStart: -space['2xs'],
    alignSelf: 'flex-start',
  },
  pressed: { opacity: 0.6 },
  backText: { fontFamily: font.bodyMedium, fontSize: text.body, lineHeight: leading.body, color: color.primaryInk },
  text: { gap: space['3xs'] },
  title: {
    fontFamily: font.display,
    fontSize: text.title,
    lineHeight: leading.title,
    letterSpacing: tracking.title,
    color: color.ink,
  },
});
