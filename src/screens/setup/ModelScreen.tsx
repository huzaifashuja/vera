import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { StyleSheet, Text, View } from 'react-native';
import { CheckCircle2, ShieldCheck, TriangleAlert } from 'lucide-react-native';

import AccessibilityReader from '../../../modules/accessibility-reader';
import { usePhoneSetup } from '../../auth/phoneSteps';
import { t } from '../../i18n';
import { formatGb, useModel } from '../../native/useModel';
import type { SetupParamList } from '../../navigation/types';
import { useApp } from '../../state/AppState';
import { color, font, leading, space, text, tracking } from '../../theme';
import { Body, Heading, Label, MascotImage, Skeleton, SwitchRow } from '../../ui';
import { Card } from '../../ui/Card';
import { IconBadge } from '../../ui/IconBadge';
import { ProgressRing } from '../../ui/ProgressRing';
import { SetupFrame } from './SetupFrame';

export default function ModelScreen({ navigation }: NativeStackScreenProps<SetupParamList, 'Model'>) {
  const { settings, update } = useApp();
  const { status, error, download, pause, refresh } = useModel('smolvlm');
  const phone = usePhoneSetup();
  const next = () => void phone.next('Model');
  const skip = () => {
    void AccessibilityReader.setClassifier('rules').catch(() => {});
    next();
  };

  const state = status?.state ?? null;
  const progress = status && status.total > 0 ? status.bytes / status.total : 0;
  const downloading = state === 'downloading' || state === 'waiting';
  const finished = state === 'ready' || state === 'unsupported';

  let primaryLabel: string = t.setup.model.start;
  let onPrimary: () => void = () => {
    void AccessibilityReader.setClassifier('smolvlm').catch(() => {});
    void download(settings.modelWifiOnly);
  };
  if (finished) {
    primaryLabel = t.common.continue;
    onPrimary = () => {
      if (state === 'ready') void AccessibilityReader.setClassifier('smolvlm').catch(() => {});
      next();
    };
  } else if (downloading) {
    primaryLabel = t.setup.model.pause;
    onPrimary = () => void pause();
  } else if (state === 'paused') {
    primaryLabel = t.setup.model.resume;
  } else if (state === 'error' || error) {
    primaryLabel = t.setup.model.retry;
  }

  const ringProgress = state === 'ready' ? 1 : progress;
  const showPercent = state != null && state !== 'unsupported';
  const pct = Math.round(ringProgress * 100);
  const mascotSize = showPercent ? 92 : 132;

  return (
    <SetupFrame
      step={6}
      title={t.setup.model.title}
      body={t.setup.model.body}
      primaryLabel={primaryLabel}
      onPrimary={onPrimary}
      primaryDisabled={status == null}
      secondaryLabel={finished ? undefined : t.setup.model.skip}
      onSecondary={finished ? undefined : skip}
    >
      <View style={styles.ringWrap}>
        <ProgressRing
          progress={ringProgress}
          size={220}
          stroke={12}
          accessibilityLabel={status ? t.setup.model.a11yProgress(pct) : t.setup.model.title}
        >
          <MascotImage
            size={mascotSize}
            pose={state === 'ready' ? 'celebrate' : downloading ? 'study' : finished ? 'happy' : 'idea'}
            bob={downloading}
            style={{ borderRadius: mascotSize / 2 }}
          />
          {showPercent ? (
            <Text style={styles.percent} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {pct}%
            </Text>
          ) : null}
        </ProgressRing>
      </View>

      {status == null ? (
        <Card>
          <View style={styles.block}>
            <Skeleton height={8} />
            <Skeleton width="40%" height={20} />
          </View>
        </Card>
      ) : state === 'unsupported' ? (
        <Card tone="sunk">
          <View style={styles.banner}>
            <IconBadge icon={ShieldCheck} fg={color.brassInk} bg={color.brassSoft} size={40} />
            <View style={styles.bannerText}>
              <Heading level={3}>{t.setup.model.unsupportedTitle}</Heading>
              <Body tone="ink2">{t.setup.model.unsupportedBody(status.ramGb.toFixed(1))}</Body>
            </View>
          </View>
        </Card>
      ) : state === 'ready' ? (
        <Card tone="sunk">
          <View style={styles.banner}>
            <IconBadge icon={CheckCircle2} fg={color.brassInk} bg={color.brassSoft} size={40} />
            <View style={styles.bannerText}>
              <Heading level={3}>{t.setup.model.readyTitle}</Heading>
              <Body tone="ink2">{t.setup.model.readyBody}</Body>
            </View>
          </View>
        </Card>
      ) : (
        <View style={styles.block}>
          <Card>
            <View style={styles.block}>
              <Text style={styles.gb}>
                {status.total > 0
                  ? t.setup.model.progress(formatGb(status.bytes), formatGb(status.total))
                  : t.setup.model.progressUnknown}
              </Text>
              {state === 'waiting' || state === 'downloading' || state === 'paused' ? (
                <Label tone="ink2">
                  {state === 'waiting'
                    ? t.setup.model.waiting
                    : state === 'downloading'
                      ? t.setup.model.downloading
                      : t.setup.model.paused}
                </Label>
              ) : null}
            </View>
            <View style={styles.rule} />
            <SwitchRow
              rule={false}
              label={t.setup.model.wifiOnly}
              hint={t.setup.model.wifiOnlyHint(status.total > 0 ? formatGb(status.total) : null)}
              value={settings.modelWifiOnly}
              onValueChange={(v) => {
                void update('modelWifiOnly', v);
                if (downloading) void download(v).then(refresh);
              }}
            />
          </Card>
          {state === 'error' || error ? (
            <Card tone="rose" flat>
              <View style={styles.banner}>
                <IconBadge icon={TriangleAlert} fg={color.night} bg={color.rose} size={40} />
                <View style={styles.bannerText}>
                  <Heading level={3}>{t.setup.model.failedTitle}</Heading>
                  <Body tone="ink2">
                    {t.setup.model.failedBody(status.error ?? error ?? t.setup.model.failedUnknown)}
                  </Body>
                </View>
              </View>
            </Card>
          ) : null}
          {!finished ? <Label>{t.setup.model.skipHint}</Label> : null}
        </View>
      )}
    </SetupFrame>
  );
}

const styles = StyleSheet.create({
  ringWrap: { alignItems: 'center', paddingVertical: space.xs },
  percent: {
    fontFamily: font.hero,
    fontSize: text.hero,
    lineHeight: leading.hero,
    letterSpacing: tracking.hero,
    color: color.ink,
    fontVariant: ['tabular-nums'],
  },
  block: { gap: space.sm },
  gb: { fontFamily: font.displayMedium, fontSize: text.lg, lineHeight: leading.lg, color: color.ink, fontVariant: ['tabular-nums'] },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: color.rule, marginVertical: space.xs },
  banner: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  bannerText: { flex: 1, gap: space['2xs'] },
});
