import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  BedDouble,
  Bell,
  Clock,
  Compass,
  Dumbbell,
  Eye,
  Flame,
  Footprints,
  HeartHandshake,
  HeartPulse,
  KeyRound,
  UserPlus,
  LogOut,
  ShieldCheck,
  ScanText,
  Smartphone,
  Sparkles,
  Trash2,
  TriangleAlert,
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';

import AccessibilityReader from '../../modules/accessibility-reader';
import { clearPhoneData, currentUserId, forgetAccountOnPhone, prepareLogOut } from '../auth/afterAuth';
import { useAuth } from '../auth/AuthProvider';
import { MIN_PASSWORD, passwordError } from '../auth/validate';
import { config } from '../config';
import { clearAllData } from '../db';
import { FaithSettings } from '../faith/ui/FaithSettings';
import { LumiSettings } from './lumi/LumiSettings';
import { SupportSettings } from '../support/ui/SupportSettings';
import { HEALTH_TYPES, requestTypes, syncHealth, type HealthType } from '../health';
import { t } from '../i18n';
import { navigationRef, resetTo } from '../navigation/types';
import { useApp } from '../state/AppState';
import { signOutCloud } from '../sync/client';
import { color, font, leading, space, text } from '../theme';
import {
  Body,
  Button,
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
import { Card } from '../ui/Card';
import { TextField } from '../ui/TextField';
import { passwordMessage, problemMessage } from './auth/authErrors';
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
  const auth = useAuth();
  // Account section: which panel is open, and the change-password form.
  const [mode, setMode] = useState<'password' | 'logout' | 'delete' | null>(null);
  const [busy, setBusy] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [repeatPassword, setRepeatPassword] = useState('');
  const [passwordTried, setPasswordTried] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const closePanel = () => {
    setMode(null);
    setNewPassword('');
    setRepeatPassword('');
    setPasswordTried(false);
    setError(null);
  };

  const newPasswordError = passwordTried ? passwordMessage(passwordError(newPassword, true)) : null;
  const repeatError = passwordTried && repeatPassword !== newPassword ? s.passwordsDiffer : null;

  const savePassword = async () => {
    setPasswordTried(true);
    setError(null);
    if (passwordError(newPassword, true) || repeatPassword !== newPassword || busy) return;
    setBusy(true);
    const result = await auth.changePassword(newPassword);
    setBusy(false);
    if (!result.ok) {
      setError(problemMessage(result.problem));
      return;
    }
    closePanel();
    setNotice(s.passwordSaved);
  };

  /**
   * Log out: the latest tasks are saved to the account and this phone's own settings remembered
   * for it first, then this phone's personal data goes. The account and the downloaded models stay.
   */
  const logOut = async () => {
    setBusy(true);
    setError(null);
    try {
      // A guest cannot log back in, so there is nothing to keep for later.
      if (!auth.isGuest && !(await prepareLogOut())) {
        // Offline: logging out now would lose the newest ticks, so stay signed in.
        setError(s.logOutNotSaved);
        return;
      }
      await clearPhoneData({ models: false });
      await auth.signOut();
      await reloadSettings();
      resetTo('Auth');
    } catch {
      setError(s.logOutFailed);
    } finally {
      setBusy(false);
    }
  };

  /** Delete account: the account's data and the account are deleted first; only then is the phone wiped. */
  const deleteAccount = async () => {
    setBusy(true);
    setError(null);
    const userId = await currentUserId();
    const result = await auth.deleteAccount();
    if (!result.ok) {
      setBusy(false);
      setError(result.problem === 'login_again' ? t.auth.errors.login_again : s.deleteAccountFailed);
      return;
    }
    try {
      await forgetAccountOnPhone(userId);
      await clearPhoneData({ models: true });
      await reloadSettings();
    } finally {
      setBusy(false);
      resetTo('Auth');
    }
  };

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

  // The tab guide shows whenever guideSeen is false (src/ui/GuideTour.tsx); start it from Today.
  const showGuide = async () => {
    await update('guideSeen', false);
    navigationRef.navigate('Tabs', { screen: 'Today' });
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
      resetTo('Auth');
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
            <IconBadge icon={ShieldCheck} fg={color.night} bg={color.primaryGlow} size={44} />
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
            fg={color.primaryInk}
            bg={color.primarySoft}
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
              fg={color.primaryInk}
              bg={color.primarySoft}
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
            fg={color.primaryInk}
            bg={color.primarySoft}
            title={s.captureRow}
            subtitle={s.captureRowHint}
            onPress={() => navigationRef.navigate('Capture')}
            chevron
          />
          <ListItem
            icon={Compass}
            fg={color.primaryInk}
            bg={color.primarySoft}
            title={t.guide.replay}
            subtitle={t.guide.replayHint}
            onPress={() => void showGuide()}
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

      {/* The opt-in daily Quran verse and its attribution (src/faith). */}
      <Reveal index={6} style={styles.group}>
        <FaithSettings />
      </Reveal>

      {/* Lumi: open a chat, what Lumi remembers, clear the conversation (src/screens/lumi). */}
      <Reveal index={6}>
        <LumiSettings />
      </Reveal>

      {/* Support: someone you trust (phone only) and what to do in danger (src/support). */}
      <Reveal index={6}>
        <SupportSettings />
      </Reveal>

      {config.cloudConfigured ? (
        <Reveal index={6} style={styles.group}>
          <SectionHeader title={s.account} />
          {auth.email ? <Label>{s.signedInAs(auth.email)}</Label> : null}
          {auth.isGuest ? <Label>{s.guestLabel}</Label> : null}
          {mode === null ? (
            <ListGroup>
              {auth.isGuest ? (
                // A guest becomes an account with the same id, so nothing is lost (AuthProvider.signUp).
                <ListItem
                  icon={UserPlus}
                  fg={color.primaryInk}
                  bg={color.primarySoft}
                  title={s.saveProgress}
                  subtitle={s.saveProgressBody}
                  onPress={() => navigationRef.navigate('Auth', { screen: 'SignUp' })}
                  chevron
                />
              ) : (
                <ListItem
                  icon={KeyRound}
                  fg={color.primaryInk}
                  bg={color.primarySoft}
                  title={s.changePassword}
                  onPress={() => {
                    setNotice(null);
                    setMode('password');
                  }}
                  chevron
                />
              )}
              <ListItem
                icon={LogOut}
                fg={color.primaryInk}
                bg={color.primarySoft}
                title={s.logOut}
                subtitle={auth.isGuest ? s.guestLogOutBody : s.logOutBody}
                onPress={() => {
                  setNotice(null);
                  setMode('logout');
                }}
                chevron
              />
              <ListItem
                icon={Trash2}
                fg={color.warnInk}
                bg={color.accentSoft}
                tone="warn"
                title={s.deleteAccountTitle}
                subtitle={s.deleteAccountBody}
                onPress={() => {
                  setNotice(null);
                  setMode('delete');
                }}
                chevron
              />
            </ListGroup>
          ) : mode === 'password' ? (
            <Card>
              <View style={styles.form}>
                <TextField
                  label={s.newPassword}
                  value={newPassword}
                  onChangeText={setNewPassword}
                  error={newPasswordError}
                  hint={t.auth.passwordHint(MIN_PASSWORD)}
                  password
                  autoComplete="new-password"
                  textContentType="newPassword"
                  editable={!busy}
                />
                <TextField
                  label={s.repeatPassword}
                  value={repeatPassword}
                  onChangeText={setRepeatPassword}
                  error={repeatError}
                  password
                  autoComplete="new-password"
                  textContentType="newPassword"
                  returnKeyType="go"
                  onSubmitEditing={() => void savePassword()}
                  editable={!busy}
                />
                <View style={styles.buttonsTight}>
                  <Button label={busy ? s.savingPassword : s.savePassword} onPress={() => void savePassword()} loading={busy} />
                  <Button variant="secondary" label={t.common.cancel} onPress={closePanel} disabled={busy} />
                </View>
              </View>
            </Card>
          ) : (
            <Card tone="accent" flat>
              <View style={styles.privacy}>
                <IconBadge icon={mode === 'delete' ? TriangleAlert : LogOut} fg={color.night} bg={color.accent} size={44} />
                <Body style={styles.privacyText}>{mode === 'delete' ? s.deleteAccountConfirmBody : auth.isGuest ? s.guestLogOutConfirmBody : s.logOutConfirmBody}</Body>
              </View>
              <View style={styles.buttons}>
                <Button
                  label={
                    mode === 'delete'
                      ? busy
                        ? s.deletingAccount
                        : s.deleteAccountConfirm
                      : busy
                        ? s.loggingOut
                        : s.logOutConfirm
                  }
                  onPress={() => void (mode === 'delete' ? deleteAccount() : logOut())}
                  loading={busy}
                />
                <Button variant="secondary" label={t.common.cancel} onPress={closePanel} disabled={busy} />
              </View>
            </Card>
          )}
          {notice ? <Label tone="primary">{notice}</Label> : null}
          {error ? <Body tone="warn">{error}</Body> : null}
        </Reveal>
      ) : null}

      {!config.cloudConfigured ? (
      <Reveal index={7} style={styles.group}>
        <SectionHeader title={s.deleteTitle} />
        {!confirming ? (
          <ListGroup>
            <ListItem
              icon={Trash2}
              fg={color.warnInk}
              bg={color.accentSoft}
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
      ) : null}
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
  // Full onNight: the coral glow peaks in this corner and muted text would drop under 4.5:1.
  heroStatus: { color: color.onNight },
  // Centred on the first line of the status text.
  dot: { width: space.xs, height: space.xs, borderRadius: space['2xs'], marginTop: (leading.sm - space.xs) / 2 },
  dotOn: { backgroundColor: color.primaryGlow },
  dotOff: { backgroundColor: color.accent },
  privacy: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  privacyText: { flex: 1, gap: space.xs },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: space.md },
  buttonsTight: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  form: { gap: space.md },
});
