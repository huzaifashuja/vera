import { X } from 'lucide-react-native';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '../../i18n';
import { color, font, hitTarget, leading, space, text, tracking } from '../../theme';
import { Button, Card, Chip, IconBadge, NightCard, Reveal, SectionHeader } from '../../ui';
import { BREAKS, type BreakId } from '../catalog';
import type { Round } from '../engine';
import { IconButton } from './IconButton';
import { roundGoal } from './present';
import { StudyLinks } from './StudyLinks';
import { BREAK_VISUAL } from './visual';

/**
 * Shown before every break: what it is, how to play it step by step, what this round asks for
 * (from the round the engine built, so the numbers are the real ones) and the research behind it.
 * Nothing is timed or stored until Start.
 */
export function BreakIntro({
  id,
  round,
  level,
  onStart,
  onClose,
}: {
  id: BreakId;
  round: Round;
  level: number;
  onStart: () => void;
  onClose: () => void;
}) {
  const s = t.breaks;
  const insets = useSafeAreaInsets();
  const info = BREAKS[id];
  const v = BREAK_VISUAL[id];
  const name = s.names[id];
  const steps = s.intro.steps[id];

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + space.xs }]}>
        <View style={styles.bar}>
          <IconButton icon={X} accessibilityLabel={s.intro.close} onPress={onClose} />
        </View>

        <Reveal index={0}>
          <NightCard>
            <View style={styles.heroTop}>
              <IconBadge icon={v.icon} fg={v.fg} bg={v.bg} size={44} shape="circle" />
              <View style={styles.chips}>
                <Chip label={s.hub.minutes(info.minutes)} fg={color.onNight} bg={color.night2} />
                <Chip label={s.hub.level(level)} fg={color.onNight} bg={color.night2} />
              </View>
            </View>
            <Text style={styles.title} accessibilityRole="header">
              {name.title}
            </Text>
            <Text style={styles.about}>{name.about}</Text>
          </NightCard>
        </Reveal>

        <Reveal index={1} style={styles.section}>
          <SectionHeader title={s.intro.howTitle} />
          <Card>
            <View style={styles.steps}>
              {steps.map((line, i) => (
                <View
                  key={line}
                  style={styles.step}
                  accessible
                  accessibilityLabel={s.intro.stepA11y(i + 1, steps.length, line)}
                >
                  <View style={styles.num}>
                    <Text style={styles.numText}>{i + 1}</Text>
                  </View>
                  <Text style={styles.stepText}>{line}</Text>
                </View>
              ))}
            </View>
          </Card>
        </Reveal>

        <Reveal index={2} style={styles.section}>
          <SectionHeader title={s.intro.roundTitle} />
          <Card>
            <Text style={styles.goal}>{roundGoal(round)}</Text>
            <Text style={styles.note}>{s.intro.stopAnytime}</Text>
          </Card>
        </Reveal>

        <Reveal index={3} style={styles.section}>
          <SectionHeader title={s.intro.whyTitle} />
          <Card>
            <Text style={styles.finding}>{info.evidence.finding}</Text>
            <Text style={styles.source}>{info.evidence.source}</Text>
            <StudyLinks refs={info.evidence.refs} />
          </Card>
        </Reveal>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>
        <Button variant="secondary" label={s.intro.notNow} onPress={onClose} style={styles.half} />
        <Button label={s.intro.start} accessibilityLabel={s.intro.startA11y(name.title)} onPress={onStart} style={styles.half} />
      </View>
    </View>
  );
}

const NUM = 28;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.paper },
  content: { paddingHorizontal: space.md, paddingBottom: space.lg, gap: space.lg },
  bar: { flexDirection: 'row', marginStart: -space['2xs'] },
  section: { gap: space.xs },

  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  chips: { flexDirection: 'row', gap: space.xs },
  title: { fontFamily: font.display, fontSize: text.display, lineHeight: leading.display, letterSpacing: tracking.title, color: color.onNight },
  about: { fontFamily: font.body, fontSize: text.body, lineHeight: leading.body, color: color.onNightMuted },

  steps: { gap: space.md },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  num: { width: NUM, height: NUM, borderRadius: NUM / 2, backgroundColor: color.primarySoft, alignItems: 'center', justifyContent: 'center' },
  numText: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.primaryInk, fontVariant: ['tabular-nums'] },
  stepText: { flex: 1, fontFamily: font.body, fontSize: text.body, lineHeight: leading.body, color: color.ink },

  goal: { fontFamily: font.bodyMedium, fontSize: text.body, lineHeight: leading.body, color: color.ink },
  note: { fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.muted, marginTop: space.xs },
  finding: { fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.ink2 },
  source: { fontFamily: font.body, fontSize: text.xs, lineHeight: leading.xs, color: color.muted, marginTop: space['2xs'] },

  footer: { flexDirection: 'row', gap: space.sm, paddingHorizontal: space.md, paddingTop: space.sm, backgroundColor: color.paper },
  half: { flex: 1, minHeight: hitTarget + space.xs },
});
