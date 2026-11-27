import { ArrowUp, MessageCircle } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { t } from '../../i18n';
import { color, font, hitTarget, leading, radius, space, text } from '../../theme';
import { Card } from '../../ui/Card';
import { MascotImage, type MascotPose } from '../../ui/MascotImage';
import { openLumi } from '../lumi/openLumi';
import { todayContextLine, todaySuggestions, type TodayContext } from '../lumi/touchpoints';

type Props = {
  /** Lumi's line for this moment (repair, a milestone, the day's nudge), or null for the idle line. */
  message: string | null;
  detail?: string;
  pose: MascotPose;
  /** Warm peach card for repair and a restored streak. */
  tone: 'surface' | 'accent';
  bob?: boolean;
  context: TodayContext;
};

const FACE = 64;
/** Visual height of a question chip; hitSlop brings the touch area to 48dp. */
const CHIP = 40;

/**
 * Lumi on Today: Lumi's face and line for the moment, one line of today's real numbers, two or
 * three questions that open the chat and ask at once, and an "Ask Lumi anything" field that opens
 * the chat with the keyboard up. One card, nothing inside it is another card.
 */
export function LumiToday({ message, detail, pose, tone, bob, context }: Props) {
  const s = t.lumi.touch;
  const line = message ?? s.idle;
  const facts = todayContextLine(context);
  const asks = todaySuggestions(context);
  const warm = tone === 'accent';
  const said = [`${t.mascot.name}: ${line}`, detail, facts].filter(Boolean).join(' ');

  return (
    <Card tone={tone} pad={space.md} style={styles.card}>
      <View style={styles.top} accessible accessibilityRole="text" accessibilityLabel={said}>
        <MascotImage size={FACE} pose={pose} variant="face" bob={bob} style={styles.face} />
        <View style={styles.text}>
          <Text style={styles.name}>{t.mascot.name}</Text>
          <Text style={styles.message}>{line}</Text>
          {detail ? <Text style={styles.detail}>{detail}</Text> : null}
        </View>
      </View>

      {facts ? (
        <View style={[styles.facts, warm && styles.factsWarm]} importantForAccessibility="no-hide-descendants">
          <Text style={styles.factsText}>{facts}</Text>
        </View>
      ) : null}

      <View style={styles.chips} accessibilityLabel={s.chipsA11y}>
        {asks.map((q) => (
          <Pressable
            key={q}
            accessibilityRole="button"
            accessibilityLabel={q}
            accessibilityHint={s.chipHint}
            onPress={() => openLumi({ entry: 'today', prompt: q })}
            hitSlop={{ top: (hitTarget - CHIP) / 2, bottom: (hitTarget - CHIP) / 2 }}
            android_ripple={{ color: color.primaryGlow }}
            style={({ pressed }) => [styles.chip, warm && styles.chipWarm, pressed && styles.chipPressed]}
          >
            <Text style={styles.chipText} numberOfLines={1}>
              {q}
            </Text>
          </Pressable>
        ))}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={s.ask}
        accessibilityHint={s.askHint}
        onPress={() => openLumi({ entry: 'today', focus: true })}
        android_ripple={{ color: color.hairline }}
        style={({ pressed }) => [styles.ask, pressed && styles.askPressed]}
      >
        <MessageCircle size={18} color={color.muted} strokeWidth={2} />
        <Text style={styles.askText} numberOfLines={1}>
          {s.ask}
        </Text>
        <View style={styles.askSend}>
          <ArrowUp size={16} color={color.onPrimary} strokeWidth={2.4} />
        </View>
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  face: { borderRadius: FACE / 2, borderWidth: 2, borderColor: color.primary, backgroundColor: color.primarySoft },
  text: { flex: 1, gap: space['3xs'] },
  name: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.primaryInk },
  message: { fontFamily: font.bodyMedium, fontSize: text.body, lineHeight: leading.body, color: color.ink },
  detail: { fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.muted },

  facts: { borderRadius: radius.chip, backgroundColor: color.surfaceSunk, paddingHorizontal: space.sm, paddingVertical: space.xs },
  factsWarm: { backgroundColor: color.surface },
  factsText: { fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.ink2 },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  chip: {
    height: CHIP,
    justifyContent: 'center',
    paddingHorizontal: space.sm + 2,
    borderRadius: radius.pill,
    backgroundColor: color.primarySoft,
    overflow: 'hidden',
  },
  chipWarm: { backgroundColor: color.surface },
  chipPressed: { backgroundColor: color.primaryGlow },
  chipText: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.primaryInk },

  ask: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: hitTarget,
    paddingStart: space.md,
    paddingEnd: space['2xs'],
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.rule,
    backgroundColor: color.surface,
    overflow: 'hidden',
  },
  askPressed: { backgroundColor: color.paper2 },
  askText: { flex: 1, fontFamily: font.body, fontSize: text.body, lineHeight: leading.body, color: color.muted },
  askSend: {
    width: hitTarget - space.xs,
    height: hitTarget - space.xs,
    borderRadius: radius.pill,
    backgroundColor: color.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
