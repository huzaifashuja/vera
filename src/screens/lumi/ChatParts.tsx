import * as Clipboard from 'expo-clipboard';
import type { LucideIcon } from 'lucide-react-native';
import { ArrowUp, CalendarCheck, Check, Feather, Leaf, MessageCircle, Smartphone, Sparkles, X } from 'lucide-react-native';
import { forwardRef, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { AGENT_LIMITS, type PendingAction } from '../../agent/types';
import { t } from '../../i18n';
import { color, dur, ease, font, hitTarget, leading, radius, shadow, space, text, tracking } from '../../theme';
import { Button, useReduceMotion } from '../../ui';
import { IconBadge } from '../../ui/IconBadge';
import { MascotImage, type MascotPose } from '../../ui/MascotImage';
import type { ViaBadge } from './present';

/** Width of the avatar column on Lumi's side; bubbles without an avatar keep the same indent. */
export const AVATAR = 32;
const AVATAR_GAP = space.xs;
export const LUMI_INDENT = AVATAR + AVATAR_GAP;

/** Lumi's round face, as in MascotTip. */
export function LumiAvatar({ size = AVATAR, pose = 'happy' }: { size?: number; pose?: MascotPose }) {
  return (
    <MascotImage
      size={size}
      pose={pose}
      variant="face"
      style={{ borderRadius: size / 2, borderWidth: size >= 40 ? 2 : 1.5, borderColor: color.primary, backgroundColor: color.primarySoft }}
    />
  );
}

/** Fades and lifts a new message in once. Messages loaded from history appear as they are. */
export function Arrive({ animate, children }: { animate: boolean; children: ReactNode }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(animate && !reduce ? 0 : 1)).current;
  useEffect(() => {
    if (!animate || reduce) {
      v.setValue(1);
      return;
    }
    Animated.timing(v, { toValue: 1, duration: dur.long, easing: Easing.bezier(...ease.out), useNativeDriver: true }).start();
  }, [animate, reduce, v]);
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [12, 0] });
  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [0.98, 1] });
  return <Animated.View style={{ opacity: v, transform: [{ translateY }, { scale }] }}>{children}</Animated.View>;
}

/** The chat's opening: Lumi in full, a warm title and one line. Shown until the first message. */
export function ChatWelcome() {
  const c = t.lumi.chat;
  return (
    <View style={styles.welcome} accessible accessibilityLabel={`${c.welcomeTitle}. ${c.welcomeBody}`}>
      <MascotImage size={128} pose="happy" variant="full" />
      <Text style={styles.welcomeTitle} accessibilityRole="header">
        {c.welcomeTitle}
      </Text>
      <Text style={styles.welcomeBody}>{c.welcomeBody}</Text>
    </View>
  );
}

const STARTER_ICON: Record<string, LucideIcon> = {
  today: CalendarCheck,
  easier: Feather,
  scrolling: Smartphone,
  break: Leaf,
};

/** Four ways to start, in a 2 by 2 grid of white tiles. Tapping one sends it. */
export function StarterGrid({
  items,
  disabled,
  onPick,
}: {
  items: readonly { key: string; text: string }[];
  disabled: boolean;
  onPick: (text: string) => void;
}) {
  if (!items.length) return null;
  return (
    <View style={styles.grid} accessibilityLabel={t.lumi.chat.startersA11y}>
      {items.map((it) => (
        <Pressable
          key={it.key}
          accessibilityRole="button"
          accessibilityLabel={it.text}
          accessibilityHint={t.lumi.suggestionHint}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={() => onPick(it.text)}
          android_ripple={{ color: color.hairline }}
          style={({ pressed }) => [styles.starter, pressed && styles.starterPressed, disabled && styles.off]}
        >
          <IconBadge icon={STARTER_ICON[it.key] ?? MessageCircle} fg={color.primaryInk} bg={color.primarySoft} size={36} shape="circle" />
          <Text style={styles.starterText} numberOfLines={3}>
            {it.text}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/**
 * A Lumi message: avatar on the first of a group, a white bubble with a soft shadow, then whatever
 * sits under it. A long press copies the text.
 */
export function LumiRow({ first, text: body, children }: { first: boolean; text: string; children?: ReactNode }) {
  const c = t.lumi.chat;
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const copy = async () => {
    try {
      await Clipboard.setStringAsync(body);
    } catch {
      return;
    }
    setCopied(true);
    AccessibilityInfo.announceForAccessibility(c.copied);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1600);
  };
  return (
    <View style={[styles.lumiRow, first && styles.groupStart]}>
      <View style={styles.avatarCol} importantForAccessibility="no-hide-descendants">
        {first ? <LumiAvatar /> : null}
      </View>
      <View style={styles.lumiCol}>
        {body ? (
          <Pressable
            onLongPress={() => void copy()}
            delayLongPress={350}
            accessible
            accessibilityLabel={`${t.mascot.name}: ${body}`}
            accessibilityHint={c.copyHint}
            accessibilityActions={[{ name: 'copy', label: c.copyAction }]}
            onAccessibilityAction={(e) => {
              if (e.nativeEvent.actionName === 'copy') void copy();
            }}
            style={({ pressed }) => [styles.bubble, styles.lumiBubble, first && styles.lumiFirst, pressed && styles.lumiPressed]}
          >
            <Text style={styles.lumiText}>{body}</Text>
          </Pressable>
        ) : null}
        {copied ? (
          <View style={styles.copied} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Check size={12} color={color.primaryInk} strokeWidth={2.4} />
            <Text style={styles.copiedText}>{c.copied}</Text>
          </View>
        ) : null}
        {children}
      </View>
    </View>
  );
}

/** The user's message: right side, forest fill. */
export function UserRow({ first, text: body }: { first: boolean; text: string }) {
  return (
    <View style={[styles.userRow, first && styles.groupStart]}>
      <View style={[styles.bubble, styles.userBubble, first && styles.userFirst]} accessible accessibilityLabel={`${t.lumi.you}: ${body}`}>
        <Text style={styles.userText} selectable>
          {body}
        </Text>
      </View>
    </View>
  );
}

/**
 * One quiet line under a Lumi reply: what Lumi checked ("Checked your week and today's plan") and
 * where the answer came from ("On this phone" or "Gemini"). Either may be missing.
 */
export function MetaLine({ via, trace }: { via: ViaBadge; trace: string | null }) {
  if (!via && !trace) return null;
  const ViaIcon = via === 'phone' ? Smartphone : Sparkles;
  const label = [trace ? t.lumi.trace.a11y(trace) : null, via ? t.lumi.viaA11y[via] : null].filter(Boolean).join('. ');
  return (
    <View style={styles.meta} accessible accessibilityLabel={label}>
      {trace ? (
        <View style={styles.metaItem}>
          <Check size={12} color={color.sage} strokeWidth={2.4} />
          <Text style={styles.metaText} numberOfLines={2}>
            {trace}
          </Text>
        </View>
      ) : null}
      {via ? (
        <View style={styles.metaVia}>
          <ViaIcon size={11} color={color.muted} strokeWidth={2} />
          <Text style={styles.metaText}>{t.lumi.via[via]}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** A soft time pill between messages far apart. */
export function TimeHeader({ ts }: { ts: number }) {
  const d = new Date(ts);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  const time = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  const label = sameDay
    ? t.lumi.chat.today(time)
    : `${d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}, ${time}`;
  return (
    <View style={styles.timeWrap}>
      <Text style={styles.time} accessibilityRole="text">
        {label}
      </Text>
    </View>
  );
}

/** Lumi thinking: her thinking pose and three soft dots. The dots hold still when reduce motion is on. */
export function TypingIndicator() {
  const reduce = useReduceMotion();
  const dots = useRef([0, 1, 2].map(() => new Animated.Value(0.35))).current;
  useEffect(() => {
    if (reduce) {
      dots.forEach((d) => d.setValue(0.6));
      return;
    }
    const loop = Animated.loop(
      Animated.stagger(
        160,
        dots.map((d) =>
          Animated.sequence([
            Animated.timing(d, { toValue: 1, duration: 320, easing: Easing.out(Easing.quad), useNativeDriver: true }),
            Animated.timing(d, { toValue: 0.35, duration: 320, easing: Easing.in(Easing.quad), useNativeDriver: true }),
          ]),
        ),
      ),
    );
    loop.start();
    return () => loop.stop();
  }, [dots, reduce]);
  return (
    <Arrive animate>
      <View style={[styles.lumiRow, styles.groupStart]} accessible accessibilityLabel={t.lumi.typing} accessibilityLiveRegion="polite">
        <View style={styles.avatarCol}>
          <LumiAvatar pose="idea" />
        </View>
        <View style={[styles.bubble, styles.lumiBubble, styles.lumiFirst, styles.typing]}>
          {dots.map((d, i) => (
            <Animated.View
              key={i}
              style={[styles.dot, { opacity: d, transform: [{ scale: d.interpolate({ inputRange: [0.35, 1], outputRange: [0.85, 1.1] }) }] }]}
            />
          ))}
        </View>
      </View>
    </Arrive>
  );
}

/** A change Lumi wants to make, with Yes and Not now. Once answered, it shows what happened. */
export function PendingBlock({ pending, busy, onAnswer }: { pending: PendingAction; busy: boolean; onAnswer: (yes: boolean) => void }) {
  const p = t.lumi.pending;
  const answered = pending.state != null;
  const stateText =
    pending.state === 'confirmed' ? p.confirmed : pending.state === 'declined' ? p.declined : pending.state === 'failed' ? p.failed : null;
  const StateIcon = pending.state === 'confirmed' ? Check : X;
  return (
    <View style={[styles.pending, answered ? styles.pendingDone : styles.pendingOpen]}>
      <View accessible accessibilityLabel={`${p.kicker}: ${pending.summary}`} style={styles.pendingText}>
        <View style={styles.pendingKickerRow}>
          <Sparkles size={14} color={answered ? color.muted : color.accentInk} strokeWidth={2.2} />
          <Text style={styles.pendingKicker}>{p.kicker}</Text>
        </View>
        <Text style={styles.pendingSummary}>{pending.summary}</Text>
      </View>
      {answered ? (
        <View style={styles.pendingState} accessible accessibilityLiveRegion="polite" accessibilityLabel={stateText ?? undefined}>
          <StateIcon size={16} color={pending.state === 'failed' ? color.warnInk : color.primaryInk} strokeWidth={2.4} />
          <Text style={[styles.pendingStateText, pending.state === 'failed' && styles.warn]}>{stateText}</Text>
        </View>
      ) : (
        <View style={styles.pendingButtons}>
          <Button label={p.yes} onPress={() => onAnswer(true)} loading={busy} disabled={busy} style={styles.pendingButton} />
          <Button label={p.no} variant="secondary" onPress={() => onAnswer(false)} disabled={busy} style={styles.pendingButton} />
        </View>
      )}
    </View>
  );
}

/** A retry line under a message that did not get an answer. */
export function FailedLine({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={styles.failed} accessibilityLiveRegion="polite">
      <Text style={styles.failedText}>{t.lumi.failed}</Text>
      <Pressable accessibilityRole="button" onPress={onRetry} hitSlop={8} style={styles.failedButton}>
        <Text style={styles.failedAction}>{t.lumi.retry}</Text>
      </Pressable>
    </View>
  );
}

/** Quick replies as compact pills above the composer, scrolling sideways when they do not fit. */
export function Suggestions({ items, disabled, onPick }: { items: string[]; disabled: boolean; onPick: (s: string) => void }) {
  if (!items.length) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.suggestions}
      accessibilityLabel={t.lumi.suggestionsA11y}
    >
      {items.map((s) => (
        <Pressable
          key={s}
          accessibilityRole="button"
          accessibilityLabel={s}
          accessibilityHint={t.lumi.suggestionHint}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={() => onPick(s)}
          hitSlop={{ top: (hitTarget - PILL) / 2, bottom: (hitTarget - PILL) / 2 }}
          android_ripple={{ color: color.primaryGlow }}
          style={({ pressed }) => [styles.suggestion, pressed && styles.suggestionPressed, disabled && styles.off]}
        >
          <Text style={styles.suggestionText} numberOfLines={1}>
            {s}
          </Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

type ComposerProps = {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  /** Lumi is answering (or the chat is not ready): the field stays editable, send waits. */
  sending: boolean;
};

/**
 * The message field with its send button inside, on the right. The button fills with forest and
 * grows a little once there is something to send. The count appears only near the limit.
 */
/** The composer's field, for focusing it from the screen. */
export type ComposerHandle = ComponentRef<typeof TextInput>;

export const Composer = forwardRef<ComposerHandle, ComposerProps>(function Composer({ value, onChange, onSend, sending }, ref) {
  const max = AGENT_LIMITS.MAX_INPUT_CHARS;
  const canSend = value.trim().length > 0 && !sending;
  const near = value.length >= max - 100;
  const [focused, setFocused] = useState(false);
  const reduce = useReduceMotion();
  const on = useRef(new Animated.Value(canSend ? 1 : 0)).current;
  useEffect(() => {
    const to = canSend ? 1 : 0;
    if (reduce) on.setValue(to);
    else Animated.timing(on, { toValue: to, duration: dur.short, easing: Easing.bezier(...ease.out), useNativeDriver: true }).start();
  }, [canSend, on, reduce]);
  const fillScale = on.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] });
  return (
    <View style={styles.composer}>
      <View style={[styles.field, focused && styles.fieldFocused]}>
        <View style={styles.inputCol}>
          <TextInput
            ref={ref}
            value={value}
            onChangeText={onChange}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder={t.lumi.composer.placeholder}
            placeholderTextColor={color.muted}
            accessibilityLabel={t.lumi.composer.a11y}
            multiline
            maxLength={max}
            style={styles.input}
            cursorColor={color.primary}
            selectionColor={color.primaryGlow}
            textAlignVertical="center"
          />
          {near ? <Text style={styles.count}>{t.lumi.composer.count(value.length, max)}</Text> : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={sending ? t.lumi.composer.sending : t.lumi.composer.send}
          accessibilityState={{ disabled: !canSend, busy: sending }}
          disabled={!canSend}
          onPress={onSend}
          style={({ pressed }) => [styles.send, pressed && styles.sendPressed]}
        >
          <View style={styles.sendBase} />
          <Animated.View style={[styles.sendFill, { opacity: on, transform: [{ scale: fillScale }] }]} />
          {sending ? (
            <ActivityIndicator color={color.primaryInk} />
          ) : (
            <ArrowUp size={20} color={canSend ? color.onPrimary : color.muted} strokeWidth={2.4} />
          )}
        </Pressable>
      </View>
    </View>
  );
});

const BUBBLE_MAX = '84%';
/** Visual height of a quick-reply pill; hitSlop brings the touch area to 48dp. */
const PILL = 36;
const SEND = 40;

const styles = StyleSheet.create({
  groupStart: { marginTop: space.md },
  lumiRow: { flexDirection: 'row', alignItems: 'flex-start', gap: AVATAR_GAP, marginTop: space['2xs'] },
  avatarCol: { width: AVATAR, paddingTop: space['3xs'] },
  lumiCol: { flex: 1, gap: space['2xs'] + 2, alignItems: 'flex-start' },
  userRow: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: space['2xs'], paddingStart: space.xl },

  bubble: { paddingHorizontal: space.md, paddingVertical: space.sm - 1, borderRadius: radius.panel, maxWidth: BUBBLE_MAX },
  lumiBubble: { backgroundColor: color.surface, ...shadow.card, maxWidth: '94%' },
  lumiFirst: { borderTopLeftRadius: radius.part },
  lumiPressed: { backgroundColor: color.paper2 },
  userBubble: { backgroundColor: color.primary, maxWidth: '100%' },
  userFirst: { borderTopRightRadius: radius.part },
  lumiText: { fontFamily: font.body, fontSize: text.body, lineHeight: leading.body, color: color.ink },
  userText: { fontFamily: font.body, fontSize: text.body, lineHeight: leading.body, color: color.onPrimary },

  copied: { flexDirection: 'row', alignItems: 'center', gap: space['2xs'], paddingStart: space.xs },
  copiedText: { fontFamily: font.bodyMedium, fontSize: text.xs, lineHeight: leading.xs, color: color.primaryInk },

  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.sm, rowGap: space['3xs'], paddingStart: space.xs },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: space['2xs'], flexShrink: 1 },
  metaVia: { flexDirection: 'row', alignItems: 'center', gap: space['2xs'], opacity: 0.85 },
  metaText: { flexShrink: 1, fontFamily: font.body, fontSize: text.xs, lineHeight: leading.xs, color: color.muted },

  timeWrap: { alignItems: 'center', marginTop: space.lg },
  time: {
    fontFamily: font.bodyMedium,
    fontSize: text.xs,
    lineHeight: leading.xs,
    color: color.muted,
    backgroundColor: color.surfaceSunk,
    paddingHorizontal: space.sm,
    paddingVertical: space['3xs'],
    borderRadius: radius.pill,
    overflow: 'hidden',
  },

  typing: { flexDirection: 'row', alignItems: 'center', gap: space['2xs'] + 2, paddingVertical: space.sm + 2 },
  dot: { width: space.xs, height: space.xs, borderRadius: space['2xs'], backgroundColor: color.sage },

  welcome: { alignItems: 'center', gap: space.xs, paddingTop: space.lg, paddingBottom: space.sm, paddingHorizontal: space.md },
  welcomeTitle: {
    marginTop: space.xs,
    fontFamily: font.display,
    fontSize: text.xl,
    lineHeight: leading.xl,
    letterSpacing: tracking.head,
    color: color.ink,
    textAlign: 'center',
  },
  welcomeBody: { fontFamily: font.body, fontSize: text.body, lineHeight: leading.body, color: color.muted, textAlign: 'center', maxWidth: 320 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: space.md },
  starter: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 104,
    padding: space.sm,
    gap: space.xs,
    borderRadius: radius.tile,
    backgroundColor: color.surface,
    overflow: 'hidden',
    ...shadow.card,
  },
  starterPressed: { backgroundColor: color.primarySoft },
  starterText: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.ink },

  pending: { alignSelf: 'stretch', gap: space.sm, padding: space.md, borderRadius: radius.tile, borderWidth: 1.5 },
  pendingOpen: { backgroundColor: color.surface, borderColor: color.accent, ...shadow.card },
  pendingDone: { backgroundColor: color.surfaceSunk, borderColor: color.rule },
  pendingText: { gap: space['2xs'] },
  pendingKickerRow: { flexDirection: 'row', alignItems: 'center', gap: space['2xs'] },
  pendingKicker: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.muted },
  pendingSummary: { fontFamily: font.bodyMedium, fontSize: text.body, lineHeight: leading.body, color: color.ink },
  pendingButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  pendingButton: { flexGrow: 1 },
  pendingState: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: space.lg },
  pendingStateText: { flex: 1, fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.primaryInk },
  warn: { color: color.warnInk },

  failed: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: space.sm, marginTop: space['2xs'], flexWrap: 'wrap' },
  failedText: { fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.warnInk },
  failedButton: { minHeight: hitTarget, justifyContent: 'center', paddingHorizontal: space.xs },
  failedAction: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.primaryInk },

  suggestions: { gap: space.xs, paddingHorizontal: space.md, paddingVertical: space.xs },
  suggestion: {
    height: PILL,
    justifyContent: 'center',
    paddingHorizontal: space.sm + 2,
    borderRadius: radius.pill,
    backgroundColor: color.primarySoft,
    overflow: 'hidden',
  },
  suggestionPressed: { backgroundColor: color.primaryGlow },
  suggestionText: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.primaryInk },
  off: { opacity: 0.5 },

  composer: { paddingHorizontal: space.md, paddingTop: space['2xs'], paddingBottom: space.sm },
  field: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    minHeight: hitTarget + space['2xs'],
    borderRadius: (hitTarget + space['2xs']) / 2,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.rule,
    paddingStart: space.md,
    paddingEnd: space['3xs'],
    ...shadow.card,
  },
  fieldFocused: { borderColor: color.sage },
  inputCol: { flex: 1, justifyContent: 'center', minHeight: hitTarget + space['2xs'] - 2 },
  input: {
    maxHeight: leading.body * 5 + space.sm * 2,
    paddingVertical: space.sm - 1,
    paddingHorizontal: 0,
    fontFamily: font.body,
    fontSize: text.body,
    lineHeight: leading.body,
    color: color.ink,
  },
  count: { alignSelf: 'flex-end', marginBottom: space['2xs'], fontFamily: font.body, fontSize: text.xs, lineHeight: leading.xs, color: color.muted },
  send: { width: hitTarget, height: hitTarget + space['2xs'] - 2, alignItems: 'center', justifyContent: 'center' },
  sendBase: { position: 'absolute', width: SEND, height: SEND, borderRadius: SEND / 2, backgroundColor: color.paper3 },
  sendFill: { position: 'absolute', width: SEND, height: SEND, borderRadius: SEND / 2, backgroundColor: color.primary },
  sendPressed: { opacity: 0.85 },
});
