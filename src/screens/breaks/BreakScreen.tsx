import { usePreventRemove, useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { MessageCircle, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BREAKS, type BreakId } from '../../breaks/catalog';
import { loadBreakContext } from '../../breaks/context';
import { levelFor, makeRound, type BreakContext, type BreakRecord, type Round } from '../../breaks/engine';
import BreatheGame from '../../breaks/games/BreatheGame';
import FindLumiGame from '../../breaks/games/FindLumiGame';
import OasisBlocksGame from '../../breaks/games/OasisBlocksGame';
import StretchGame from '../../breaks/games/StretchGame';
import type { GameResult } from '../../breaks/types';
import { success } from '../../breaks/ui/haptics';
import { BreakIntro } from '../../breaks/ui/BreakIntro';
import { IconButton } from '../../breaks/ui/IconButton';
import { durationText, nextLevel, resultLine, scoreLine, type LevelChange } from '../../breaks/ui/present';
import { StudyLinks } from '../../breaks/ui/StudyLinks';
import { recordBreak } from '../../db/breaks';
import { pushRecentBreaks } from '../../sync/breaks';
import { BreakVerse, hasBreakVerse } from '../../faith/ui/BreakVerse';
import { t } from '../../i18n';
import type { RootParamList } from '../../navigation/types';
import { useApp } from '../../state/AppState';
import { color, dur, font, hitTarget, leading, space, text, tracking } from '../../theme';
import { Button, Card, Chip, ErrorState, MascotImage } from '../../ui';
import { useReduceMotion } from '../../ui/useReduceMotion';
import { openLumi } from '../lumi/openLumi';

type Nav = NativeStackNavigationProp<RootParamList, 'Break'>;

const MASCOT = 128;

type Play = { ctx: BreakContext; level: number; round: Round; startedAt: number };
type Outcome = { record: BreakRecord; change: LevelChange };

/**
 * One break. Builds a fresh round from the engine (level from the user's own history, seed from
 * the clock) and first shows its intro: how to play, this round's goal and why it helps. Start
 * renders the game, times it and stores the result on the phone, finished or not. Closing the
 * intro stores nothing. Stop and Android back during play count as a quit. Then Lumi shows a
 * short, kind result.
 */
export default function BreakScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootParamList, 'Break'>>();
  const { id, trigger } = route.params;
  const insets = useSafeAreaInsets();
  const { settings, bumpData } = useApp();
  const s = t.breaks;

  const [play, setPlay] = useState<Play | null>(null);
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const ended = useRef(false);
  const playRef = useRef<Play | null>(null);
  playRef.current = play;
  const startedRef = useRef(false);
  startedRef.current = started;

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const ctx = await loadBreakContext(settings);
      const level = levelFor(id, ctx.history, ctx.hour);
      const startedAt = Date.now();
      ended.current = false;
      setPlay({ ctx, level, round: makeRound(id, level, startedAt, ctx), startedAt });
    } catch (e) {
      console.warn('[breaks] could not start', e);
      setFailed(true);
    }
    // Settings are read once per round: a settings change must not restart a break in progress.
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    void load();
  }, [load]);

  /** Stores the round once, whichever way it ended. Returns the record, or null if already stored. */
  const store = useCallback(
    (result: GameResult): { record: BreakRecord; p: Play } | null => {
      const p = playRef.current;
      // A break closed on its intro was never played: nothing to store.
      if (!p || !startedRef.current || ended.current) return null;
      ended.current = true;
      const record: BreakRecord = {
        game: id,
        startedAt: p.startedAt,
        durationS: Math.max(0, (Date.now() - p.startedAt) / 1000),
        completed: result.completed,
        level: p.level,
        score: result.score,
      };
      recordBreak({ ...record, trigger })
        .then(() => {
          bumpData();
          // Saved to the account, so levels and recent breaks survive logging out or a new phone.
          void pushRecentBreaks();
        })
        .catch((e) => console.warn('[breaks] could not save', e));
      return { record, p };
    },
    [id, trigger, bumpData],
  );

  const end = useCallback(
    (result: GameResult) => {
      const saved = store(result);
      if (!saved) return;
      if (result.completed) success();
      const { change } = nextLevel(id, saved.p.level, saved.p.ctx.history, saved.record, saved.p.ctx.hour);
      setOutcome({ record: saved.record, change });
    },
    [store, id],
  );

  // How far the round got, reported by the game, so a stopped round still has a score.
  const progress = useRef<number | null>(null);
  const onProgress = useCallback((v: number) => {
    progress.current = Math.max(0, Math.min(1, v));
  }, []);
  const quit = useCallback(() => end({ completed: false, score: progress.current }), [end]);

  const playing = !!play && started && !outcome;
  // Android back (and any other way off the screen) while playing stops the break instead.
  usePreventRemove(playing, quit);

  // If the screen goes away mid-round without the user stopping (a reset), still store the quit.
  const storeRef = useRef(store);
  storeRef.current = store;
  useEffect(() => () => void storeRef.current({ completed: false, score: progress.current }), []);

  if (failed) {
    return (
      <View style={[styles.root, styles.centered, { paddingTop: insets.top }]}>
        <ErrorState title={s.play.errorTitle} body={s.play.errorBody} retryLabel={s.play.retry} onRetry={() => void load()} />
        <Button variant="secondary" label={s.play.back} onPress={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Tabs'))} />
      </View>
    );
  }

  if (!play) {
    return (
      <View style={[styles.root, styles.centered]} accessible accessibilityRole="progressbar" accessibilityLabel={s.play.loading}>
        <ActivityIndicator color={color.primary} size="large" />
        <Text style={styles.loading}>{s.play.loading}</Text>
      </View>
    );
  }

  const leave = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Tabs'));

  if (!started) {
    return (
      <BreakIntro
        id={id}
        round={play.round}
        level={play.level}
        onClose={leave}
        onStart={() => {
          // The clock starts now, not when the intro opened.
          setPlay({ ...play, startedAt: Date.now() });
          startedRef.current = true;
          setStarted(true);
        }}
      />
    );
  }

  if (outcome) {
    return (
      <Result
        id={id}
        round={play.round}
        outcome={outcome}
        onAnother={() => navigation.replace('Breaks', { trigger })}
        onDone={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Tabs'))}
      />
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top + space.xs, paddingBottom: insets.bottom + space.md }]}>
      <View style={styles.bar}>
        <IconButton icon={X} accessibilityLabel={s.play.stop} onPress={quit} />
        <Text style={styles.barTitle} numberOfLines={1} accessibilityRole="header">
          {s.names[id].title}
        </Text>
        <View style={styles.barEnd}>
          <Chip label={s.hub.level(play.level)} />
        </View>
      </View>
      <View style={styles.game}>
        <Game round={play.round} onFinish={end} onProgress={onProgress} />
      </View>
    </View>
  );
}

function Game({
  round,
  onFinish,
  onProgress,
}: {
  round: Round;
  onFinish: (r: GameResult) => void;
  onProgress: (score: number) => void;
}) {
  switch (round.kind) {
    case 'breathe':
      return <BreatheGame round={round} onFinish={onFinish} onProgress={onProgress} />;
    case 'stretch':
      return <StretchGame round={round} onFinish={onFinish} onProgress={onProgress} />;
    case 'oasis_blocks':
      return <OasisBlocksGame round={round} onFinish={onFinish} onProgress={onProgress} />;
    case 'find_suki':
      return <FindLumiGame round={round} onFinish={onFinish} onProgress={onProgress} />;
  }
}

/** Lumi's short result: a kind line, the score in words, the time away and what comes next. */
function Result({
  id,
  round,
  outcome,
  onAnother,
  onDone,
}: {
  id: BreakId;
  round: Round;
  outcome: Outcome;
  onAnother: () => void;
  onDone: () => void;
}) {
  const s = t.breaks;
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const { settings } = useApp();
  // With the verse above it, the result card fades in after the verse.
  const cardDelay = hasBreakVerse(id, settings.faithVerse) ? dur.short * 2 : dur.short;
  const { record, change } = outcome;
  const line = resultLine(id, record.completed, round.seed);
  const score = record.completed ? scoreLine(round, record.score) : null;
  const info = BREAKS[id];
  // Dance when the level went up, love and joy for a break finished, plain happy otherwise.
  const pose = !record.completed ? 'happy' : change === 'harder' || change === 'longer' ? 'dance' : 'love';

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={[styles.result, { paddingTop: insets.top + space.xl }]}>
        <Animated.View entering={reduce ? undefined : FadeInDown.duration(dur.long)} style={styles.suki}>
          <MascotImage size={MASCOT} pose={pose} bob={!reduce && record.completed} style={styles.mascot} />
          <Text style={styles.name}>{t.mascot.name}</Text>
          <Text style={styles.line} accessibilityRole="header">
            {line}
          </Text>
        </Animated.View>

        {/* Opt-in only, after Breathe and Stretch (src/faith): the verse first, under Lumi's line,
            then the result card. Siblings, never one card inside the other. */}
        <BreakVerse game={id} />

        <Animated.View entering={reduce ? undefined : FadeIn.delay(cardDelay).duration(dur.long)}>
          <Card pad={space.lg} style={styles.card}>
            {score ? <Text style={styles.score}>{score}</Text> : null}
            <Text style={styles.detail}>{s.result.away(durationText(record.durationS))}</Text>
            <Text style={styles.detail}>{s.result.next[change]}</Text>
            <View style={styles.rule} />
            <Text style={styles.finding}>{info.evidence.finding}</Text>
            <Text style={styles.source}>{info.evidence.source}</Text>
            <StudyLinks refs={info.evidence.refs} />
          </Card>
        </Animated.View>

        {/* Lumi hears how it went: the chat opens with this break named and the keyboard up. */}
        <Animated.View entering={reduce ? undefined : FadeIn.delay(cardDelay + dur.short).duration(dur.long)}>
          <Button
            variant="secondary"
            label={t.lumi.touch.afterBreak}
            accessibilityLabel={t.lumi.touch.afterBreak}
            icon={<MessageCircle size={18} color={color.primaryInk} strokeWidth={2.2} />}
            onPress={() => openLumi({ entry: 'chat', prompt: t.lumi.touch.prompts.afterBreak(s.names[id].title), focus: true })}
          />
        </Animated.View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>
        <Button variant="secondary" label={s.result.another} onPress={onAnother} style={styles.half} />
        <Button label={s.result.finish} onPress={onDone} style={styles.half} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.paper },
  centered: { alignItems: 'center', justifyContent: 'center', gap: space.md, paddingHorizontal: space.md },
  loading: { fontFamily: font.body, fontSize: text.body, lineHeight: leading.body, color: color.muted },

  bar: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, minHeight: hitTarget },
  barTitle: { flex: 1, textAlign: 'center', fontFamily: font.bodyMedium, fontSize: text.body, lineHeight: leading.body, color: color.ink },
  // Same width as the stop button, so the title stays centred.
  barEnd: { minWidth: hitTarget, alignItems: 'flex-end' },
  game: { flex: 1 },

  result: { paddingHorizontal: space.md, paddingBottom: space.lg, gap: space.lg },
  suki: { alignItems: 'center', gap: space.xs },
  mascot: { borderRadius: MASCOT / 2, borderWidth: 2, borderColor: color.primary, backgroundColor: color.primarySoft },
  name: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.primaryInk, marginTop: space.xs },
  line: {
    fontFamily: font.display,
    fontSize: text.xl,
    lineHeight: leading.xl,
    letterSpacing: tracking.head,
    color: color.ink,
    textAlign: 'center',
    maxWidth: 340,
  },
  card: { gap: space.xs },
  score: { fontFamily: font.displayMedium, fontSize: text.lg, lineHeight: leading.lg, color: color.ink, fontVariant: ['tabular-nums'] },
  detail: { fontFamily: font.body, fontSize: text.body, lineHeight: leading.body, color: color.ink2 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: color.hairline, marginVertical: space.xs },
  finding: { fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.ink2 },
  source: { fontFamily: font.body, fontSize: text.xs, lineHeight: leading.xs, color: color.muted },

  footer: { flexDirection: 'row', gap: space.sm, paddingHorizontal: space.md, paddingTop: space.sm, backgroundColor: color.paper },
  half: { flex: 1, minHeight: hitTarget + space.xs },
});
