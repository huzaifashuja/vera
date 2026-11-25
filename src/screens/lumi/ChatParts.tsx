import { ArrowUp, Check, Smartphone, Sparkles, X } from 'lucide-react-native';
import { useEffect, useRef, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { AGENT_LIMITS, type PendingAction } from '../../agent/types';
import { t } from '../../i18n';
import { color, dur, ease, font, hitTarget, leading, radius, shadow, space, text } from '../../theme';
import { Button, Card, useReduceMotion } from '../../ui';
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
  const translateY = v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] });
  return <Animated.View style={{ opacity: v, transform: [{ translateY }] }}>{children}</Animated.View>;
}

/** A Lumi message: avatar on the first of a group, a white bubble, then whatever sits under it. */
export function LumiRow({ first, text: body, children }: { first: boolean; text: string; children?: ReactNode }) {
  return (
    <View style={[styles.lumiRow, first && styles.groupStart]}>
      <View style={styles.avatarCol} importantForAccessibility="no-hide-descendants">
        {first ? <LumiAvatar /> : null}
      </View>
      <View style={styles.lumiCol}>
        {body ? (
          <View style={[styles.bubble, styles.lumiBubble, first && styles.lumiFirst]} accessible accessibilityLabel={`${t.mascot.name}: ${body}`}>
            <Text style={styles.lumiText} selectable>
              {body}
            </Text>
          </View>
        ) : null}
        {children}
      </View>
    </View>
  );
}

/** The user's message: right side, primary fill. */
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

/** "On this phone" or "Gemini" under a Lumi reply. */
export function ViaLine({ via }: { via: ViaBadge }) {
  if (!via) return null;
  const Icon = via === 'phone' ? Smartphone : Sparkles;
  return (
    <View style={styles.via} accessible accessibilityLabel={t.lumi.viaA11y[via]}>
      <Icon size={12} color={color.muted} strokeWidth={2} />
      <Text style={styles.viaText}>{t.lumi.via[via]}</Text>
    </View>
  );
}

/** Small chips naming what Lumi checked for this reply ("Checked your week"). */
export function TraceChips({ labels }: { labels: string[] }) {
  if (!labels.length) return null;
  return (
    <View style={styles.trace} accessible accessibilityLabel={t.lumi.trace.a11y(labels.join(', '))}>
      {labels.map((l) => (
        <View key={l} style={styles.traceChip}>
          <Check size={12} color={color.primaryInk} strokeWidth={2.4} />
          <Text style={styles.traceText}>{l}</Text>
        </View>
      ))}
    </View>
  );
}

/** A quiet time line between messages far apart. */
export function TimeHeader({ ts }: { ts: number }) {
  const d = new Date(ts);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  const time = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  const label = sameDay ? time : `${d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}, ${time}`;
  return (
    <Text style={styles.time} accessibilityRole="text">
      {label}
    </Text>
  );
}

/** Lumi thinking: her face and three soft dots. The dots hold still when reduce motion is on. */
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
    <View style={[styles.lumiRow, styles.groupStart]} accessible accessibilityLabel={t.lumi.typing} accessibilityLiveRegion="polite">
      <View style={styles.avatarCol}>
        <LumiAvatar pose="study" />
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
    <Card tone={answered ? 'sunk' : 'accent'} flat style={styles.pending}>
      <View accessible accessibilityLabel={`${p.kicker}: ${pending.summary}`} style={styles.pendingText}>
        <Text style={styles.pendingKicker}>{p.kicker}</Text>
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
    </Card>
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

/** Quick replies above the composer, scrolling sideways when they do not fit. */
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
          android_ripple={{ color: color.hairline }}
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

/** The message field and its send button. The count appears only near the limit. */
export function Composer({
  value,
  onChange,
  onSend,
  sending,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  sending: boolean;
}) {
  const max = AGENT_LIMITS.MAX_INPUT_CHARS;
  const canSend = value.trim().length > 0 && !sending;
  const near = value.length >= max - 100;
  return (
    <View style={styles.composer}>
      <View style={styles.field}>
        <TextInput
          value={value}
          onChangeText={onChange}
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
        android_ripple={{ color: color.primaryGlow, borderless: true, radius: hitTarget / 2 }}
        style={({ pressed }) => [styles.send, !canSend && styles.sendOff, pressed && styles.sendPressed]}
      >
        {sending ? <ActivityIndicator color={color.onPrimary} /> : <ArrowUp size={22} color={canSend ? color.onPrimary : color.muted} strokeWidth={2.4} />}
      </Pressable>
    </View>
  );
}

const BUBBLE_MAX = '84%';

const styles = StyleSheet.create({
  groupStart: { marginTop: space.md },
  lumiRow: { flexDirection: 'row', alignItems: 'flex-start', gap: AVATAR_GAP, marginTop: space['2xs'] },
  avatarCol: { width: AVATAR },
  lumiCol: { flex: 1, gap: space.xs, alignItems: 'flex-start' },
  userRow: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: space['2xs'], paddingStart: space.xl },

  bubble: { paddingHorizontal: space.md, paddingVertical: space.sm - 2, borderRadius: radius.panel, maxWidth: BUBBLE_MAX },
  lumiBubble: { backgroundColor: color.surface, ...shadow.card, maxWidth: '94%' },
  lumiFirst: { borderTopLeftRadius: radius.part },
  userBubble: { backgroundColor: color.primary, maxWidth: '100%' },
  userFirst: { borderTopRightRadius: radius.part },
  lumiText: { fontFamily: font.body, fontSize: text.body, lineHeight: leading.body, color: color.ink },
  userText: { fontFamily: font.body, fontSize: text.body, lineHeight: leading.body, color: color.onPrimary },

  via: { flexDirection: 'row', alignItems: 'center', gap: space['2xs'], marginTop: -space['2xs'], paddingStart: space.xs },
  viaText: { fontFamily: font.body, fontSize: text.xs, lineHeight: leading.xs, color: color.muted },

  trace: { flexDirection: 'row', flexWrap: 'wrap', gap: space['2xs'] },
  traceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space['2xs'],
    paddingHorizontal: space.xs,
    paddingVertical: space['3xs'],
    borderRadius: radius.pill,
    backgroundColor: color.primarySoft,
  },
  traceText: { fontFamily: font.bodyMedium, fontSize: text.xs, lineHeight: leading.xs, color: color.primaryInk },

  time: { alignSelf: 'center', marginTop: space.lg, fontFamily: font.bodyMedium, fontSize: text.xs, lineHeight: leading.xs, color: color.muted },

  typing: { flexDirection: 'row', alignItems: 'center', gap: space['2xs'] + 2, paddingVertical: space.sm + 2 },
  dot: { width: space.xs, height: space.xs, borderRadius: space['2xs'], backgroundColor: color.sage },

  pending: { alignSelf: 'stretch', gap: space.sm },
  pendingText: { gap: space['3xs'] },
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
    minHeight: hitTarget - space.xs,
    justifyContent: 'center',
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: color.rule,
    backgroundColor: color.surface,
    overflow: 'hidden',
  },
  suggestionPressed: { backgroundColor: color.primarySoft },
  suggestionText: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.primaryInk },
  off: { opacity: 0.5 },

  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: space.xs, paddingHorizontal: space.md, paddingTop: space['2xs'], paddingBottom: space.sm },
  field: {
    flex: 1,
    minHeight: hitTarget,
    borderRadius: radius.panel + 4,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.rule,
    paddingHorizontal: space.md,
    justifyContent: 'center',
  },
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
  send: { width: hitTarget, height: hitTarget, borderRadius: hitTarget / 2, backgroundColor: color.primary, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  sendOff: { backgroundColor: color.paper3 },
  sendPressed: { opacity: 0.85 },
});
