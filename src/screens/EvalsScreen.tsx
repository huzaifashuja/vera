import { useNavigation } from '@react-navigation/native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AccessibilityReader, { type ClassifierId, type EvalRow } from '../../modules/accessibility-reader';
import { t } from '../i18n';
import { color, font, space } from '../theme';
import { Body, Button, Card, ConfirmPanel, EmptyState, Heading, Label, PageHeader, Screen } from '../ui';
import { SegmentedPicker } from '../ui/SegmentedPicker';
import { formatMs, summarize, type Spread } from '../utils/evalStats';

/** Developer screen: SmolVLM2's labels and timings, next to the videos sorted with Rules. Remove with EvalLog.kt and evalStats.ts. */

type Filter = ClassifierId | 'all';

const MODES: ClassifierId[] = ['smolvlm', 'rules'];

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metric}>
      <Label style={styles.metricLabel}>{label}</Label>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  );
}

function spreadText(s: Spread): string {
  const e = t.evals;
  return s ? `${formatMs(s.typical)} ${e.typical}, ${formatMs(s.slowest)} ${e.slowest}` : t.common.none;
}

function Summary({ rows, classifier }: { rows: EvalRow[]; classifier: ClassifierId }) {
  const s = summarize(rows, classifier);
  const e = t.evals;
  return (
    <Card>
      <View style={styles.stack}>
        <Heading level={3}>{t.capture.classifier.names[classifier]}</Heading>
        <Metric label={e.reels} value={String(s.reels)} />
        <Metric label={e.byModel} value={String(s.decided)} />
        {s.other > 0 ? <Metric label={e.other} value={String(s.other)} /> : null}
        {s.failed > 0 ? <Metric label={e.failed} value={String(s.failed)} /> : null}
        {s.dropped > 0 ? <Metric label={e.dropped} value={String(s.dropped)} /> : null}
        {s.notReady > 0 ? <Metric label={e.notReady} value={String(s.notReady)} /> : null}
        {classifier !== 'rules' ? <Metric label={e.load(s.loads)} value={spreadText(s.load)} /> : null}
        {classifier === 'smolvlm' ? <Metric label={e.encode} value={spreadText(s.encode)} /> : null}
        <Metric label={e.inference} value={spreadText(s.inference)} />
        <Metric label={e.total} value={spreadText(s.total)} />
      </View>
    </Card>
  );
}

function flagText(value: boolean | null, p: number | null): string {
  const e = t.evals;
  const word = value == null ? e.unknown : value ? e.yes : e.no;
  return p == null ? word : `${word} (${p.toFixed(2)})`;
}

function Row({ row }: { row: EvalRow }) {
  const e = t.evals;
  const gate = t.capture.gates[row.gate] ?? row.gate;
  return (
    <Card>
      <View style={styles.stack}>
        <Body numberOfLines={2}>{row.caption || t.common.none}</Body>
        <Label>{`${t.capture.classifier.names[row.classifier] ?? row.classifier}, ${t.apps[row.app]}, ${new Date(row.startTs).toLocaleTimeString()}`}</Label>
        <Metric label={e.decided} value={gate} />
        <Metric label={e.brainrot} value={flagText(row.brainrot, row.pBrainrot)} />
        <Metric label={e.aiMade} value={flagText(row.ai, row.pAi)} />
        {row.queuedMs != null ? <Metric label={e.queued} value={formatMs(row.queuedMs)} /> : null}
        {(row.loadMs ?? 0) > 0 ? <Metric label={e.load(1)} value={formatMs(row.loadMs)} /> : null}
        {row.encodeMs != null ? <Metric label={e.encode} value={formatMs(row.encodeMs)} /> : null}
        {row.inferenceMs != null ? <Metric label={e.inference} value={formatMs(row.inferenceMs)} /> : null}
        {row.totalMs != null ? <Metric label={e.total} value={formatMs(row.totalMs)} /> : null}
        {row.raw ? <Label tone="ink2">{row.raw}</Label> : null}
      </View>
    </Card>
  );
}

export default function EvalsScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState<EvalRow[]>([]);
  const [pending, setPending] = useState(0);
  const [filter, setFilter] = useState<Filter>('all');
  const [message, setMessage] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const e = t.evals;

  const refresh = useCallback(async () => {
    try {
      const [latest, waiting] = await Promise.all([
        AccessibilityReader.getEvalRows(2000),
        AccessibilityReader.getEvalPending(),
      ]);
      setRows(latest);
      setPending(waiting);
    } catch {
      // Keep what is on screen.
    }
  }, []);

  useEffect(() => {
    void refresh();
    const sub = AccessibilityReader.addListener('onEvalUpdate', () => void refresh());
    const interval = setInterval(() => void refresh(), 2000);
    return () => {
      sub.remove();
      clearInterval(interval);
    };
  }, [refresh]);

  const filterOptions = useMemo(
    () => [
      { value: 'all' as Filter, label: e.all },
      ...MODES.map((id) => ({ value: id as Filter, label: t.capture.classifier.names[id] })),
    ],
    [e.all],
  );
  const shown = filter === 'all' ? rows : rows.filter((r) => r.classifier === filter);
  const summaries = filter === 'all' ? MODES.filter((id) => rows.some((r) => r.classifier === id)) : [filter];

  const share = async () => {
    setMessage(null);
    try {
      if (!(await Sharing.isAvailableAsync())) {
        setMessage(e.sharingOff);
        return;
      }
      const out = new File(Paths.cache, 'sukoon-evals.jsonl');
      if (out.exists) out.delete();
      out.create();
      await out.write(rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
      await Sharing.shareAsync(out.uri, { mimeType: 'application/x-ndjson', dialogTitle: e.share });
    } catch (error) {
      setMessage(t.capture.failed(String(error)));
    }
  };

  const clear = async () => {
    await AccessibilityReader.clearEvals().catch(() => {});
    setConfirmClear(false);
    await refresh();
  };

  return (
    <View style={styles.root}>
      {/* The footer below handles the bottom inset. */}
      <Screen contentStyle={styles.content} padBottom={false}>
        <View style={styles.header}>
          <PageHeader title={e.title} subtitle={e.body} />
          <Label tone="brass" accessibilityLiveRegion="polite">
            {e.pending(pending)}
          </Label>
        </View>

        <SegmentedPicker label={e.filterLabel} options={filterOptions} value={filter} onChange={setFilter} />

        {summaries.map((id) => (
          <Summary key={id} rows={rows} classifier={id} />
        ))}

        {shown.length === 0 ? (
          <Card>
            <EmptyState title={e.empty} body={e.emptyBody} />
          </Card>
        ) : (
          shown.slice(0, 100).map((row) => <Row key={row.id} row={row} />)
        )}
        {message ? <Label accessibilityLiveRegion="polite">{message}</Label> : null}
      </Screen>
      <View style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>
        {confirmClear ? (
          <ConfirmPanel
            body={e.clearConfirmBody}
            confirmLabel={e.clearConfirm}
            cancelLabel={t.common.cancel}
            onConfirm={() => void clear()}
            onCancel={() => setConfirmClear(false)}
          />
        ) : (
          <>
            <View style={styles.buttons}>
              <Button
                variant="secondary"
                label={e.share}
                onPress={() => void share()}
                disabled={rows.length === 0}
                style={styles.button}
              />
              <Button
                variant="secondary"
                label={e.clear}
                onPress={() => setConfirmClear(true)}
                disabled={rows.length === 0}
                style={styles.button}
              />
            </View>
            <Button label={e.close} onPress={() => navigation.goBack()} />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.paper },
  content: { gap: space.md },
  header: { gap: space.xs },
  stack: { gap: space.xs },
  metric: { flexDirection: 'row', justifyContent: 'space-between', gap: space.sm },
  metricLabel: { flex: 1 },
  metricValue: { fontFamily: font.bodyMedium, color: color.ink, fontVariant: ['tabular-nums'], flexShrink: 1, textAlign: 'right' },
  footer: { paddingHorizontal: space.md, paddingTop: space.sm, gap: space.xs, backgroundColor: color.paper },
  buttons: { flexDirection: 'row', gap: space.xs },
  button: { flex: 1 },
});
