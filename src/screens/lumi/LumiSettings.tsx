import { useFocusEffect } from '@react-navigation/native';
import { BookmarkMinus, Brain, MessageCircle, MessageCircleX } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { getLumiMemory } from '../../agent';
import type { MemoryFact } from '../../agent/types';
import { t } from '../../i18n';
import { navigationRef } from '../../navigation/types';
import { color, font, hitTarget, leading, radius, space, text } from '../../theme';
import { Body, ConfirmPanel, Label, ListGroup, ListItem, SectionHeader } from '../../ui';
import { useLumiAgent } from './useLumiAgent';

/**
 * Settings > Lumi: open a chat, see and forget what Lumi remembers (only facts the user asked it to
 * keep, on this phone), and clear the conversation.
 */
export function LumiSettings() {
  const s = t.lumi.memory;
  const agent = useLumiAgent();
  const [facts, setFacts] = useState<MemoryFact[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [notice, setNotice] = useState<{ text: string; warn: boolean } | null>(null);

  const load = useCallback(async () => {
    try {
      setFacts(await getLumiMemory().list());
      setLoadFailed(false);
    } catch (e) {
      console.warn('[lumi] memory list failed', e);
      setLoadFailed(true);
    }
  }, []);

  // Facts can change in a chat, so the list reloads each time Settings is shown.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const forget = async (id: string) => {
    setFacts((cur) => cur?.filter((f) => f.id !== id) ?? cur);
    try {
      await getLumiMemory().remove(id);
    } catch {
      void load();
    }
  };

  const clearChat = async () => {
    setClearing(true);
    try {
      await agent.clear();
      setNotice({ text: s.cleared, warn: false });
      setConfirming(false);
    } catch {
      setNotice({ text: s.clearFailed, warn: true });
    } finally {
      setClearing(false);
    }
  };

  return (
    <View style={styles.group}>
      <SectionHeader title={s.section} />
      <ListGroup>
        <ListItem
          icon={MessageCircle}
          fg={color.primaryInk}
          bg={color.primarySoft}
          title={t.lumi.entry.talk}
          subtitle={t.lumi.entry.settingsRow}
          onPress={() => navigationRef.navigate('Lumi', { entry: 'chat' })}
          chevron
        />
        {!confirming ? (
          <ListItem
            icon={MessageCircleX}
            fg={color.warnInk}
            bg={color.accentSoft}
            title={s.clearChat}
            subtitle={s.clearChatBody}
            onPress={() => {
              setNotice(null);
              setConfirming(true);
            }}
          />
        ) : null}
      </ListGroup>
      {confirming ? (
        <ConfirmPanel
          body={s.clearConfirmBody}
          confirmLabel={s.clearConfirm}
          cancelLabel={t.common.cancel}
          onConfirm={() => void clearChat()}
          onCancel={() => setConfirming(false)}
          busy={clearing}
        />
      ) : null}
      {notice ? (
        <Label tone={notice.warn ? 'warn' : 'primary'} accessibilityLiveRegion="polite">
          {notice.text}
        </Label>
      ) : null}

      <SectionHeader title={s.title} />
      <ListGroup inset="edge">
        <View style={styles.intro}>
          <Brain size={18} color={color.primaryInk} />
          <Label style={styles.flex}>{s.body}</Label>
        </View>
        {loadFailed ? (
          <View style={styles.intro}>
            <Body tone="warn">{s.loadFailed}</Body>
          </View>
        ) : facts && facts.length === 0 ? (
          <View style={styles.intro}>
            <Body tone="muted">{s.empty}</Body>
          </View>
        ) : (
          (facts ?? []).map((f) => (
            <View key={f.id} style={styles.fact}>
              <Text style={styles.factText}>{f.text}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={s.removeA11y(f.text)}
                onPress={() => void forget(f.id)}
                android_ripple={{ color: color.hairline, borderless: true, radius: hitTarget / 2 }}
                style={({ pressed }) => [styles.forget, pressed && styles.pressed]}
              >
                <BookmarkMinus size={18} color={color.warnInk} />
                <Text style={styles.forgetText}>{s.remove}</Text>
              </Pressable>
            </View>
          ))
        )}
      </ListGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.sm },
  flex: { flex: 1 },
  intro: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingVertical: space.sm },
  fact: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingStart: space.md, paddingEnd: space.xs, paddingVertical: space['2xs'] },
  factText: { flex: 1, fontFamily: font.body, fontSize: text.body, lineHeight: leading.body, color: color.ink },
  forget: {
    minHeight: hitTarget,
    minWidth: hitTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space['2xs'],
    paddingHorizontal: space.xs,
    borderRadius: radius.pill,
  },
  forgetText: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.warnInk },
  pressed: { backgroundColor: color.surfaceSunk },
});
