import { ExternalLink } from 'lucide-react-native';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { t } from '../../i18n';
import { doiUrl, type Reference } from '../../research/references';
import { color, font, hitTarget, leading, space, text } from '../../theme';

type Props = {
  refs: readonly Reference[];
  /** Light text for a Deep Charcoal card, forest ink on paper and white cards. */
  surface?: 'night' | 'paper';
};

/**
 * "Read the study" links to the papers behind a break (verified DOIs from
 * src/research/references.ts). One study gets one link; several get a short list by citation.
 */
export function StudyLinks({ refs, surface = 'paper' }: Props) {
  const s = t.breaks.study;
  if (!refs.length) return null;
  const ink = surface === 'night' ? color.primaryGlow : color.primaryInk;
  const open = (ref: Reference) => {
    Linking.openURL(doiUrl(ref)).catch(() => {});
  };
  if (refs.length === 1) {
    return (
      <Link label={s.one} a11y={s.a11y(refs[0].title)} ink={ink} onPress={() => open(refs[0])} />
    );
  }
  return (
    <View>
      <Text style={[styles.head, { color: surface === 'night' ? color.onNightMuted : color.muted }]}>{s.many}</Text>
      {refs.map((r) => (
        <Link key={r.id} label={r.cite} a11y={s.a11y(r.title)} ink={ink} onPress={() => open(r)} />
      ))}
    </View>
  );
}

function Link({ label, a11y, ink, onPress }: { label: string; a11y: string; ink: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={a11y}
      accessibilityHint={t.breaks.study.hint}
      onPress={onPress}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}
    >
      <Text style={[styles.linkText, { color: ink }]} numberOfLines={2}>
        {label}
      </Text>
      <ExternalLink size={16} color={ink} strokeWidth={2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  head: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, marginBottom: space['3xs'] },
  link: { minHeight: hitTarget, flexDirection: 'row', alignItems: 'center', gap: space.xs, alignSelf: 'flex-start' },
  pressed: { opacity: 0.6 },
  linkText: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, textDecorationLine: 'underline', flexShrink: 1 },
});
