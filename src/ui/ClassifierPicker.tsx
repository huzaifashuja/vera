import { Fragment, useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import AccessibilityReader, { type ClassifierId } from '../../modules/accessibility-reader';
import { t } from '../i18n';
import { formatGb, useModel } from '../native/useModel';
import { useApp } from '../state/AppState';
import { color, hitTarget, radius, space } from '../theme';
import { Button } from './Button';
import { Card } from './Card';
import { ProgressBar } from './ProgressBar';
import { Body, Label } from './Text';

const ORDER: ClassifierId[] = ['smolvlm', 'rules'];

/**
 * Chooses how videos are labelled: SmolVLM2 on this phone, or Rules on phones that cannot run it.
 * Choosing SmolVLM2 when it is not on the phone starts its download.
 */
export function ClassifierPicker() {
  const { settings } = useApp();
  const [selected, setSelected] = useState<ClassifierId | null>(null);
  const smolvlm = useModel('smolvlm');
  const packs = { smolvlm };
  const c = t.capture.classifier;

  const refreshSelected = useCallback(async () => {
    try {
      setSelected(await AccessibilityReader.getClassifier());
    } catch {
      // Keep what is on screen.
    }
  }, []);

  useEffect(() => {
    void refreshSelected();
  }, [refreshSelected]);

  const choose = async (id: ClassifierId) => {
    setSelected(id);
    try {
      await AccessibilityReader.setClassifier(id);
    } catch {
      await refreshSelected();
      return;
    }
    if (id === 'rules') return;
    const state = packs[id].status?.state;
    if (state === 'absent' || state === 'paused' || state === 'error') void packs[id].download(settings.modelWifiOnly);
  };

  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={c.title}>
      <Card pad={0} style={styles.card}>
        {ORDER.map((id, i) => {
          const on = id === selected;
          const pack = id === 'rules' ? null : packs[id];
          const status = pack?.status ?? null;
          const unsupported = status?.state === 'unsupported';
          const stateText = status ? t.capture.modelRow[status.state] : null;
          const progress = status && status.total > 0 ? status.bytes / status.total : 0;
          const active = status?.state === 'downloading' || status?.state === 'waiting';
          const showProgress = active || status?.state === 'paused';
          const problem = status?.state === 'error' ? (status.error ?? pack?.error) : pack?.error;
          const sizeHint = id === 'rules' ? null : c.sizes[id];
          const details = [c.hints[id], sizeHint].filter(Boolean).join(' ');
          return (
            <Fragment key={id}>
              {i > 0 ? <View style={styles.divider} /> : null}
              <View style={on ? styles.rowOn : undefined}>
                <Pressable
                  accessibilityRole="radio"
                  accessibilityLabel={`${c.names[id]}. ${details}${stateText ? ` ${stateText}` : ''}`}
                  accessibilityState={{ checked: on, disabled: unsupported }}
                  disabled={unsupported}
                  onPress={() => void choose(id)}
                  android_ripple={{ color: color.hairline }}
                  style={styles.row}
                >
                  <View style={styles.radio}>{on ? <View style={styles.radioFill} /> : null}</View>
                  <View style={styles.text}>
                    <Body>{c.names[id]}</Body>
                    <Label>{details}</Label>
                    {stateText ? <Label tone="ink2">{stateText}</Label> : null}
                  </View>
                </Pressable>

                {pack && status ? (
                  <View style={styles.extras}>
                    {showProgress ? (
                      <>
                        <ProgressBar
                          progress={progress}
                          accessibilityLabel={c.names[id]}
                          valueText={t.setup.model.a11yProgress(Math.round(progress * 100))}
                        />
                        <Label>
                          {status.total > 0
                            ? t.setup.model.progress(formatGb(status.bytes), formatGb(status.total))
                            : t.setup.model.progressUnknown}
                        </Label>
                      </>
                    ) : null}
                    {on && status.state !== 'ready' && !unsupported ? <Label>{c.usingRules}</Label> : null}
                    {problem ? (
                      <View style={styles.alert}>
                        <Body>{t.setup.model.failedBody(problem)}</Body>
                      </View>
                    ) : null}
                    <View style={styles.buttons}>
                      {status.state === 'paused' || status.state === 'error' ? (
                        <Button
                          label={status.state === 'paused' ? t.capture.resume : t.setup.model.retry}
                          onPress={() => void pack.download(settings.modelWifiOnly)}
                        />
                      ) : null}
                      {active ? <Button variant="secondary" label={t.capture.pause} onPress={() => void pack.pause()} /> : null}
                      {status.state === 'ready' || status.state === 'paused' ? (
                        <Button
                          variant="secondary"
                          label={t.capture.deleteModel}
                          onPress={() => void pack.remove().then(refreshSelected)}
                        />
                      ) : null}
                    </View>
                  </View>
                ) : null}
              </View>
            </Fragment>
          );
        })}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden' },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: color.rule, marginStart: space.md },
  rowOn: { backgroundColor: color.brassSoft },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: hitTarget + space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  text: { flex: 1, gap: space['3xs'] },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: color.brass,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioFill: { width: 12, height: 12, borderRadius: 6, backgroundColor: color.brass },
  extras: { gap: space.xs, paddingHorizontal: space.md, paddingBottom: space.sm },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  alert: { backgroundColor: color.roseSoft, borderRadius: radius.chip, padding: space.sm },
});
