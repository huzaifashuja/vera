import { useFocusEffect, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MessageCircle, Sparkles, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BREAKS, type BreakId } from '../../breaks/catalog';
import { loadBreakContext } from '../../breaks/context';
import { levelFor, suggestBreaks, type BreakContext, type Suggestion } from '../../breaks/engine';
import { tap } from '../../breaks/ui/haptics';
import { IconButton } from '../../breaks/ui/IconButton';
import { reasonText } from '../../breaks/ui/present';
import { StudyLinks } from '../../breaks/ui/StudyLinks';
import { BREAK_VISUAL } from '../../breaks/ui/visual';
import { t } from '../../i18n';
import { navigationRef, type RootParamList } from '../../navigation/types';
import { useApp } from '../../state/AppState';
import { color, font, hitTarget, leading, radius, space, text, tracking } from '../../theme';
import { Button, Chip, ErrorState, IconBadge, ListGroup, ListItem, NightCard, Reveal, Screen, SectionHeader, Skeleton } from '../../ui';
import { MascotTip } from '../../ui/MascotTip';
import type { MascotPose } from '../../ui/MascotImage';

type Nav = NativeStackNavigationProp<RootParamList, 'Breaks'>;

/**
 * Lumi suggests a break. The engine ranks the four from the user's own data (the open session,
 * today's totals, the hour, goals and how past breaks went); the top one gets the hero card with
 * its reasons and the research behind it, the others sit below as rows. Starting a break replaces
 * this screen, so Done on the result returns to wherever the user came from.
 */
/** Lumi's pose for the suggested break: singing for Breathe, running for Stretch, playful for the games. */
const HUB_POSE: Record<BreakId, MascotPose> = {
  oasis_blocks: 'playful',
  breathe: 'singing',
  stretch: 'running',
  find_suki: 'playful',
};

export default function BreakHubScreen({ embedded = false }: { embedded?: boolean } = {}) {
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootParamList, 'Breaks'>>();
  const trigger = route.params?.trigger;
  const { settings } = useApp();
  const s = t.breaks;

  const [ctx, setCtx] = useState<BreakContext | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setCtx(await loadBreakContext(settings));
    } catch (e) {
      console.warn('[breaks] context failed', e);
      setFailed(true);
    }
  }, [settings]);

  useEffect(() => {
    if (!embedded) void load();
  }, [load, embedded]);
  // As a tab the screen stays mounted, so it reloads each time it is shown (levels and history move).
  useFocusEffect(
    useCallback(() => {
      if (embedded) void load();
    }, [embedded, load]),
  );

  const ranked = useMemo<Suggestion[]>(() => (ctx ? suggestBreaks(ctx) : []), [ctx]);
  const levels = useMemo(() => {
    const out = {} as Record<BreakId, number>;
    if (ctx) for (const sg of ranked) out[sg.id] = levelFor(sg.id, ctx.history, ctx.hour);
    return out;
  }, [ctx, ranked]);

  const start = (id: BreakId) => {
    tap();
    // From the tab the game opens on top, and Done comes back to the tab.
    if (embedded) navigationRef.navigate('Break', { id, trigger: 'tab' });
    else navigation.replace('Break', { id, trigger });
  };
  // Opened from a link with nothing underneath: close to Today.
  const close = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Tabs'));

  const top = ranked[0];
  const others = ranked.slice(1);

  return (
    <View style={styles.root}>
      <Screen contentStyle={styles.content}>
        {embedded ? null : (
          <View style={styles.bar}>
            <IconButton icon={X} accessibilityLabel={s.hub.close} onPress={close} />
          </View>
        )}

        <View style={styles.head}>
          <Text accessibilityRole="header" style={styles.title}>
            {s.hubTitle}
          </Text>
          <Text style={styles.subtitle}>{s.hub.subtitle}</Text>
        </View>

        {failed ? (
          <ErrorState title={s.hub.errorTitle} body={s.hub.errorBody} retryLabel={s.hub.retry} onRetry={() => void load()} />
        ) : !ctx || !top ? (
          <View style={styles.loading} accessible accessibilityLabel={s.hub.loading} accessibilityRole="progressbar">
            <Skeleton height={76} style={styles.skelRound} />
            <Skeleton height={260} style={styles.skelCard} />
            <Skeleton height={72} style={styles.skelRow} />
            <Skeleton height={72} style={styles.skelRow} />
          </View>
        ) : (
          <>
            <Reveal index={0}>
              <MascotTip message={s.hub.suki[top.id]} pose={HUB_POSE[top.id]} />
            </Reveal>

            <Reveal index={1}>
              <TopCard suggestion={top} level={levels[top.id]} onStart={() => start(top.id)} />
            </Reveal>

            {others.length ? (
              <Reveal index={2} style={styles.section}>
                <SectionHeader title={s.hub.another} />
                <ListGroup>
                  {others.map((o) => {
                    const v = BREAK_VISUAL[o.id];
                    const name = s.names[o.id];
                    const meta = s.hub.rowMeta(BREAKS[o.id].minutes, levels[o.id]);
                    return (
                      <ListItem
                        key={o.id}
                        icon={v.icon}
                        fg={v.fg}
                        bg={v.bg}
                        title={name.title}
                        subtitle={`${name.about} ${meta}.`}
                        chevron
                        onPress={() => start(o.id)}
                        accessibilityLabel={`${name.title}. ${name.about} ${meta}.`}
                        accessibilityHint={s.hub.rowHint}
                      />
                    );
                  })}
                </ListGroup>
              </Reveal>
            ) : null}

            {/* Not sure which break fits: Lumi's chat, which can also start one. */}
            <Reveal index={3}>
              <ListGroup>
                <ListItem
                  icon={MessageCircle}
                  fg={color.primaryInk}
                  bg={color.primarySoft}
                  title={t.lumi.entry.talk}
                  subtitle={t.lumi.entry.hubRow}
                  onPress={() => navigationRef.navigate('Lumi', { entry: 'chat' })}
                  chevron
                />
              </ListGroup>
            </Reveal>

            {ctx.history.length ? (
              <Reveal index={4} style={styles.section}>
                <SectionHeader title={s.hub.recentTitle} />
                <ListGroup>
                  {ctx.history.slice(0, 5).map((r) => {
                    const v = BREAK_VISUAL[r.game];
                    const when = new Date(r.startedAt).toLocaleString(undefined, {
                      weekday: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    });
                    return (
                      <ListItem
                        key={r.startedAt}
                        icon={v.icon}
                        fg={v.fg}
                        bg={v.bg}
                        title={s.names[r.game].title}
                        subtitle={s.hub.recentRow(r.level, r.completed, when)}
                      />
                    );
                  })}
                </ListGroup>
              </Reveal>
            ) : null}
          </>
        )}
      </Screen>

    </View>
  );
}

/** The suggested break: what it is, why now (measured), what the research found, and its Start button. */
function TopCard({ suggestion, level, onStart }: { suggestion: Suggestion; level: number; onStart: () => void }) {
  const s = t.breaks;
  const info = BREAKS[suggestion.id];
  const v = BREAK_VISUAL[suggestion.id];
  const reasons = suggestion.reasons.length ? suggestion.reasons.map(reasonText) : [s.hub.noReason];
  return (
    <NightCard>
      <View style={styles.cardTop}>
        <IconBadge icon={v.icon} fg={v.fg} bg={v.bg} size={44} shape="circle" />
        <View style={styles.chips}>
          <Chip label={s.hub.minutes(info.minutes)} fg={color.onNight} bg={color.night2} />
          <Chip label={s.hub.level(level)} fg={color.onNight} bg={color.night2} />
        </View>
      </View>

      <View style={styles.cardHead}>
        <Text style={styles.cardKicker}>{s.hub.sukiLabel}</Text>
        <Text style={styles.cardTitle} accessibilityRole="header">
          {s.names[suggestion.id].title}
        </Text>
        <Text style={styles.cardAbout}>{s.names[suggestion.id].about}</Text>
      </View>

      <View style={styles.reasons}>
        {reasons.map((r) => (
          <View key={r} style={styles.reason}>
            <Sparkles size={16} color={color.primaryGlow} strokeWidth={2} />
            <Text style={styles.reasonText}>{r}</Text>
          </View>
        ))}
      </View>

      <View style={styles.rule} />

      <View style={styles.evidence}>
        <Text style={styles.finding}>{info.evidence.finding}</Text>
        <Text style={styles.source}>{info.evidence.source}</Text>
        <StudyLinks refs={info.evidence.refs} surface="night" />
      </View>

      {/* Start belongs to the break Lumi picked, so it sits in Lumi's card rather than at the screen's foot. */}
      <Button
        label={s.hub.start}
        accessibilityLabel={s.hub.startA11y(s.names[suggestion.id].title, info.minutes)}
        onPress={onStart}
        style={styles.cta}
      />
    </NightCard>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.paper },
  content: { gap: space.lg },
  bar: { flexDirection: 'row', marginStart: -space['2xs'] },
  head: { gap: space['2xs'], marginTop: -space.xs },
  title: { fontFamily: font.display, fontSize: text.title, lineHeight: leading.title, letterSpacing: tracking.title, color: color.ink },
  subtitle: { fontFamily: font.body, fontSize: text.body, lineHeight: leading.body, color: color.ink2 },
  section: { gap: space.xs },

  loading: { gap: space.lg },
  skelRound: { borderRadius: radius.tile },
  skelCard: { borderRadius: radius.card + 4 },
  skelRow: { borderRadius: radius.card },

  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  chips: { flexDirection: 'row', gap: space.xs },
  cardHead: { gap: space['3xs'] },
  cardKicker: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.primaryGlow },
  cardTitle: { fontFamily: font.display, fontSize: text.display, lineHeight: leading.display, letterSpacing: tracking.title, color: color.onNight },
  cardAbout: { fontFamily: font.body, fontSize: text.body, lineHeight: leading.body, color: color.onNightMuted },
  reasons: { gap: space.xs },
  reason: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xs },
  reasonText: { flex: 1, fontFamily: font.bodyMedium, fontSize: text.body, lineHeight: leading.body, color: color.onNight, marginTop: -space['3xs'] },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: color.nightLine },
  evidence: { gap: space['2xs'] },
  finding: { fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.onNight },
  source: { fontFamily: font.body, fontSize: text.xs, lineHeight: leading.xs, color: color.onNightMuted },

  cta: { minHeight: hitTarget + space.xs, marginTop: space.xs },
});
