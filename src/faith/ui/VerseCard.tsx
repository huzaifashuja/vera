import { StyleSheet, Text, View } from 'react-native';

import { t } from '../../i18n';
import { color, font, leading, space, text } from '../../theme';
import { Card } from '../../ui/Card';
import { arabicText, englishText, reference } from '../pick';
import type { Verse } from '../verses';

/**
 * One verse: the Arabic (Amiri, right to left), the English under it and the reference.
 * `today` is the quiet card under Lumi's message; `break` is the smaller one after a break.
 * Text is shown exactly as stored in verses.ts.
 */
export function VerseCard({
  verse,
  variant = 'today',
  onPress,
}: {
  verse: Verse;
  variant?: 'today' | 'break';
  /** Optional tap action (none in Vera: the verse is text only, no recitation). */
  onPress?: () => void;
}) {
  const small = variant === 'break';
  const s = t.faith.card;
  const ref = reference(verse);
  const english = englishText(verse);
  return (
    // Both variants are the same raised white card as the result card on a break's result screen.
    <Card
      tone="surface"
      pad={space.lg}
      style={styles.card}
      onPress={onPress}
      accessibilityLabel={onPress ? (small ? s.breakA11y(ref, english) : s.a11y(ref, english)) : undefined}
      accessibilityHint={onPress ? s.openHint : undefined}
    >
      <Text style={styles.title} accessibilityRole="header">
        {small ? s.breakTitle : s.title}
      </Text>
      {verse.basmala ? (
        <Text style={[styles.arabic, styles.basmala]} accessibilityLanguage="ar">
          {verse.basmala}
        </Text>
      ) : null}
      <Text
        style={[styles.arabic, small ? styles.arabicSm : styles.arabicLg]}
        accessibilityLanguage="ar"
        // Screen readers get the Arabic in Arabic; the English and reference follow as their own lines.
      >
        {arabicText(verse)}
      </Text>
      <View
        // When the card is a button it is read as one; otherwise the English and reference are their own line.
        accessible={!onPress}
        accessibilityLabel={small ? s.breakA11y(ref, english) : s.a11y(ref, english)}
        style={styles.english}
      >
        <Text style={small ? styles.englishSm : styles.englishLg}>{english}</Text>
        <Text style={styles.ref}>{ref}</Text>
        {small ? null : <Text style={styles.note}>{s.translation}</Text>}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm },
  title: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.primaryInk },
  arabic: {
    fontFamily: font.arabic,
    color: color.ink,
    writingDirection: 'rtl',
    textAlign: 'right',
  },
  basmala: { fontSize: text.arabicSm, lineHeight: leading.arabicSm, textAlign: 'center', color: color.ink2 },
  arabicLg: { fontSize: text.arabic, lineHeight: leading.arabic },
  arabicSm: { fontSize: text.arabicSm, lineHeight: leading.arabicSm },
  english: { gap: space['2xs'] },
  englishLg: { fontFamily: font.body, fontSize: text.body, lineHeight: leading.body, color: color.ink2 },
  englishSm: { fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.ink2 },
  ref: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.primaryInk },
  note: { fontFamily: font.body, fontSize: text.xs, lineHeight: leading.xs, color: color.muted },
});
