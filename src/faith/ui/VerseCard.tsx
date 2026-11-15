import { StyleSheet, Text, View } from 'react-native';

import { t } from '../../i18n';
import { color, font, leading, space, text } from '../../theme';
import { Card } from '../../ui/Card';
import { arabicText, englishText, reference } from '../pick';
import type { Verse } from '../verses';

/**
 * One verse: the Arabic (Amiri, right to left), the English under it and the reference.
 * `today` is the quiet card under Suki's message; `break` is the smaller one after a break.
 * Text is shown exactly as stored in verses.ts.
 */
export function VerseCard({ verse, variant = 'today' }: { verse: Verse; variant?: 'today' | 'break' }) {
  const small = variant === 'break';
  const s = t.faith.card;
  const ref = reference(verse);
  const english = englishText(verse);
  return (
    <Card tone={small ? 'sunk' : 'surface'} flat={small} pad={small ? space.md : space.lg} style={styles.card}>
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
        accessible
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
  title: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.brassInk },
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
  ref: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.brassInk },
  note: { fontFamily: font.body, fontSize: text.xs, lineHeight: leading.xs, color: color.muted },
});
