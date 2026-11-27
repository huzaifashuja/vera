import { ChevronRight } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import type { Entry } from '../../agent/types';
import { t } from '../../i18n';
import { color, font, hitTarget, leading, space, text } from '../../theme';
import { Card } from '../../ui/Card';
import { MascotImage, type MascotPose } from '../../ui/MascotImage';
import { openLumi } from './openLumi';

const FACE = 40;

/**
 * "Ask Lumi about this" under a chart or a section: Lumi's face, the question, a chevron. A tap
 * opens the chat and sends the question at once. A card of its own on linen, never inside another.
 */
export function AskLumiRow({
  question,
  title = t.lumi.touch.askAbout,
  pose = 'study',
  entry = 'chat',
}: {
  question: string;
  title?: string;
  pose?: MascotPose;
  entry?: Entry;
}) {
  return (
    <Card
      onPress={() => openLumi({ entry, prompt: question })}
      accessibilityLabel={`${title}. ${question}`}
      accessibilityHint={t.lumi.touch.askAboutHint}
      pad={0}
    >
      <View style={styles.row}>
        <MascotImage size={FACE} pose={pose} variant="face" style={styles.face} />
        <View style={styles.text}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.question} numberOfLines={2}>
            {question}
          </Text>
        </View>
        <ChevronRight size={20} color={color.muted} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: hitTarget + space.sm, paddingHorizontal: space.md, paddingVertical: space.sm },
  face: { borderRadius: FACE / 2, borderWidth: 1.5, borderColor: color.primary, backgroundColor: color.primarySoft },
  text: { flex: 1, gap: space['3xs'] },
  title: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.primaryInk },
  question: { fontFamily: font.body, fontSize: text.body, lineHeight: leading.body, color: color.ink },
});
