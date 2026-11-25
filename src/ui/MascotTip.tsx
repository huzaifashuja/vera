import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { t } from '../i18n';

import { color, font, leading, radius, shadow, space, text } from '../theme';
import { MascotImage, type MascotPose } from './MascotImage';

type Props = {
  message: string;
  /** Optional second line, smaller. */
  detail?: string;
  size?: number;
  /** Lumi's pose for this moment; happy by default. */
  pose?: MascotPose;
  /** Gentle bob, for moments that celebrate. */
  bob?: boolean;
  tone?: 'surface' | 'accent';
  /** Makes the whole tip a button (Talk to Lumi), with [actionLabel] as a line in the bubble. */
  onPress?: () => void;
  actionLabel?: string;
  accessibilityHint?: string;
};

/**
 * Lumi talking. It is the app's companion, not its logo: it appears where it has
 * something to say (a nudge on Today, a welcome, a milestone, an empty state, notifications).
 */
export function MascotTip({
  message,
  detail,
  size = 76,
  pose = 'happy',
  bob = false,
  tone = 'surface',
  onPress,
  actionLabel,
  accessibilityHint,
}: Props) {
  const bg = tone === 'accent' ? color.accentSoft : color.surface;
  const said = `${t.mascot.name}: ${detail ? `${message} ${detail}` : message}`;
  const inner = (
    <>
      <MascotImage size={size} pose={pose} variant="face" bob={bob} style={[styles.mascot, { borderRadius: size / 2 }]} />
      <View style={[styles.bubble, { backgroundColor: bg }, tone === 'surface' && shadow.card]}>
        <View style={[styles.tail, { borderRightColor: bg }]} />
        <Text style={styles.name}>{t.mascot.name}</Text>
        <Text style={styles.message}>{message}</Text>
        {detail ? <Text style={styles.detail}>{detail}</Text> : null}
        {onPress && actionLabel ? (
          <View style={styles.action}>
            <Text style={styles.actionText}>{actionLabel}</Text>
            <ChevronRight size={16} color={color.primaryInk} strokeWidth={2.2} />
          </View>
        ) : null}
      </View>
    </>
  );
  if (onPress) {
    return (
      <Pressable
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={actionLabel ? `${said} ${actionLabel}` : said}
        accessibilityHint={accessibilityHint}
        onPress={onPress}
      >
        {inner}
      </Pressable>
    );
  }
  return (
    <View style={styles.row} accessible accessibilityRole="text" accessibilityLabel={said}>
      {inner}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  mascot: { borderWidth: 2, borderColor: color.primary, backgroundColor: color.primarySoft },
  bubble: {
    flex: 1,
    borderRadius: radius.tile,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    gap: space['3xs'],
  },
  tail: {
    position: 'absolute',
    start: -9,
    top: '50%',
    marginTop: -9,
    width: 0,
    height: 0,
    borderTopWidth: 9,
    borderBottomWidth: 9,
    borderRightWidth: 10,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  name: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.primaryInk },
  message: { fontFamily: font.bodyMedium, fontSize: text.body - 1, lineHeight: leading.body - 2, color: color.ink },
  detail: { fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.muted },
  action: { flexDirection: 'row', alignItems: 'center', gap: space['3xs'], marginTop: space['2xs'] },
  actionText: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.primaryInk },
  pressed: { opacity: 0.85 },
});
