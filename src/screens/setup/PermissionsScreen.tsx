import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Activity, BatteryCharging, Bell, Check, Clock, HeartPulse } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';

import AccessibilityReader from '../../../modules/accessibility-reader';
import { usePhoneSetup } from '../../auth/phoneSteps';
import { HEALTH_TYPES, openHealthSettings, requestTypes, syncHealth, type HealthType } from '../../health';
import { t } from '../../i18n';
import { requestNotifications, usePermissions } from '../../native/usePermissions';
import type { SetupParamList } from '../../navigation/types';
import { useApp } from '../../state/AppState';
import { color, font, hitTarget, leading, radius, space, text } from '../../theme';
import { Label, SwitchRow } from '../../ui';
import { Card } from '../../ui/Card';
import { IconBadge } from '../../ui/IconBadge';
import { Chip } from '../../ui/Widgets';
import { SetupFrame } from './SetupFrame';

const manufacturer = String(
  (Platform.constants as { Manufacturer?: string } | undefined)?.Manufacturer ?? '',
).toLowerCase();

function Step({
  title,
  body,
  granted,
  actionLabel,
  onAction,
  note,
  icon,
  fg,
  bg,
  children,
}: {
  title: string;
  body: string;
  granted: boolean;
  actionLabel: string;
  onAction: () => void;
  note?: string;
  icon: LucideIcon;
  fg: string;
  bg: string;
  children?: ReactNode;
}) {
  return (
    <Card tone={granted ? 'sunk' : 'surface'}>
      <View style={styles.stepHead}>
        <IconBadge icon={icon} fg={fg} bg={bg} size={44} />
        <View style={styles.stepText}>
          <Text style={styles.stepTitle}>{title}</Text>
          <Label tone="ink2">{body}</Label>
        </View>
        {granted ? (
          <View accessible accessibilityLabel={`${title}: ${t.common.allowed}`}>
            <Chip icon={Check} label={t.common.allowed} fg={color.primaryInk} bg={color.primarySoft} />
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            // The spoken name starts with the visible word, and the hint says where it goes.
            accessibilityLabel={`${t.setup.permissions.allow}: ${title}`}
            accessibilityHint={actionLabel}
            onPress={onAction}
            style={({ pressed }) => [styles.allow, pressed && styles.pressed]}
          >
            <Text style={styles.allowText}>{t.setup.permissions.allow}</Text>
          </Pressable>
        )}
      </View>
      {note ? <Label style={styles.note}>{note}</Label> : null}
      {children}
    </Card>
  );
}

export default function PermissionsScreen({ navigation }: NativeStackScreenProps<SetupParamList, 'Permissions'>) {
  const perms = usePermissions();
  const { update } = useApp();
  const phone = usePhoneSetup();
  const [picks, setPicks] = useState<Record<HealthType, boolean>>({
    steps: true,
    sleep: true,
    exercise: false,
    restingHr: false,
  });
  const [healthMessage, setHealthMessage] = useState<string | null>(null);

  const healthGranted = HEALTH_TYPES.some((k) => perms.healthGranted[k]);
  const allowedCount = [perms.accessibility, perms.usage, healthGranted, perms.notifications, perms.battery].filter(
    Boolean,
  ).length;

  const askHealth = async () => {
    setHealthMessage(null);
    const wanted = HEALTH_TYPES.filter((k) => picks[k]);
    if (wanted.length === 0) return;
    const res = await requestTypes(wanted);
    if (res.outcome === 'unavailable') setHealthMessage(t.setup.permissions.health.unavailable);
    else if (res.outcome === 'update_required') setHealthMessage(t.setup.permissions.health.update);
    else if (res.outcome === 'denied') setHealthMessage(t.setup.permissions.health.denied);
    else {
      await update('health', res.granted);
      void syncHealth(res.granted).catch(() => {});
    }
    await perms.refresh();
  };

  const p = t.setup.permissions;
  return (
    <SetupFrame
      step={5}
      title={p.title}
      body={p.body}
      primaryLabel={p.finish}
      onPrimary={() => void phone.next('Permissions')}
      primaryDisabled={phone.busy}
      secondaryLabel={t.common.back}
      onSecondary={navigation.canGoBack() ? () => navigation.goBack() : undefined}
    >
      <View style={styles.list}>
        <Chip
          icon={allowedCount > 0 ? Check : undefined}
          label={p.summary(allowedCount, 5)}
          fg={color.primaryInk}
          bg={color.primarySoft}
        />
        <Step
          icon={Activity}
          fg={color.sleep}
          bg={color.sleepSoft}
          title={p.accessibility.title}
          body={p.accessibility.body}
          granted={perms.accessibility}
          actionLabel={p.accessibility.action}
          onAction={() => AccessibilityReader.openAccessibilitySettings()}
        />
        <Step
          icon={Clock}
          fg={color.screen}
          bg={color.screenSoft}
          title={p.usage.title}
          body={p.usage.body}
          granted={perms.usage}
          actionLabel={p.usage.action}
          onAction={() => AccessibilityReader.openUsageAccessSettings()}
        />
        <Step
          icon={HeartPulse}
          fg={color.accentInk}
          bg={color.smokingSoft}
          title={p.health.title}
          body={p.health.body}
          granted={healthGranted}
          actionLabel={perms.healthAvailability === 'available' ? p.health.action : t.common.tryAgain}
          onAction={() =>
            healthGranted || perms.healthAvailability !== 'available' ? openHealthSettings() : void askHealth()
          }
          note={healthMessage ?? undefined}
        >
          {!healthGranted && perms.healthAvailability === 'available' ? (
            <View style={styles.picks}>
              {HEALTH_TYPES.map((k, i) => (
                <SwitchRow
                  key={k}
                  rule={i > 0}
                  label={t.settings.healthLabels[k]}
                  value={picks[k]}
                  onValueChange={(v) => setPicks((prev) => ({ ...prev, [k]: v }))}
                />
              ))}
            </View>
          ) : null}
          {/* Skip these when the last request already said the same thing in the note above. */}
          {!healthGranted && perms.healthAvailability === 'unavailable' && healthMessage !== p.health.unavailable ? (
            <Label style={styles.note}>{p.health.unavailable}</Label>
          ) : null}
          {!healthGranted && perms.healthAvailability === 'update_required' && healthMessage !== p.health.update ? (
            <Label style={styles.note}>{p.health.update}</Label>
          ) : null}
        </Step>
        <Step
          icon={Bell}
          fg={color.primaryInk}
          bg={color.movementSoft}
          title={p.notifications.title}
          body={p.notifications.body}
          granted={perms.notifications}
          actionLabel={p.notifications.action}
          onAction={async () => {
            await requestNotifications();
            await perms.refresh();
          }}
        />
        <Step
          icon={BatteryCharging}
          fg={color.nutrition}
          bg={color.nutritionSoft}
          title={p.battery.title}
          body={p.battery.body}
          granted={perms.battery}
          actionLabel={p.battery.action}
          onAction={() => AccessibilityReader.requestIgnoreBatteryOptimizations()}
          note={manufacturer.includes('samsung') ? p.battery.samsung : undefined}
        />
      </View>
    </SetupFrame>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
  stepHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  stepText: { flex: 1, gap: space['3xs'] },
  stepTitle: { fontFamily: font.displayMedium, fontSize: text.body, lineHeight: leading.body - 3, color: color.ink },
  allow: {
    minHeight: hitTarget,
    minWidth: hitTarget + space.lg,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    backgroundColor: color.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  allowText: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.onPrimary },
  pressed: { opacity: 0.82 },
  note: { marginTop: space.xs },
  picks: { marginTop: space.xs },
});
