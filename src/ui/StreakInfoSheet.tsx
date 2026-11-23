import { CalendarCheck, Hourglass, RotateCcw, Snowflake, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { t } from '../i18n';
import { weekdayLong } from '../streak/dayKey';
import type { StreakState, StripDay } from '../streak/streakEngine';
import { RULES, standing } from '../streak/streakInfo';
import { color, font, leading, radius, space, text } from '../theme';
import { Card } from './Card';
import { IconBadge } from './IconBadge';
import { InfoSheet } from './InfoSheet';
import { StreakDot, TodayMark, type DayProgress } from './StreakDot';

/** What the user's own streak is doing now, in one or two sentences. */
function nowText(state: StreakState, today: string): string {
  const y = t.today.streakInfo.you;
  const st = standing(state, today);
  if (st.kind === 'start') return y.start;
  if (st.kind === 'paused') return y.paused(st.days, st.daysLeft <= 1 ? y.byToday : y.byDay(weekdayLong(st.until)));
  return `${y.freezes(st.freezes, RULES.maxFreezes)} ${st.nextIn == null ? y.full : y.nextIn(st.nextIn)}`;
}

function Rule({ icon, title, body }: { icon: LucideIcon; title: string; body: string }) {
  return (
    <View style={styles.rule} accessible accessibilityLabel={`${title}. ${body}`}>
      <IconBadge icon={icon} fg={color.primaryInk} bg={color.primarySoft} size={40} />
      <View style={styles.ruleText}>
        <Text style={styles.ruleTitle}>{title}</Text>
        <Text style={styles.body}>{body}</Text>
      </View>
    </View>
  );
}

/** The circles from the card, each with what it means, on the card's own dark colour. */
const LEGEND: { key: keyof typeof t.today.streakInfo.circles; day: StripDay; progress?: DayProgress }[] = [
  { key: 'done', day: { day: 'x', status: 'done', done: true } },
  { key: 'part', day: { day: 'x', status: 'done', done: true }, progress: { done: 1, planned: 3 } },
  { key: 'today', day: { day: 'x', status: 'today', done: false }, progress: { done: 0, planned: 3 } },
  { key: 'freeze', day: { day: 'x', status: 'freeze', done: false } },
  { key: 'repaired', day: { day: 'x', status: 'repaired', done: false } },
  { key: 'none', day: { day: 'x', status: 'missed', done: false } },
];

/**
 * "How your streak works", opened from the info button or the freeze chip on the streak card:
 * the user's own streak right now, the four rules in plain words with the engine's real numbers,
 * a short example and what each circle means.
 */
export function StreakInfoSheet({
  visible,
  onClose,
  state,
  today,
}: {
  visible: boolean;
  onClose: () => void;
  state: StreakState;
  today: string;
}) {
  const s = t.today.streakInfo;
  return (
    <InfoSheet visible={visible} title={s.title} closeLabel={s.close} closeA11y={s.closeA11y} onClose={onClose}>
      <Card>
        <Text style={styles.kicker}>{s.youTitle}</Text>
        <Text style={styles.now}>{nowText(state, today)}</Text>
      </Card>

      <View style={styles.rules}>
        <Rule icon={CalendarCheck} title={s.rules.dayTitle} body={s.rules.day} />
        <Rule icon={Snowflake} title={s.rules.freezeTitle} body={s.rules.freeze(RULES.freezeEvery, RULES.maxFreezes)} />
        <Rule icon={Hourglass} title={s.rules.pauseTitle} body={s.rules.pause(RULES.repairDays)} />
        <Rule icon={RotateCcw} title={s.rules.resetTitle} body={s.rules.reset(RULES.repairDays)} />
      </View>

      <View style={styles.example}>
        <Text style={styles.ruleTitle}>{s.exampleTitle}</Text>
        <Text style={styles.body}>{s.example}</Text>
      </View>

      <View style={styles.legend} accessible accessibilityLabel={`${s.circlesTitle}. ${LEGEND.map((l) => s.circles[l.key]).join('. ')}`}>
        <Text style={styles.legendTitle}>{s.circlesTitle}</Text>
        {LEGEND.map((l) => (
          <View key={l.key} style={styles.legendRow}>
            <View style={styles.legendDot}>
              <StreakDot day={l.day} progress={l.progress} />
              {l.key === 'today' ? <TodayMark on /> : null}
            </View>
            <Text style={styles.legendText}>{s.circles[l.key]}</Text>
          </View>
        ))}
      </View>
    </InfoSheet>
  );
}

const styles = StyleSheet.create({
  kicker: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.primaryInk },
  now: { fontFamily: font.bodyMedium, fontSize: text.body, lineHeight: leading.body, color: color.ink, marginTop: space['2xs'] },
  rules: { gap: space.md },
  rule: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  ruleText: { flex: 1, gap: space['3xs'] },
  ruleTitle: { fontFamily: font.bodyMedium, fontSize: text.body, lineHeight: leading.body, color: color.ink },
  body: { fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.ink2 },
  example: { gap: space['3xs'], paddingHorizontal: space['2xs'] },
  legend: { backgroundColor: color.night, borderRadius: radius.tile, padding: space.md, gap: space.sm },
  legendTitle: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.primaryGlow },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  legendDot: { width: 40, alignItems: 'center' },
  legendText: { flex: 1, fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.onNight },
});
