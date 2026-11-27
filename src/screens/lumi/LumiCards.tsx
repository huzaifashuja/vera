import { ArrowRight, Bell, BookOpen, CircleCheck, Circle, ExternalLink, Flame, Snowflake, Sparkles } from 'lucide-react-native';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import type { ToolCard } from '../../agent/types';
import { BREAK_IDS, type BreakId } from '../../breaks/catalog';
import { BREAK_VISUAL } from '../../breaks/ui/visual';
import { t } from '../../i18n';
import { color, font, goalTint, hitTarget, leading, radius, space, text, tracking, type GoalKey } from '../../theme';
import { Button, Card, Chip, IconBadge } from '../../ui';
import { timeOfDay } from './present';
import { SupportCard } from './SupportCard';
import { UsageChart } from './UsageChart';

type Props = {
  card: ToolCard;
  /** Opens a break game from a break card. */
  onStartBreak: (id: BreakId) => void;
};

const c = () => t.lumi.cards;

/** One rich result under a Lumi bubble. Each is a white card on linen, never inside another card. */
export function LumiCard({ card, onStartBreak }: Props) {
  switch (card.type) {
    case 'usage':
      return <UsageCard card={card} />;
    case 'split':
      return <SplitCard card={card} />;
    case 'plan':
      return <PlanCard card={card} />;
    case 'streak':
      return <StreakCard card={card} />;
    case 'break':
      return <BreakCard card={card} onStart={onStartBreak} />;
    case 'limit':
      return <LimitCard card={card} />;
    case 'reminder':
      return <ReminderCard card={card} />;
    case 'research':
      return <ResearchCard card={card} />;
    case 'memory':
      return <MemoryCard card={card} />;
    case 'support':
      return <SupportCard card={card} />;
    default:
      return null;
  }
}

function Title({ children }: { children: string }) {
  return (
    <Text style={styles.title} accessibilityRole="header">
      {children}
    </Text>
  );
}

function UsageCard({ card }: { card: Extract<ToolCard, { type: 'usage' }> }) {
  const format = (v: number) => (card.unit === 'min' ? c().min(v) : c().videos(v));
  return (
    <Card style={styles.card}>
      <Title>{card.title}</Title>
      <UsageChart days={card.days} format={format} />
      {card.note ? <Text style={styles.note}>{card.note}</Text> : null}
    </Card>
  );
}

const SPLIT_FILLS = [color.accent, color.primary, color.sage, color.sleep] as const;

function SplitCard({ card }: { card: Extract<ToolCard, { type: 'split' }> }) {
  const parts = card.parts.filter((p) => Number.isFinite(p.value) && p.value > 0);
  const total = parts.reduce((s, p) => s + p.value, 0);
  return (
    <Card style={styles.card}>
      <Title>{card.title}</Title>
      <View
        style={styles.splitBar}
        accessible
        accessibilityRole="image"
        accessibilityLabel={card.parts.map((p) => `${p.label} ${p.value.toLocaleString()}`).join(', ')}
      >
        {total > 0 ? (
          parts.map((p, i) => (
            <View key={p.label} style={{ flex: p.value / total, backgroundColor: SPLIT_FILLS[i % SPLIT_FILLS.length] }} />
          ))
        ) : (
          <View style={styles.splitEmpty} />
        )}
      </View>
      <View style={styles.legend} importantForAccessibility="no-hide-descendants">
        {card.parts.map((p) => {
          const i = parts.indexOf(p);
          return (
            <View key={p.label} style={styles.legendRow}>
              <View style={[styles.swatch, { backgroundColor: i >= 0 ? SPLIT_FILLS[i % SPLIT_FILLS.length] : color.paper3 }]} />
              <Text style={styles.legendLabel}>{p.label}</Text>
              <Text style={styles.legendValue}>{p.value.toLocaleString()}</Text>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

function PlanCard({ card }: { card: Extract<ToolCard, { type: 'plan' }> }) {
  const done = card.actions.filter((a) => a.done).length;
  return (
    <Card style={styles.card}>
      <View style={styles.rowBetween}>
        <Title>{c().planTitle}</Title>
        <Chip label={c().planDone(done, card.actions.length)} fg={color.primaryInk} bg={color.primarySoft} />
      </View>
      <View style={styles.list}>
        {card.actions.map((a, i) => {
          const tint = goalTint[a.behavior as GoalKey];
          const Tick = a.done ? CircleCheck : Circle;
          return (
            <View
              key={a.id}
              style={[styles.planRow, i > 0 && styles.divider]}
              accessible
              accessibilityLabel={`${a.title}, ${c().minutes(a.minutes)}, ${a.done ? c().done : c().notDone}`}
            >
              <Tick size={22} color={a.done ? color.primary : color.muted} strokeWidth={a.done ? 2.4 : 1.8} />
              <Text style={[styles.planTitle, a.done && styles.planDone]} numberOfLines={2}>
                {a.title}
              </Text>
              <Chip label={c().minutes(a.minutes)} fg={tint?.fg ?? color.ink2} bg={tint?.bg ?? color.paper2} />
            </View>
          );
        })}
      </View>
    </Card>
  );
}

function StreakCard({ card }: { card: Extract<ToolCard, { type: 'streak' }> }) {
  return (
    <Card style={styles.card}>
      <View style={styles.streakTop} accessible accessibilityLabel={`${c().streakTitle}: ${card.current} ${c().streakDays(card.current)}. ${c().longest(card.longest)}. ${c().freezes(card.freezes)}.`}>
        <IconBadge icon={Flame} fg={color.accentInk} bg={color.accentSoft} size={44} shape="circle" />
        <View style={styles.flex}>
          <Text style={styles.kicker}>{c().streakTitle}</Text>
          <View style={styles.streakFigure}>
            <Text style={styles.heroNum}>{card.current}</Text>
            <Text style={styles.heroUnit}>{c().streakDays(card.current)}</Text>
          </View>
        </View>
      </View>
      <View style={styles.chips} importantForAccessibility="no-hide-descendants">
        <Chip label={c().longest(card.longest)} fg={color.ink2} bg={color.paper2} />
        <Chip label={c().freezes(card.freezes)} icon={Snowflake} fg={color.sleep} bg={color.sleepSoft} />
      </View>
    </Card>
  );
}

function BreakCard({ card, onStart }: { card: Extract<ToolCard, { type: 'break' }>; onStart: (id: BreakId) => void }) {
  const id = (BREAK_IDS as string[]).includes(card.id) ? (card.id as BreakId) : null;
  const v = id ? BREAK_VISUAL[id] : null;
  return (
    <Card style={styles.card}>
      <View style={styles.breakTop}>
        <IconBadge icon={v?.icon ?? Sparkles} fg={v?.fg ?? color.primaryInk} bg={v?.bg ?? color.primarySoft} size={44} shape="circle" />
        <View style={styles.flex}>
          <Text style={styles.kicker}>{c().breakKicker}</Text>
          <Text style={styles.breakTitle}>{card.title}</Text>
        </View>
        <Chip label={c().minutes(card.minutes)} fg={color.primaryInk} bg={color.primarySoft} />
      </View>
      {card.reason ? <Text style={styles.body}>{card.reason}</Text> : null}
      {id ? (
        <Button label={c().start} accessibilityLabel={c().startA11y(card.title, card.minutes)} onPress={() => onStart(id)} />
      ) : null}
    </Card>
  );
}

function LimitCard({ card }: { card: Extract<ToolCard, { type: 'limit' }> }) {
  const from = card.from == null ? c().limitNone : `${card.from.toLocaleString()} ${card.unit}`;
  const to = `${card.to.toLocaleString()} ${card.unit}`;
  return (
    <Card style={styles.card}>
      <View accessible accessibilityLabel={c().limitA11y(card.label, from, to)} style={styles.gapSm}>
        <Text style={styles.kicker}>{card.label}</Text>
        <View style={styles.limitRow}>
          <Text style={[styles.limitValue, styles.limitFrom]}>{from}</Text>
          <ArrowRight size={20} color={color.muted} />
          <Text style={styles.limitValue}>{to}</Text>
        </View>
      </View>
    </Card>
  );
}

function ReminderCard({ card }: { card: Extract<ToolCard, { type: 'reminder' }> }) {
  const time = timeOfDay(card.atMin);
  return (
    <Card style={styles.card}>
      <View style={styles.breakTop} accessible accessibilityLabel={c().reminderA11y(time)}>
        <IconBadge icon={Bell} fg={color.primaryInk} bg={color.primarySoft} size={44} shape="circle" />
        <View style={styles.flex}>
          <Text style={styles.kicker}>{c().reminderTitle}</Text>
          <Text style={styles.limitValue}>{time}</Text>
        </View>
      </View>
    </Card>
  );
}

function ResearchCard({ card }: { card: Extract<ToolCard, { type: 'research' }> }) {
  return (
    <Card style={styles.card} pad={0}>
      <View style={styles.padTop}>
        <Title>{c().researchTitle}</Title>
      </View>
      {card.refs.map((r, i) => (
        <Pressable
          key={r.id}
          accessibilityRole="link"
          accessibilityLabel={`${r.short}. ${r.finding}`}
          accessibilityHint={c().researchHint}
          onPress={() => void Linking.openURL(r.url).catch(() => {})}
          android_ripple={{ color: color.hairline }}
          style={({ pressed }) => [styles.refRow, i > 0 && styles.divider, pressed && styles.pressed]}
        >
          <BookOpen size={18} color={color.primaryInk} style={styles.refIcon} />
          <View style={styles.flex}>
            <Text style={styles.refShort}>{r.short}</Text>
            <Text style={styles.body}>{r.finding}</Text>
          </View>
          <ExternalLink size={16} color={color.muted} />
        </Pressable>
      ))}
    </Card>
  );
}

function MemoryCard({ card }: { card: Extract<ToolCard, { type: 'memory' }> }) {
  return (
    <Card style={styles.card}>
      <Title>{c().memoryTitle}</Title>
      {card.facts.length === 0 ? (
        <Text style={styles.note}>{c().memoryEmpty}</Text>
      ) : (
        <View style={styles.list}>
          {card.facts.map((f, i) => (
            <View key={f.id} style={[styles.factRow, i > 0 && styles.divider]}>
              <View style={styles.bullet} />
              <Text style={[styles.body, styles.flex]}>{f.text}</Text>
            </View>
          ))}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm },
  flex: { flex: 1 },
  gapSm: { gap: space['2xs'] },
  title: { fontFamily: font.displayMedium, fontSize: text.body, lineHeight: leading.body, color: color.ink, letterSpacing: tracking.head },
  kicker: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.muted },
  body: { fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.ink2 },
  note: { fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.muted },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  list: { gap: 0 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.hairline },
  pressed: { backgroundColor: color.surfaceSunk },

  splitBar: { flexDirection: 'row', height: space.sm, borderRadius: radius.pill, overflow: 'hidden', backgroundColor: color.paper3, gap: 2 },
  splitEmpty: { flex: 1 },
  legend: { gap: space['2xs'] },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  swatch: { width: space.sm, height: space.sm, borderRadius: space['2xs'] },
  legendLabel: { flex: 1, fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.ink2 },
  legendValue: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.ink, fontVariant: ['tabular-nums'] },

  planRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: hitTarget, paddingVertical: space.xs },
  planTitle: { flex: 1, fontFamily: font.body, fontSize: text.body - 1, lineHeight: leading.body - 2, color: color.ink },
  planDone: { color: color.muted },

  streakTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  streakFigure: { flexDirection: 'row', alignItems: 'baseline', gap: space.xs },
  heroNum: { fontFamily: font.hero, fontSize: text.hero, lineHeight: leading.hero, color: color.ink, letterSpacing: tracking.hero, fontVariant: ['tabular-nums'] },
  heroUnit: { fontFamily: font.bodyMedium, fontSize: text.body, lineHeight: leading.body, color: color.muted },

  breakTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  breakTitle: { fontFamily: font.display, fontSize: text.md, lineHeight: leading.md, color: color.ink },

  limitRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  limitValue: { fontFamily: font.display, fontSize: text.lg, lineHeight: leading.lg, color: color.ink, fontVariant: ['tabular-nums'] },
  limitFrom: { color: color.muted },

  padTop: { paddingHorizontal: space.md, paddingTop: space.md },
  refRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, minHeight: hitTarget, paddingHorizontal: space.md, paddingVertical: space.sm },
  refIcon: { marginTop: 2 },
  refShort: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.primaryInk },

  factRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm, paddingVertical: space.xs },
  bullet: { width: space.xs, height: space.xs, borderRadius: space['2xs'], backgroundColor: color.accent, marginTop: (leading.sm - space.xs) / 2 },
});
