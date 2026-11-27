import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { LucideIcon } from 'lucide-react-native';
import { EyeOff, HeartHandshake, Info, MessageCircle, Sparkles, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, FlatList, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AGENT_LIMITS, type Turn } from '../../agent/types';
import type { BreakId } from '../../breaks/catalog';
import { IconButton } from '../../breaks/ui/IconButton';
import { t } from '../../i18n';
import type { RootParamList } from '../../navigation/types';
import { color, font, leading, space, text, tracking } from '../../theme';
import { ErrorState, Skeleton } from '../../ui';
import { IconBadge } from '../../ui/IconBadge';
import { InfoSheet } from '../../ui/InfoSheet';
import {
  Arrive,
  ChatWelcome,
  Composer,
  type ComposerHandle,
  FailedLine,
  LUMI_INDENT,
  LumiAvatar,
  LumiRow,
  MetaLine,
  PendingBlock,
  StarterGrid,
  Suggestions,
  TimeHeader,
  TypingIndicator,
  UserRow,
} from './ChatParts';
import { LumiCard } from './LumiCards';
import { needsTimeHeader, quickReplies, startsGroup, traceLabels, traceSummary, viaBadge } from './present';
import { parseLumiParams } from './touchpoints';
import { useKeyboardInset } from './useKeyboardInset';
import { useLumiAgent } from './useLumiAgent';

type Nav = NativeStackNavigationProp<RootParamList, 'Lumi'>;

type Row = { turn: Turn; first: boolean; header: boolean };

const LOCAL = 'local-';
/** Wait for the modal's slide before raising the keyboard, or Android drops the focus. */
const FOCUS_DELAY_MS = 380;

/**
 * Lumi's chat. Everything goes through the agent API (src/agent/index.ts): the opening for the
 * entry point, each message, and the Yes or Not now on a pending change. The list is inverted so
 * the newest message sits just above the composer, and the composer rides the keyboard.
 * A [prompt] param is sent once as the user's message when the chat is ready; [focus] raises the
 * keyboard (see openLumi.ts).
 */
export default function LumiScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<RootParamList, 'Lumi'>>();
  const { entry } = parseLumiParams(route.params);
  const agent = useLumiAgent();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardInset();
  const s = t.lumi;
  const c = t.lumi.chat;

  const [turns, setTurns] = useState<Turn[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState<{ id: string; text: string } | null>(null);
  const [answering, setAnswering] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [info, setInfo] = useState(false);
  const input = useRef<ComposerHandle>(null);
  // Messages that arrived while the screen is open get a soft entrance; history appears still.
  const fresh = useRef(new Set<string>());
  const alive = useRef(true);
  // The params object whose prompt and focus were already handled (each open sends at most once).
  const handled = useRef<object | null>(null);
  const focusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      alive.current = false;
      if (focusTimer.current) clearTimeout(focusTimer.current);
    },
    [],
  );

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const past = await agent.history();
      let all = past;
      const last = past[past.length - 1];
      // A fresh chat, or one opened from a check-in or the evening reflection: Lumi starts with a
      // line for that moment. Reopening from Today or the tab just continues the conversation.
      const moment = entry === 'checkin_brainrot' || entry === 'checkin_lying' || entry === 'evening';
      if (past.length === 0 || moment) {
        const open = await agent.opening(entry);
        if (!last || last.text !== open.text) {
          fresh.current.add(open.id);
          all = [...past, open];
        }
      }
      if (!alive.current) return;
      setTurns(all);
      setStatus('ready');
    } catch (e) {
      console.warn('[lumi] could not open', e);
      if (alive.current) setStatus('error');
    }
  }, [agent, entry]);

  useEffect(() => {
    void load();
  }, [load]);

  const announce = (added: Turn[]) => {
    const reply = added.filter((x) => x.role === 'lumi').map((x) => x.text).filter(Boolean).join(' ');
    if (reply) AccessibilityInfo.announceForAccessibility(`${t.mascot.name}: ${reply}`);
  };

  const send = async (raw: string) => {
    const body = raw.trim().slice(0, AGENT_LIMITS.MAX_INPUT_CHARS);
    if (!body || sending) return;
    const temp: Turn = { id: `${LOCAL}${Date.now()}`, role: 'user', text: body, ts: Date.now() };
    fresh.current.add(temp.id);
    setFailed(null);
    setDraft('');
    setTurns((prev) => [...prev, temp]);
    setSending(true);
    try {
      const { turns: added } = await agent.send(body, entry);
      added.forEach((x) => fresh.current.add(x.id));
      if (!alive.current) return;
      setTurns((prev) => [...prev.filter((x) => x.id !== temp.id), ...added]);
      announce(added);
    } catch (e) {
      console.warn('[lumi] send failed', e);
      if (alive.current) setFailed({ id: temp.id, text: body });
    } finally {
      if (alive.current) setSending(false);
    }
  };

  // A touch point's question (prompt) and keyboard (focus), once per open, after the chat loads.
  // Re-renders keep the same params object, and the params are cleared once handled.
  useEffect(() => {
    const raw = route.params;
    if (status !== 'ready' || sending || !raw || handled.current === raw) return;
    handled.current = raw;
    const { prompt, focus } = parseLumiParams(raw);
    if (!prompt && !focus) return;
    if (prompt) void send(prompt);
    if (focus) {
      if (focusTimer.current) clearTimeout(focusTimer.current);
      focusTimer.current = setTimeout(() => input.current?.focus(), FOCUS_DELAY_MS);
    }
    navigation.setParams({ prompt: undefined, focus: undefined });
    // send is recreated each render; the guard above keeps this to one run per params object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, sending, route.params, navigation]);

  const retry = () => {
    if (!failed) return;
    const { id, text: body } = failed;
    setTurns((prev) => prev.filter((x) => x.id !== id));
    void send(body);
  };

  const setPendingState = (turnId: string, state: 'confirmed' | 'declined' | 'failed') =>
    setTurns((prev) => prev.map((x) => (x.id === turnId && x.pending ? { ...x, pending: { ...x.pending, state } } : x)));

  const answer = async (turn: Turn, yes: boolean) => {
    const pending = turn.pending;
    if (!pending || pending.state || answering) return;
    setAnswering(pending.id);
    try {
      const { turns: added } = await agent.confirm(pending.id, yes);
      added.forEach((x) => fresh.current.add(x.id));
      if (!alive.current) return;
      // The engine may return the answered turn itself with its final state; the rest are new.
      const byId = new Map(added.map((x) => [x.id, x]));
      setTurns((prev) => [...prev.map((x) => byId.get(x.id) ?? x), ...added.filter((x) => !prev.some((p) => p.id === x.id))]);
      if (!byId.has(turn.id)) setPendingState(turn.id, yes ? 'confirmed' : 'declined');
      // Pick up the stored state (a write that failed is marked 'failed' by the engine).
      const stored = (await agent.history().catch(() => [] as Turn[])).find((x) => x.id === turn.id)?.pending?.state;
      if (stored && alive.current) setPendingState(turn.id, stored);
      announce(added);
    } catch (e) {
      console.warn('[lumi] confirm failed', e);
      if (alive.current) setPendingState(turn.id, 'failed');
    } finally {
      if (alive.current) setAnswering(null);
    }
  };

  const startBreak = (id: BreakId) => navigation.navigate('Break', { id, trigger: 'lumi' });
  // Opened from a check-in link with nothing underneath: close to Today.
  const close = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Tabs'));

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = turns.map((turn, i) => ({ turn, first: startsGroup(turns[i - 1], turn), header: needsTimeHeader(turns[i - 1], turn) }));
    return out.reverse();
  }, [turns]);

  // Before the first message: the welcome on top and the four starters by the composer.
  const unstarted = status === 'ready' && !turns.some((x) => x.role === 'user');
  const replies = sending || failed || unstarted ? [] : quickReplies(turns, s.starters);

  const renderItem = ({ item }: { item: Row }) => {
    const { turn, first, header } = item;
    const animate = fresh.current.has(turn.id);
    if (turn.role === 'user') {
      return (
        <Arrive animate={animate}>
          {header ? <TimeHeader ts={turn.ts} /> : null}
          <UserRow first={first || header} text={turn.text} />
          {failed?.id === turn.id ? <FailedLine onRetry={retry} /> : null}
        </Arrive>
      );
    }
    return (
      <Arrive animate={animate}>
        {header ? <TimeHeader ts={turn.ts} /> : null}
        <LumiRow first={first || header} text={turn.text}>
          <MetaLine via={viaBadge(turn)} trace={traceSummary(traceLabels(turn.trace))} />
          {turn.cards?.map((card, i) => (
            <View key={`${card.type}${i}`} style={styles.stretch}>
              <LumiCard card={card} onStartBreak={startBreak} />
            </View>
          ))}
          {turn.pending ? (
            <View style={styles.stretch}>
              <PendingBlock pending={turn.pending} busy={answering === turn.pending.id} onAnswer={(yes) => void answer(turn, yes)} />
            </View>
          ) : null}
        </LumiRow>
      </Arrive>
    );
  };

  return (
    <View
      style={[styles.root, { paddingBottom: keyboard.open ? keyboard.inset : insets.bottom }]}
      onLayout={keyboard.onLayout}
    >
      <View style={[styles.header, { paddingTop: insets.top + space.xs }]}>
        <LumiAvatar size={44} pose={sending ? 'idea' : 'happy'} />
        <View style={styles.headerText} accessible accessibilityRole="header" accessibilityLabel={c.headerA11y}>
          <Text style={styles.name}>{s.title}</Text>
          <View style={styles.statusRow}>
            <View style={styles.statusDot} />
            <Text style={styles.status}>{c.status}</Text>
          </View>
        </View>
        <IconButton icon={Info} accessibilityLabel={c.info} onPress={() => setInfo(true)} style={styles.headerButton} />
        <IconButton icon={X} accessibilityLabel={s.close} onPress={close} style={styles.headerButton} />
      </View>

      {status === 'loading' ? (
        <View style={styles.loading} accessible accessibilityRole="progressbar" accessibilityLabel={s.loading}>
          <View style={styles.skelRow}>
            <Skeleton height={32} style={styles.skelAvatar} />
            <Skeleton height={72} style={styles.skelBubble} />
          </View>
          <Skeleton height={44} style={styles.skelUser} />
        </View>
      ) : status === 'error' ? (
        <View style={styles.loading}>
          <ErrorState title={s.loadFailed} body={t.errors.generic} retryLabel={s.retry} onRetry={() => void load()} />
        </View>
      ) : (
        <FlatList
          style={styles.list}
          data={rows}
          inverted
          keyExtractor={(r) => r.turn.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          // Inverted: the header sits by the composer, the footer at the top.
          ListHeaderComponent={
            sending ? (
              <TypingIndicator />
            ) : unstarted ? (
              <StarterGrid items={c.starterCards} disabled={sending} onPick={(x) => void send(x)} />
            ) : undefined
          }
          ListFooterComponent={unstarted ? <ChatWelcome /> : undefined}
          showsVerticalScrollIndicator={false}
        />
      )}

      <View style={styles.dock}>
        <Suggestions items={replies} disabled={sending || status !== 'ready'} onPick={(x) => void send(x)} />
        <Composer ref={input} value={draft} onChange={setDraft} onSend={() => void send(draft)} sending={sending || status !== 'ready'} />
      </View>

      <PrivacySheet visible={info} onClose={() => setInfo(false)} />
    </View>
  );
}

/** The info button's sheet: what stays on the phone and what goes to Gemini. */
function PrivacySheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const p = t.lumi.privacySheet;
  const rows: { icon: LucideIcon; title: string; body: string }[] = [
    { icon: HeartHandshake, title: p.feelingsTitle, body: p.feelingsBody },
    { icon: Sparkles, title: p.planTitle, body: p.planBody },
    { icon: EyeOff, title: p.videosTitle, body: p.videosBody },
    { icon: MessageCircle, title: p.chatTitle, body: p.chatBody },
  ];
  return (
    <InfoSheet visible={visible} title={p.title} closeLabel={p.close} closeA11y={p.closeA11y} onClose={onClose}>
      {rows.map((r) => (
        <View key={r.title} style={styles.sheetRow} accessible accessibilityLabel={`${r.title}. ${r.body}`}>
          <IconBadge icon={r.icon} fg={color.primaryInk} bg={color.primarySoft} size={40} shape="circle" />
          <View style={styles.sheetText}>
            <Text style={styles.sheetTitle}>{r.title}</Text>
            <Text style={styles.sheetBody}>{r.body}</Text>
          </View>
        </View>
      ))}
    </InfoSheet>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.paper },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingStart: space.md,
    paddingEnd: space.xs,
    paddingBottom: space.sm,
    backgroundColor: color.paper,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: color.rule,
  },
  headerText: { flex: 1, gap: space['3xs'] },
  name: { fontFamily: font.displayMedium, fontSize: text.md, lineHeight: leading.md, letterSpacing: tracking.head, color: color.ink },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: space['2xs'] + 2 },
  statusDot: { width: space.xs, height: space.xs, borderRadius: space['2xs'], backgroundColor: color.sage },
  status: { fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.muted },
  headerButton: { backgroundColor: color.paper },

  list: { flex: 1 },
  // Inverted: paddingTop is the space above the composer, paddingBottom the space under the header.
  listContent: { paddingHorizontal: space.md, paddingTop: space.md, paddingBottom: space.lg },
  stretch: { alignSelf: 'stretch' },

  loading: { flex: 1, padding: space.md, gap: space.md, justifyContent: 'flex-end' },
  skelRow: { flexDirection: 'row', gap: space.xs, alignItems: 'flex-start' },
  skelAvatar: { width: 32, borderRadius: 16 },
  skelBubble: { flex: 1, marginEnd: space.xl },
  skelUser: { marginStart: LUMI_INDENT + space.xl },

  dock: { backgroundColor: color.paper, paddingTop: space['2xs'] },

  sheetRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  sheetText: { flex: 1, gap: space['3xs'] },
  sheetTitle: { fontFamily: font.bodyMedium, fontSize: text.body, lineHeight: leading.body, color: color.ink },
  sheetBody: { fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.muted },
});
