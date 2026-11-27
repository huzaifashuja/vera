import { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Activity,
  BatteryCharging,
  ChevronDown,
  ChevronUp,
  Gauge,
  Image as ImageIcon,
  Camera,
  Music2,
  PauseCircle,
  Share2,
  Trash2,
  CirclePlay,
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import * as Sharing from 'expo-sharing';

import AccessibilityReader, {
  type AppSettings,
  type ContentApp,
  type ContentCategory,
  type Diagnostics,
  type StoredItem,
} from '../../modules/accessibility-reader';
import { t } from '../i18n';
import { navigationRef } from '../navigation/types';
import { color, font, hitTarget, leading, space, text, tracking } from '../theme';
import {
  Body,
  Button,
  Card,
  Chip,
  ConfirmPanel,
  EmptyState,
  Heading,
  IconBadge,
  Label,
  ListGroup,
  ListItem,
  NightCard,
  PageHeader,
  Reveal,
  Screen,
  SectionHeader,
  Skeleton,
} from '../ui';
import { ClassifierPicker } from '../ui/ClassifierPicker';
import {
  clearThumbnails,
  createThumbnailsZip,
  exportItemsJsonl,
  getThumbnailUris,
  saveThumbnail,
} from '../utils/fileLogger';
import { parseEvent, storedToParseInput } from '../utils/parseEvent';

const APPS: ContentApp[] = ['instagram', 'youtube', 'tiktok'];

const APP_ICON: Record<ContentApp, LucideIcon> = { instagram: Camera, youtube: CirclePlay, tiktok: Music2 };

const CATEGORY_CHIP: Record<ContentCategory, { fg: string; bg: string }> = {
  food_nutrition: { fg: color.ink2, bg: color.nutritionSoft },
  fitness_movement: { fg: color.ink2, bg: color.movementSoft },
  sleep_disrupting_late_night: { fg: color.ink2, bg: color.sleepSoft },
  motivational_educational: { fg: color.ink2, bg: color.primarySoft },
  passive_entertainment: { fg: color.ink2, bg: color.screenSoft },
  smoking_vaping: { fg: color.ink2, bg: color.smokingSoft },
  other: { fg: color.ink2, bg: color.paper2 },
};

const manufacturer = String(
  (Platform.constants as { Manufacturer?: string } | undefined)?.Manufacturer ?? '',
).toLowerCase();

function Field({ label, value }: { label: string; value: string | null }) {
  return (
    <View style={styles.fieldRow}>
      <Label style={styles.fieldLabel}>{label}</Label>
      <Body style={styles.fieldValue}>{value && value.length > 0 ? value : t.common.none}</Body>
    </View>
  );
}

function timeAgo(ms: number): string {
  if (!ms) return t.capture.ago.never;
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return t.capture.ago.seconds(s);
  if (s < 3600) return t.capture.ago.minutes(Math.round(s / 60));
  return new Date(ms).toLocaleTimeString();
}

export default function CaptureScreen() {
  const [serviceEnabled, setServiceEnabled] = useState<boolean | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [diag, setDiag] = useState<Diagnostics | null>(null);
  const [items, setItems] = useState<StoredItem[]>([]);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [diagOpen, setDiagOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const refreshItems = useCallback(async () => {
    try {
      const [latest, count] = await Promise.all([
        AccessibilityReader.getItems(0, 30),
        AccessibilityReader.getItemCount(),
      ]);
      setItems(latest);
      setTotal(count);
    } catch {
      // Keep what is on screen.
    }
  }, []);

  const refreshStatus = useCallback(async () => {
    try {
      const [enabled, s, d] = await Promise.all([
        AccessibilityReader.isServiceEnabled(),
        AccessibilityReader.getAppSettings(),
        AccessibilityReader.getDiagnostics(),
      ]);
      setServiceEnabled(enabled);
      setSettings(s);
      setDiag(d);
    } catch {
      setServiceEnabled(false);
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
    void refreshItems();

    const sub = AccessibilityReader.addListener('onContentEvent', (event) => {
      void saveThumbnail(event.thumbBase64);
      void refreshItems();
    });
    const interval = setInterval(() => void refreshStatus(), 2000);
    return () => {
      sub.remove();
      clearInterval(interval);
    };
  }, [refreshItems, refreshStatus]);

  const toggleApp = async (app: ContentApp, enabled: boolean) => {
    await AccessibilityReader.setAppEnabled(app, enabled);
    await refreshStatus();
  };

  const togglePaused = async (paused: boolean) => {
    await AccessibilityReader.setPaused(paused);
    await refreshStatus();
  };

  const run = async (task: () => Promise<string | void>) => {
    setBusy(true);
    setMessage(null);
    try {
      const result = await task();
      if (result) setMessage(result);
    } catch (error) {
      setMessage(t.capture.failed(String(error)));
    } finally {
      setBusy(false);
    }
  };

  const onDelete = () =>
    run(async () => {
      await AccessibilityReader.deleteAllCaptured();
      clearThumbnails();
      await refreshItems();
      setConfirmDelete(false);
      return t.capture.deletedMsg;
    });

  const onShareItems = () =>
    run(async () => {
      if (!(await Sharing.isAvailableAsync())) return t.capture.sharingOff;
      const all = await AccessibilityReader.getItems(0, 5000);
      const uri = await exportItemsJsonl(all);
      await Sharing.shareAsync(uri, { mimeType: 'application/x-ndjson', dialogTitle: t.capture.shareItems });
    });

  const onShareThumbs = () =>
    run(async () => {
      if (getThumbnailUris().length === 0) return t.capture.noThumbs;
      if (!(await Sharing.isAvailableAsync())) return t.capture.sharingOff;
      const zipUri = await createThumbnailsZip();
      if (!zipUri) return t.capture.noThumbs;
      await Sharing.shareAsync(zipUri, { mimeType: 'application/zip', dialogTitle: t.capture.shareThumbs });
    });

  const guard = (fn: () => Promise<void>) => () => {
    if (!busy) void fn();
  };

  const paused = settings?.paused ?? false;

  return (
    <Screen contentStyle={styles.content}>
      <PageHeader
        title={t.capture.title}
        subtitle={t.capture.subtitle}
        back={
          navigationRef.isReady() && navigationRef.canGoBack()
            ? { label: t.tabs.settings, accessibilityLabel: t.common.back, onPress: () => navigationRef.goBack() }
            : undefined
        }
      />

      <Reveal index={0}>
        <NightCard>
          <View style={styles.statusTop}>
            <View style={styles.statusText}>
              <Text style={styles.statusLabel}>{t.capture.service}</Text>
              {serviceEnabled === null ? (
                <Skeleton height={24} width="40%" />
              ) : (
                <View
                  style={styles.statusLine}
                  accessible
                  accessibilityLabel={`${t.capture.service}: ${serviceEnabled ? t.capture.serviceOn : t.capture.serviceOff}`}
                >
                  <View style={[styles.statusDot, serviceEnabled ? styles.dotOn : styles.dotOff]} />
                  <Text style={styles.statusValue}>{serviceEnabled ? t.common.on : t.common.off}</Text>
                </View>
              )}
            </View>
            <IconBadge icon={Activity} fg={color.night} bg={color.primaryGlow} size={48} />
          </View>
          {serviceEnabled === false ? <Text style={styles.statusHint}>{t.capture.serviceOffHint}</Text> : null}
          {serviceEnabled === false ? (
            <Button
              variant="night"
              label={t.capture.openAccessibility}
              onPress={() => AccessibilityReader.openAccessibilitySettings()}
            />
          ) : null}
        </NightCard>
      </Reveal>

      <Reveal index={1}>
        {/* Rose while paused, so a paused capture shows at a glance. */}
        <ListGroup style={paused ? styles.pausedGroup : undefined}>
          <ListItem
            icon={PauseCircle}
            fg={paused ? color.night : color.primaryInk}
            bg={paused ? color.accent : color.primarySoft}
            title={t.capture.pauseAll}
            accessibilityLabel={t.capture.pauseA11y}
            toggle={{ value: paused, onValueChange: (v) => void togglePaused(v) }}
          />
        </ListGroup>
      </Reveal>

      <Reveal index={2} style={styles.gap}>
        <SectionHeader title={t.capture.appsToRead} />
        <ListGroup>
          {APPS.map((key) => (
            <ListItem
              key={key}
              icon={APP_ICON[key]}
              fg={color.screen}
              bg={color.screenSoft}
              title={t.apps[key]}
              accessibilityLabel={t.capture.readApp(t.apps[key])}
              toggle={{ value: settings?.apps[key] ?? true, onValueChange: (v) => void toggleApp(key, v) }}
            />
          ))}
        </ListGroup>
      </Reveal>

      <Reveal index={3} style={styles.gap}>
        <SectionHeader title={t.capture.classifier.title} />
        <ClassifierPicker />
        <ListGroup>
          <ListItem
            icon={Gauge}
            fg={color.primaryInk}
            bg={color.primarySoft}
            title={t.capture.classifier.compare}
            chevron
            onPress={() => navigationRef.navigate('Evals')}
          />
        </ListGroup>
      </Reveal>

      {diag ? (
        <Reveal index={4} style={styles.gap}>
          <Card pad={0}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.capture.doing}
              accessibilityState={{ expanded: diagOpen }}
              onPress={() => setDiagOpen((v) => !v)}
              android_ripple={{ color: color.hairline }}
              style={styles.diagHeader}
            >
              <IconBadge icon={Activity} fg={color.screen} bg={color.screenSoft} size={38} />
              <Body style={styles.diagTitle}>{t.capture.doing}</Body>
              {diagOpen ? <ChevronUp size={20} color={color.muted} /> : <ChevronDown size={20} color={color.muted} />}
            </Pressable>
            {diagOpen ? (
              <View style={styles.diagBody}>
                <Field
                  label={t.capture.fields.service}
                  value={diag.serviceConnected ? t.capture.connected : t.capture.notConnected}
                />
                <Field
                  label={t.capture.fields.session}
                  value={
                    diag.sessionApp
                      ? `${t.apps[diag.sessionApp]}, ${diag.ticking ? t.capture.capturing : t.capture.idle}`
                      : t.capture.noSession
                  }
                />
                <Field label={t.capture.fields.lastTick} value={timeAgo(diag.lastTickAt)} />
                <Field label={t.capture.fields.screenshots} value={t.capture.shots(diag.shotsOk, diag.shotsFailed)} />
                <Field
                  label={t.capture.fields.lastError}
                  value={
                    diag.lastErrorCode == null
                      ? null
                      : `${diag.lastErrorCode}, ${diag.lastErrorText}, ${timeAgo(diag.lastErrorAt)}`
                  }
                />
                <Field label={t.capture.fields.reels} value={t.capture.reelsSaved(diag.reelsFlushed, total)} />
                <Field
                  label={t.capture.fields.battery}
                  value={diag.ignoringBatteryOptimizations ? t.capture.batteryOff : t.capture.batteryOn}
                />
              </View>
            ) : null}
          </Card>

          {!diag.ignoringBatteryOptimizations ? (
            <Card>
              <View style={styles.pauseRow}>
                <IconBadge icon={BatteryCharging} fg={color.primaryInk} bg={color.primarySoft} size={44} />
                <View style={styles.statusText}>
                  <Body>{t.capture.fields.battery}</Body>
                  <Label>{t.capture.batteryOn}</Label>
                </View>
              </View>
              <Button
                variant="secondary"
                label={t.capture.allowBackground}
                onPress={() => AccessibilityReader.requestIgnoreBatteryOptimizations()}
                style={styles.cardButton}
              />
            </Card>
          ) : null}

          {manufacturer.includes('samsung') ? (
            <Card tone="sunk" flat>
              <View style={styles.stack}>
                <Heading level={3}>{t.capture.samsungTitle}</Heading>
                <Label tone="ink2">{t.capture.samsung1}</Label>
                <Label tone="ink2">{t.capture.samsung2}</Label>
                <Label tone="ink2">{t.capture.samsung3}</Label>
              </View>
            </Card>
          ) : null}
        </Reveal>
      ) : null}

      <Reveal index={5} style={styles.gap}>
        <SectionHeader title={t.capture.yourData} />
        <ListGroup>
          <ListItem
            icon={Share2}
            fg={color.primaryInk}
            bg={color.primarySoft}
            title={t.capture.shareItems}
            chevron
            onPress={guard(onShareItems)}
          />
          <ListItem
            icon={ImageIcon}
            fg={color.primaryInk}
            bg={color.primarySoft}
            title={t.capture.shareThumbs}
            chevron
            onPress={guard(onShareThumbs)}
          />
        </ListGroup>
        {confirmDelete ? (
          <ConfirmPanel
            body={t.capture.deleteCapturedConfirmBody}
            confirmLabel={t.capture.deleteCapturedConfirm}
            cancelLabel={t.common.cancel}
            onConfirm={guard(onDelete)}
            onCancel={() => setConfirmDelete(false)}
            busy={busy}
          />
        ) : (
          <ListGroup>
            <ListItem
              icon={Trash2}
              fg={color.warnInk}
              bg={color.accentSoft}
              tone="warn"
              title={t.capture.deleteCaptured}
              subtitle={t.capture.deleteCapturedHint}
              onPress={() => setConfirmDelete(true)}
            />
          </ListGroup>
        )}
        {message ? <Label accessibilityLiveRegion="polite">{message}</Label> : null}
      </Reveal>

      <Reveal index={6}>
        <SectionHeader title={t.capture.recent} />
      </Reveal>

      {items.length === 0 ? (
        <Card>
          <EmptyState title={t.capture.emptyTitle} body={t.capture.emptyBody} />
        </Card>
      ) : (
        <View style={styles.list}>
          {items.map((item) => {
            const p = parseEvent(storedToParseInput(item));
            const open = expanded === item.reelId;
            const notVideo = item.model === 'not_video';
            const categoryLabel = notVideo ? t.capture.notVideo : (t.categories[item.category] ?? item.category);
            const chip = CATEGORY_CHIP[item.category] ?? CATEGORY_CHIP.other;
            const AppIcon = APP_ICON[item.app] ?? Activity;
            return (
              <Card
                key={item.reelId}
                onPress={() => setExpanded(open ? null : item.reelId)}
                accessibilityLabel={t.capture.reelA11y(t.apps[item.app] ?? item.app, categoryLabel)}
                accessibilityState={{ expanded: open }}
              >
                <View style={styles.reelHead}>
                  <IconBadge icon={AppIcon} fg={color.screen} bg={color.screenSoft} size={44} />
                  <View style={styles.statusText}>
                    <Body style={styles.rowApp}>{t.apps[item.app] ?? item.app}</Body>
                    <Label style={styles.figures}>
                      {`${new Date(item.startTs).toLocaleTimeString()}, ${Math.round(item.dwellMs / 1000)}s`}
                    </Label>
                  </View>
                </View>
                <View style={styles.chips}>
                  <Chip label={categoryLabel} fg={chip.fg} bg={chip.bg} />
                  {item.tone && item.tone !== 'neutral' ? <Chip label={t.tones[item.tone] ?? item.tone} /> : null}
                  {item.aiGenerated ? (
                    <Chip label={t.capture.aiGenerated} fg={color.ink2} bg={color.accentSoft} />
                  ) : null}
                  {item.sentiment === 'positive' ? <Chip label={t.capture.signal.positive} fg={color.ink2} bg={color.primarySoft} /> : null}
                  {item.sentiment === 'negative' ? <Chip label={t.capture.signal.negative} fg={color.ink2} bg={color.accentSoft} /> : null}
                  {item.informational ? <Chip label={t.capture.signal.informational} /> : null}
                  {item.isAd ? <Chip label={t.capture.signal.ad} fg={color.ink2} bg={color.accentSoft} /> : null}
                  {item.clickbait ? <Chip label={t.capture.signal.clickbait} fg={color.ink2} bg={color.accentSoft} /> : null}
                  {item.shopping ? <Chip label={t.capture.signal.shopping} fg={color.ink2} bg={color.accentSoft} /> : null}
                  {item.triage === 'glance' ? <Chip label={t.capture.skimmed} /> : null}
                  {notVideo ? null : <Chip label={t.capture.classifiedValue(item.model, item.confidence.toFixed(2))} />}
                </View>
                {!open ? (
                  <View style={styles.fields}>
                    {p.titleOrCaption ? (
                      <Body tone="ink2" numberOfLines={2} style={styles.preview}>
                        {p.titleOrCaption}
                      </Body>
                    ) : null}
                    <Label style={styles.raw}>{t.capture.tapRaw}</Label>
                  </View>
                ) : (
                  <View style={styles.fields}>
                    <Field label={t.capture.fieldLabels.caption} value={p.titleOrCaption} />
                    <Field label={t.capture.fieldLabels.hashtags} value={p.hashtags.join(' ')} />
                    <Field label={t.capture.fieldLabels.creator} value={p.creator} />
                    <Field label={t.capture.fieldLabels.onScreen} value={p.ocrOverlayText.join('\n')} />
                    <Field
                      label={t.capture.fieldLabels.frames}
                      value={t.capture.framesValue(item.frameCount, item.ocrTexts.length)}
                    />
                    <Field
                      label={t.capture.decidedBy}
                      value={t.capture.gates[item.triage ?? 'rules'] ?? item.triage ?? ''}
                    />
                    {item.signals ? <Field label={t.capture.signalsFound} value={item.signals} /> : null}
                    {item.modelRaw ? (
                      <Field
                        label={t.capture.modelAnswer}
                        value={`${item.modelRaw.replace(/```(json)?/g, '').trim()}${
                          item.modelMs != null
                            ? `
${t.capture.modelTime(Math.round(item.modelMs / 100) / 10)}`
                            : ''
                        }`}
                      />
                    ) : null}
                    <Label tone="ink2" style={styles.raw}>
                      {`${p.script}: ${item.texts.join('\n') || t.capture.noRaw}`}
                    </Label>
                  </View>
                )}
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: space.lg },
  gap: { gap: space.sm },
  stack: { gap: space.xs },

  statusTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  statusText: { flex: 1, gap: space['3xs'] },
  statusLabel: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.onNightMuted },
  statusLine: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  statusDot: { width: 12, height: 12, borderRadius: 6 },
  dotOn: { backgroundColor: color.primaryGlow },
  dotOff: { backgroundColor: color.accent },
  statusValue: {
    fontFamily: font.hero,
    fontSize: text.hero,
    lineHeight: leading.hero,
    letterSpacing: tracking.hero,
    color: color.onNight,
  },
  statusHint: { fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.onNightMuted },

  pausedGroup: { backgroundColor: color.accentSoft },
  pauseRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: hitTarget },
  cardButton: { marginTop: space.sm },

  diagHeader: {
    minHeight: hitTarget + space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  diagTitle: { flex: 1 },
  diagBody: {
    paddingHorizontal: space.md,
    paddingBottom: space.md,
    paddingTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.hairline,
  },

  list: { gap: space.sm },
  reelHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  rowApp: { fontFamily: font.bodyMedium },
  figures: { fontVariant: ['tabular-nums'] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space['2xs'], marginTop: space.sm },
  fields: {
    marginTop: space.sm,
    paddingTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.hairline,
  },
  fieldRow: { flexDirection: 'row', marginTop: space['3xs'], gap: space.xs, minHeight: hitTarget / 3 },
  fieldLabel: { width: 112 },
  fieldValue: { flex: 1, fontSize: text.sm, lineHeight: leading.sm },
  preview: { fontSize: text.sm, lineHeight: leading.sm },
  raw: { marginTop: space['2xs'] },
});
