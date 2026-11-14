import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  BedDouble,
  Bell,
  Clock,
  Dumbbell,
  Eye,
  Flame,
  Footprints,
  HeartHandshake,
  HeartPulse,
  ShieldCheck,
  ScanText,
  Smartphone,
  Sparkles,
  Trash2,
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';

import AccessibilityReader from '../../modules/accessibility-reader';
import { config } from '../config';
import { clearAllData } from '../db';
import { HEALTH_TYPES, requestTypes, syncHealth, type HealthType } from '../health';
import { t } from '../i18n';
import { navigationRef, resetTo } from '../navigation/types';
import { useApp } from '../state/AppState';
import { signOutCloud } from '../sync/client';
import { color, font, leading, space, text } from '../theme';
import {
  Body,
  ConfirmPanel,
  IconBadge,
  Label,
  ListGroup,
  ListItem,
  NightCard,
  PageHeader,
  Reveal,
  Screen,
  SectionHeader,
  Stepper,
} from '../ui';
import { clearThumbnails } from '../utils/fileLogger';
import { DEFAULT_REMINDER_MIN } from '../streak/notificationPlan';

const STEP = 15;
const DAY = 24 * 60;
const wrap = (m: number) => ((m % DAY) + DAY) % DAY;
const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

const TYPE_ICON: Record<string, LucideIcon> = {
  reminder: Bell,
  atRisk: Flame,
  recovery: HeartHandshake,
  reengage: Sparkles,
};

const SOURCE_ICON: Record<'capture' | 'usage' | 'health', LucideIcon> = {
  capture: Eye,
  usage: Smartphone,
  health: HeartPulse,
};

const HEALTH_ICON: Record<string, LucideIcon> = {
  steps: Footprints,
  sleep: BedDouble,
  exercise: Dumbbell,
  restingHr: HeartPulse,
};

/** Gives a Stepper the same side padding as a ListItem. */
function StepRow({ children }: { children: React.ReactNode }) {
  return <View style={styles.stepRow}>{children}</View>;
}

export default function SettingsScreen() {
  const { settings, update, reloadSettings, bumpData } = useApp();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const s = t.settings;

  const setHealthType = async (type: HealthType, on: boolean) => {
    if (!on) {
      await update('health', { ...settings.health, [type]: false });
      return;
    }
    const res = await requestTypes([type]);
    const granted = res.granted[type];
    const next = { ...settings.health, [type]: granted };
    await update('health', next);
    if (granted)
      void syncHealth(next)
        .then(() => bumpData())
        .catch(() => {});
  };

  const setSource = async (key: 'capture' | 'usage' | 'health', on: boolean) => {
    await update('sources', { ...settings.sources, [key]: on });
    if (key === 'capture') {
      try {
        await AccessibilityReader.setPaused(!on);
      } catch {
        // The service may not be running yet.
      }
    }
  };

  const deleteEverything = async () => {
    setDeleting(true);
    setError(null);
    try {
      await AccessibilityReader.cancelStreakNotifications().catch(() => {});
      await AccessibilityReader.deleteAllCaptured();
      await AccessibilityReader.deleteModel().catch(() => {});
      clearThumbnails();
      await signOutCloud();
      await clearAllData();
      await reloadSettings();
      setConfirming(false);
      resetTo('Setup');
    } catch {
      setError(s.deleteFailed);
    } finally {
      setDeleting(false);
    }
  };

  const auto = settings.reminderMinutes == null;
  const reminder = settings.reminderMinutes ?? DEFAULT_REMINDER_MIN;
  const cloud = config.cloudConfigured;

  return (
    <Screen contentStyle={styles.content}>
      <PageHeader kicker={s.kicker} title={s.title} />

      {/* The hero is the privacy promise: what stays on the phone and what leaves it. */}
      <Reveal index={0}>
        <NightCard>
          <View style={styles.heroTop}>
            <IconBadge icon={ShieldCheck} fg={color.night} bg={color.brass} size={44} />
            <Text accessibilityRole="header" style={styles.heroTitle}>
              {s.privacy}
            </Text>
          </View>
          <Text style={styles.heroBody}>{s.privacyBody}</Text>
          <Text style={styles.heroNote}>{s.privacyGemini}</Text>
          <View style={styles.cloud} accessible accessibilityLabel={`${s.cloud}: ${cloud ? s.cloudOn : s.cloudOff}`}>
            <View style={[styles.dot, cloud ? styles.dotOn : styles.dotOff]} />
            <Text style={[styles.heroNote, styles.heroStatus]}>{cloud ? s.cloudOn : s.cloudOff}</Text>
          </View>
        </NightCard>
      </Reveal>

      <Reveal index={1} style={styles.group}>
        <SectionHeader title={s.reminders} />
        <ListGroup inset="edge">
          <ListItem
            icon={Clock}
            fg={color.brassInk}
            bg={color.brassSoft}
            title={s.reminderAuto}
            subtitle={s.reminderAutoHint}
            toggle={{ value: auto, onValueChange: (v) => void update('reminderMinutes', v ? null : reminder) }}
          />
          {!auto ? (
            <StepRow>
              <Stepper
                inline
                label={s.reminderTime}
                valueText={clock(reminder)}
                decrementLabel={`${s.reminderTime}, ${s.earlier}`}
                incrementLabel={`${s.reminderTime}, ${s.later}`}
                onDecrement={() => void update('reminderMinutes', wrap(reminder - STEP))}
                onIncrement={() => void update('reminderMinutes', wrap(reminder + STEP))}
              />
            </StepRow>
          ) : null}
          <StepRow>
            <Stepper
              inline
              label={s.maxPerDay}
              valueText={String(settings.maxPerDay)}
              decrementLabel={`${s.maxPerDay}, ${s.fewer}`}
              incrementLabel={`${s.maxPerDay}, ${s.more}`}
              canDecrement={settings.maxPerDay > 1}
              canIncrement={settings.maxPerDay < 2}
              onDecrement={() => void update('maxPerDay', Math.max(1, settings.maxPerDay - 1))}
              onIncrement={() => void update('maxPerDay', Math.min(2, settings.maxPerDay + 1))}
            />
          </StepRow>
        </ListGroup>
      </Reveal>

      <Reveal index={2} style={styles.group}>
        <SectionHeader title={s.quietHours} />
        <ListGroup inset="edge">
          <StepRow>
            <Stepper
              inline
              label={s.quietStart}
              valueText={clock(settings.quietStartMin)}
              decrementLabel={`${s.quietStart}, ${s.earlier}`}
              incrementLabel={`${s.quietStart}, ${s.later}`}
              onDecrement={() => void update('quietStartMin', wrap(settings.quietStartMin - STEP))}
              onIncrement={() => void update('quietStartMin', wrap(settings.quietStartMin + STEP))}
            />
          </StepRow>
          <StepRow>
            <Stepper
              inline
              label={s.quietEnd}
              valueText={clock(settings.quietEndMin)}
              decrementLabel={`${s.quietEnd}, ${s.earlier}`}
              incrementLabel={`${s.quietEnd}, ${s.later}`}
              onDecrement={() => void update('quietEndMin', wrap(settings.quietEndMin - STEP))}
              onIncrement={() => void update('quietEndMin', wrap(settings.quietEndMin + STEP))}
            />
          </StepRow>
        </ListGroup>
        <Label style={styles.footnote}>{s.quietHint}</Label>
      </Reveal>

      <Reveal index={3} style={styles.group}>
        <SectionHeader title={s.types} />
        <ListGroup>
          {(Object.keys(s.typeLabels) as (keyof typeof s.typeLabels)[]).map((k) => (
            <ListItem
              key={k}
              icon={TYPE_ICON[k] ?? Bell}
              fg={color.brassInk}
              bg={color.brassSoft}
              title={s.typeLabels[k]}
              toggle={{ value: settings.types[k], onValueChange: (v) => void update('types', { ...settings.types, [k]: v }) }}
            />
          ))}
        </ListGroup>
      </Reveal>

      <Reveal index={4} style={styles.group}>
        <SectionHeader title={s.dataSources} />
        <ListGroup>
          <ListItem
            icon={ScanText}
            fg={color.brassInk}
            bg={color.brassSoft}
            title={s.captureRow}
            subtitle={s.captureRowHint}
            onPress={() => navigationRef.navigate('Capture')}
            chevron
          />
          {(['capture', 'usage', 'health'] as const).map((k) => (
            <ListItem
              key={k}
              icon={SOURCE_ICON[k]}
              fg={color.screen}
              bg={color.screenSoft}
              title={s.sourceLabels[k]}
              subtitle={s.sourceHints[k]}
              toggle={{ value: settings.sources[k], onValueChange: (v) => void setSource(k, v) }}
            />
          ))}
        </ListGroup>
      </Reveal>

      {settings.sources.health ? (
        <Reveal index={5} style={styles.group}>
          <SectionHeader title={s.healthTypes} />
          <ListGroup>
            {HEALTH_TYPES.map((k) => (
              <ListItem
                key={k}
                icon={HEALTH_ICON[k] ?? HeartPulse}
                fg={color.sleep}
                bg={color.sleepSoft}
                title={s.healthLabels[k]}
                toggle={{ value: settings.health[k], onValueChange: (v) => void setHealthType(k, v) }}
              />
            ))}
          </ListGroup>
        </Reveal>
      ) : null}

      <Reveal index={6} style={styles.group}>
        {!confirming ? (
          <ListGroup>
            <ListItem
              icon={Trash2}
              fg={color.warnInk}
              bg={color.roseSoft}
              tone="warn"
              title={s.deleteAction}
              subtitle={s.deleteBody}
              onPress={() => setConfirming(true)}
            />
          </ListGroup>
        ) : (
          <ConfirmPanel
            body={s.deleteConfirmBody}
            confirmLabel={deleting ? s.deleting : s.deleteConfirm}
            cancelLabel={t.common.cancel}
            onConfirm={() => void deleteEverything()}
            onCancel={() => setConfirming(false)}
            busy={deleting}
          />
        )}
        {error ? (
          <Body tone="warn" accessibilityLiveRegion="polite">
            {error}
          </Body>
        ) : null}
      </Reveal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.lg },
  group: { gap: space.sm },
  stepRow: { paddingHorizontal: space.md },
  footnote: { paddingHorizontal: space.md },

  heroTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  heroTitle: { flex: 1, fontFamily: font.display, fontSize: text.lg, lineHeight: leading.lg, color: color.onNight },
  heroBody: { fontFamily: font.body, fontSize: text.body, lineHeight: leading.body, color: color.onNight },
  heroNote: { flexShrink: 1, fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.onNightMuted },
  cloud: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xs },
  // Full onNight: the rose glow peaks in this corner and muted text would drop under 4.5:1.
  heroStatus: { color: color.onNight },
  // Centred on the first line of the status text.
  dot: { width: space.xs, height: space.xs, borderRadius: space['2xs'], marginTop: (leading.sm - space.xs) / 2 },
  dotOn: { backgroundColor: color.brassGlow },
  dotOff: { backgroundColor: color.rose },
});
