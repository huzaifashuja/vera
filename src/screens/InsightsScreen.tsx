import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Activity,
  BedDouble,
  ChevronDown,
  ChevronUp,
  Clock,
  Footprints,
  HeartPulse,
  Camera,
  Moon,
  Music2,
  PlugZap,
  Smartphone,
  Sunrise,
  CirclePlay,
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';

import AccessibilityReader, {
  FEED_LENS_FLAGS,
  type ContentApp,
  type ContentCategory,
  type ContentTone,
  type DailyAggregate,
  type FeedLensFlag,
} from '../../modules/accessibility-reader';
import { config } from '../config';
import { getDailyHealth, type DailyHealth } from '../db/health';
import { getGrantedTypes, openHealthSettings, requestTypes, stepsShared, syncHealth } from '../health';
import { t } from '../i18n';
import { addDays, dayKey, minutesOfDay } from '../streak/dayKey';
import { effectiveBrainrotLimit, rotMinutes } from '../plan/brainrot';
import { brainrotFromAggregate, type BrainrotToday } from '../plan/brainrotToday';
import { doiUrl, REFERENCES } from '../research/references';
import { limitSource } from '../plan/limits';
import { useApp } from '../state/AppState';
import { color, font, hitTarget, leading, radius, space, text } from '../theme';
import { Body, EmptyState, ErrorState, Label, ProgressBar, Screen, Skeleton } from '../ui';
import { Reveal } from '../ui/Atmosphere';
import { Card } from '../ui/Card';
import { IconBadge } from '../ui/IconBadge';
import { NightCard } from '../ui/NightCard';
import { AskLumiRow } from './lumi/AskLumiRow';
import { insightsPrompt } from './lumi/touchpoints';
import { WeekBars } from '../ui/WeekBars';
import { Chip, SectionHeader, StatTile, TileGrid } from '../ui/Widgets';

const APPS: ContentApp[] = ['instagram', 'youtube', 'tiktok'];

const APP_ICON: Record<ContentApp, LucideIcon> = { instagram: Camera, youtube: CirclePlay, tiktok: Music2 };

const CATEGORY_FILL: Record<ContentCategory, string> = {
  food_nutrition: color.nutrition,
  fitness_movement: color.movement,
  sleep_disrupting_late_night: color.sleep,
  motivational_educational: color.primary,
  passive_entertainment: color.screen,
  smoking_vaping: color.smoking,
  other: color.muted,
};

const BAR_TONES: ContentTone[] = [
  'brainrot',
  'low_mood',
  'distress',
  'rage_bait',
  'doom_news',
  'comparison',
  'uplifting',
];

const TONE_FILL: Record<ContentTone, string> = {
  brainrot: color.screen,
  low_mood: color.sleep,
  distress: color.accent,
  rage_bait: color.warnInk,
  doom_news: color.ink2,
  comparison: color.smoking,
  uplifting: color.nutrition,
  neutral: color.muted,
};

type AppTotals = { minutes: number; opens: number; lateNight: number };

/** Feed lens colours: one per content signal, all 4.8:1 or more on a white card. */
const LENS_FILL: Record<FeedLensFlag, string> = {
  positive: color.positive,
  negative: color.negative,
  informational: color.informational,
  ad: color.ad,
  clickbait: color.clickbait,
  shopping: color.shopping,
};

type Data = {
  days: string[];
  dailyMinutes: number[];
  hasUsage: boolean;
  appTotals: Record<ContentApp, AppTotals>;
  categories: [ContentCategory, number][];
  tones: Partial<Record<ContentTone, number>>;
  checkIns: number;
  brainrotByDay: number[];
  /** Today's brainrot videos and minutes, and the open session. */
  rotToday: BrainrotToday;
  /** Minutes watched lying down at night today (flags.in_bed), estimated from how the phone was held. */
  inBedToday: number;
  brainrotBoxes: number;
  reels: number;
  /** Videos per content signal over the 7 days (ads include the platform's own ad slots). */
  lens: Record<FeedLensFlag, number>;
  health: DailyHealth[];
  healthConnected: boolean;
  /** False when step access is given but no app has shared steps with Health Connect lately. */
  stepsShared: boolean | null;
};

type ViewState = { kind: 'loading' } | { kind: 'error' } | { kind: 'ready'; data: Data };

const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}

const clock = (min: number) =>
  `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** A day key read as a weekday name, so screen readers do not spell out "2026-11-14". */
function dayName(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long' });
}

/** One spoken sentence for a week chart: "Monday, 12 minutes. Tuesday, ..." */
const chartLabel = (title: string, days: string[], values: number[], say: (v: number) => string) =>
  `${title}: ${days.map((d, i) => `${dayName(d)}, ${say(values[i] ?? 0)}`).join('. ')}`;

async function loadData(wantUsage: boolean, wantHealth: boolean): Promise<Data> {
  const to = dayKey(new Date());
  const from = addDays(to, -6);
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));

  let hasUsage = false;
  try {
    hasUsage = wantUsage && (await AccessibilityReader.hasUsageAccess());
  } catch {
    hasUsage = false;
  }

  let aggs: DailyAggregate[] = [];
  if (wantUsage) aggs = await AccessibilityReader.getDailyAggregates(from, to);

  const appTotals = Object.fromEntries(APPS.map((a) => [a, { minutes: 0, opens: 0, lateNight: 0 }])) as Record<
    ContentApp,
    AppTotals
  >;
  const byDay = new Map<string, number>();
  const cats = new Map<ContentCategory, number>();
  let reels = 0;
  let checkIns = 0;
  const tones: Partial<Record<ContentTone, number>> = {};
  const brainrotDay = new Map<string, number>();
  let brainrotBoxes = 0;
  const lens = Object.fromEntries(FEED_LENS_FLAGS.map((f) => [f, 0])) as Record<FeedLensFlag, number>;
  for (const agg of aggs) {
    reels += agg.reels ?? 0;
    for (const f of FEED_LENS_FLAGS) lens[f] += agg.flags?.[f]?.reels ?? 0;
    brainrotDay.set(agg.day, (brainrotDay.get(agg.day) ?? 0) + rotMinutes(agg));
    brainrotBoxes += agg.nudges?.brainrot ?? 0;
    for (const [tone, m] of Object.entries(agg.toneMinutes ?? {}) as [ContentTone, number][]) {
      if (m > 0) tones[tone] = (tones[tone] ?? 0) + m;
    }
    for (const n of Object.values(agg.nudges ?? {})) checkIns += n ?? 0;
    let dayMin = 0;
    for (const a of APPS) {
      const s = agg.screenTime?.[a];
      if (!s) continue;
      appTotals[a].minutes += Math.round(s.minutes);
      appTotals[a].opens += s.opens;
      appTotals[a].lateNight += Math.round(s.lateNightMinutes);
      dayMin += Math.round(s.minutes);
    }
    byDay.set(agg.day, dayMin);
    for (const [c, m] of Object.entries(agg.categoryMinutes ?? {}) as [ContentCategory, number][]) {
      if (m > 0) cats.set(c, (cats.get(c) ?? 0) + m);
    }
  }
  const categories = [...cats.entries()]
    .map(([c, m]) => [c, Math.round(m)] as [ContentCategory, number])
    .sort((a, b) => b[1] - a[1]);
  const dailyMinutes = days.map((d) => byDay.get(d) ?? 0);
  const brainrotByDay = days.map((d) => Math.round(brainrotDay.get(d) ?? 0));
  const todayAgg = aggs.find((a) => a.day === to);
  const rotToday = brainrotFromAggregate(
    todayAgg,
    await AccessibilityReader.getSessionStatus().catch(() => null),
  );
  const inBedToday = todayAgg?.flags?.in_bed?.minutes ?? 0;

  let health: DailyHealth[] = [];
  let healthConnected = false;
  let shared: boolean | null = null;
  if (wantHealth) {
    health = await getDailyHealth(from, to);
    const granted = await getGrantedTypes();
    healthConnected = Object.values(granted).some(Boolean);
    shared = await stepsShared();
  }
  return {
    days,
    dailyMinutes,
    hasUsage,
    appTotals,
    categories,
    tones,
    checkIns,
    brainrotByDay,
    rotToday,
    inBedToday,
    brainrotBoxes,
    reels,
    lens,
    health,
    healthConnected,
    stepsShared: shared,
  };
}

export default function InsightsScreen() {
  const { settings, update, dataVersion, bumpData } = useApp();
  const navigation = useNavigation();
  const [view, setView] = useState<ViewState>({ kind: 'loading' });

  const load = useCallback(async () => {
    try {
      const data = await loadData(settings.sources.usage || settings.sources.capture, settings.sources.health);
      setView({ kind: 'ready', data });
    } catch {
      setView({ kind: 'error' });
    }
  }, [settings.sources.usage, settings.sources.capture, settings.sources.health]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load, dataVersion]),
  );

  const connectHealth = async () => {
    const res = await requestTypes(['steps', 'sleep']);
    if (res.outcome === 'granted') {
      await update('health', { ...settings.health, steps: res.granted.steps, sleep: res.granted.sleep });
      await syncHealth({ ...settings.health, steps: res.granted.steps, sleep: res.granted.sleep }).catch(() => []);
      bumpData();
    }
  };

  const { sources } = settings;
  const nothingOn = !sources.usage && !sources.capture && !sources.health;

  return (
    <Screen contentStyle={styles.content} fab>
      <View style={styles.headerText}>
        <Label>{t.insights.week}</Label>
        <Text accessibilityRole="header" style={styles.title}>
          {t.insights.title}
        </Text>
      </View>
      {nothingOn ? (
        <Reveal index={0}>
          <NoticeCard
            mascot
            icon={Smartphone}
            title={t.insights.noDataTitle}
            body={t.insights.noSourcesBody}
            actionLabel={t.insights.noSourcesAction}
            onAction={() => navigation.navigate('Settings' as never)}
          />
        </Reveal>
      ) : view.kind === 'loading' ? (
        <View style={styles.gap} accessibilityLabel={t.common.loading} accessibilityRole="progressbar">
          <Skeleton height={250} />
          <Skeleton height={140} />
          <Skeleton height={140} />
        </View>
      ) : view.kind === 'error' ? (
        <Card>
          <ErrorState
            title={t.insights.errorTitle}
            body={t.insights.errorBody}
            retryLabel={t.common.tryAgain}
            onRetry={() => {
              setView({ kind: 'loading' });
              void load();
            }}
          />
        </Card>
      ) : (
        <>
          <ScreenTimeSection
            data={view.data}
            enabled={settings.sources.usage}
            onOpenUsage={() => AccessibilityReader.openUsageAccessSettings()}
            onOpenCapture={() => navigation.navigate('Capture' as never)}
          />
          {/* Single focus for now: brainrot. The topic and mood sections come back with the other labels. */}
          {!config.focusTwoLabels && view.data.categories.length > 0 ? (
            <CategorySection categories={view.data.categories} />
          ) : null}
          {settings.sources.capture && !config.focusTwoLabels ? (
            <ToneSection tones={view.data.tones} checkIns={view.data.checkIns} />
          ) : null}
          {settings.sources.capture && config.focusTwoLabels ? (
            <BrainrotSection data={view.data} quietEmpty={screenTimeEmpty(view.data, settings.sources.usage)} />
          ) : null}
          {settings.sources.capture ? <FeedLensSection lens={view.data.lens} reels={view.data.reels} /> : null}
          {settings.sources.health ? <HealthSection data={view.data} onConnect={connectHealth} /> : null}
        </>
      )}
    </Screen>
  );
}

function NoticeCard({
  icon,
  title,
  body,
  actionLabel,
  onAction,
  mascot,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  actionLabel: string;
  onAction: () => void;
  mascot?: boolean;
}) {
  return (
    <Card>
      <View style={styles.notice}>
        {mascot ? null : <IconBadge icon={icon} fg={color.primaryInk} bg={color.primarySoft} size={56} shape="circle" />}
        <EmptyState mascot={mascot} pose="study" title={title} body={body} actionLabel={actionLabel} onAction={onAction} />
      </View>
    </Card>
  );
}

/** True when the screen time section already shows the "nothing to show yet" notice. */
function screenTimeEmpty(data: Data, usageOn: boolean): boolean {
  const total = APPS.reduce((s, a) => s + data.appTotals[a].minutes, 0);
  return usageOn && data.hasUsage && total === 0 && data.reels === 0;
}

function ScreenTimeSection({
  data,
  enabled,
  onOpenUsage,
  onOpenCapture,
}: {
  data: Data;
  enabled: boolean;
  onOpenUsage: () => void;
  onOpenCapture: () => void;
}) {
  if (!enabled) return null;
  const total = APPS.reduce((s, a) => s + data.appTotals[a].minutes, 0);
  if (!data.hasUsage) {
    return (
      <Reveal index={0}>
        <NoticeCard
          icon={PlugZap}
          title={t.insights.noAccessTitle}
          body={t.insights.noAccessBody}
          actionLabel={t.insights.noAccessAction}
          onAction={onOpenUsage}
        />
      </Reveal>
    );
  }
  if (total === 0 && data.reels === 0) {
    return (
      <Reveal index={0}>
        <NoticeCard
          mascot
          icon={Smartphone}
          title={t.insights.noDataTitle}
          body={t.insights.noDataBody}
          actionLabel={t.insights.noDataAction}
          onAction={onOpenCapture}
        />
      </Reveal>
    );
  }
  const maxApp = Math.max(...APPS.map((a) => data.appTotals[a].minutes), 1);
  const todayMin = data.dailyMinutes[data.dailyMinutes.length - 1] ?? 0;
  return (
    <>
      <Reveal index={0}>
        <NightCard>
          <View
            accessible
            accessibilityLabel={`${t.insights.screenTime}, ${t.insights.totalWeek(total)}. ${t.insights.todayMinutes(todayMin)}`}
          >
            <Text style={styles.heroLabel}>{t.insights.weekLabel}</Text>
            <View style={styles.heroFigure}>
              <Text style={styles.heroNumber} numberOfLines={1} adjustsFontSizeToFit>
                {total}
              </Text>
              <Text style={styles.heroUnit}>{t.common.min}</Text>
            </View>
            <Text style={styles.heroCaption}>{t.insights.todayMinutes(todayMin)}</Text>
          </View>
          <View style={styles.heroChart}>
            <WeekBars
              days={data.days}
              values={data.dailyMinutes}
              format={(v) => t.common.minShort(v)}
              surface="night"
              accessibilityLabel={chartLabel(t.insights.screenTime, data.days, data.dailyMinutes, t.common.minutes)}
            />
          </View>
        </NightCard>
      </Reveal>

      {/* Lumi reads the same week: a question about this chart, sent as the chat opens. */}
      <Reveal index={1}>
        <AskLumiRow question={insightsPrompt(data.dailyMinutes)} />
      </Reveal>

      <Reveal index={1} style={styles.gap}>
        <SectionHeader title={t.insights.byAppWeek} />
        <Card>
          {APPS.map((a, i) => {
            const v = data.appTotals[a];
            return (
              <View
                key={a}
                accessible
                accessibilityLabel={
                  v.lateNight > 0
                    ? `${t.insights.screenTimeApp(t.apps[a], v.minutes, v.opens)}, ${t.insights.lateNight(v.lateNight)}`
                    : t.insights.screenTimeApp(t.apps[a], v.minutes, v.opens)
                }
                style={[styles.appRow, i > 0 && styles.appRule]}
              >
                <View style={styles.appLine}>
                  <IconBadge icon={APP_ICON[a]} fg={color.screen} bg={color.screenSoft} size={36} />
                  <View style={styles.appText}>
                    <Body>{t.apps[a]}</Body>
                    <Label>{t.insights.opens(v.opens)}</Label>
                  </View>
                  <View style={styles.figureEnd}>
                    <Text style={styles.appMinutes}>{v.minutes}</Text>
                    <Label>{t.common.min}</Label>
                  </View>
                </View>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: `${Math.max(2, (v.minutes / maxApp) * 100)}%` }]} />
                </View>
                {v.lateNight > 0 ? (
                  <Chip icon={Clock} label={t.insights.lateNight(v.lateNight)} fg={color.sleep} bg={color.sleepSoft} />
                ) : null}
              </View>
            );
          })}
        </Card>
      </Reveal>
    </>
  );
}

function CategorySection({ categories }: { categories: [ContentCategory, number][] }) {
  const max = Math.max(...categories.map(([, m]) => m), 1);
  return (
    <Reveal index={2} style={styles.gap}>
      <View style={styles.sectionHead}>
        <SectionHeader title={t.insights.categories} />
        <Label>{t.insights.categoriesHint}</Label>
      </View>
      <Card>
        <View style={styles.catList}>
          {categories.map(([cat, minutes]) => (
            <View
              key={cat}
              accessible
              accessibilityLabel={`${t.categories[cat]}, ${t.common.minutes(minutes)}`}
              style={styles.barBlock}
            >
              <View style={styles.barHead}>
                <View style={styles.catName}>
                  <View style={[styles.dot, { backgroundColor: CATEGORY_FILL[cat] }]} />
                  <Body>{t.categories[cat]}</Body>
                </View>
                <Text style={styles.catMinutes}>{t.common.minShort(minutes)}</Text>
              </View>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    { width: `${Math.max(2, (minutes / max) * 100)}%`, backgroundColor: CATEGORY_FILL[cat] },
                  ]}
                />
              </View>
            </View>
          ))}
        </View>
      </Card>
    </Reveal>
  );
}

/**
 * The app's one category for now. Today leads (largest figures), the last 7 days follow at a
 * smaller size, and the session limit sits in a one-line footnote with the research behind it
 * one tap away.
 */
function BrainrotSection({ data, quietEmpty }: { data: Data; quietEmpty: boolean }) {
  const b = t.insights.brainrot;
  const { settings } = useApp();
  const [whyOpen, setWhyOpen] = useState(false);
  const week = data.brainrotByDay.reduce((s, m) => s + m, 0);
  const watched = Math.round(Object.values(data.tones).reduce((s, m) => s + (m ?? 0), 0));
  const pct = watched > 0 ? Math.round((week / watched) * 100) : null;
  const limit = effectiveBrainrotLimit(settings);
  const source = limitSource(settings, 'brainrot_minutes');
  const from = source === 'user' ? t.limits.fromYou : source === 'plan' ? t.limits.fromPlan : t.limits.fromDefault;
  // The screen time notice above already says there is nothing yet; do not say it twice.
  const showEmpty = watched === 0 && !quietEmpty;
  const hasBody = watched > 0 || showEmpty;
  return (
    <Reveal index={2} style={styles.gap}>
      <View style={styles.sectionHead}>
        <SectionHeader title={b.title} />
        <Label>{b.hint}</Label>
      </View>
      <Card>
        {watched > 0 ? (
          <View style={styles.catList}>
            <TodayRot rot={data.rotToday} limit={limit} inBedMinutes={data.inBedToday} />
            <View style={[styles.sectionHead, styles.weekBlock]}>
              <View accessible accessibilityLabel={b.weekA11y(week, pct)} style={styles.sectionHead}>
                <Label tone="ink2">{b.week}</Label>
                <View style={styles.brainrotFigure}>
                  <Text style={styles.weekNumber}>{week}</Text>
                  <Text style={styles.catMinutes}>{t.common.minUnit}</Text>
                </View>
                {pct != null ? <Label>{b.share(pct)}</Label> : null}
              </View>
              <View style={styles.weekChart}>
                <WeekBars
                  days={data.days}
                  values={data.brainrotByDay}
                  format={(v) => t.common.minShort(v)}
                  accessibilityLabel={chartLabel(b.chart, data.days, data.brainrotByDay, t.common.minutes)}
                />
              </View>
              {data.brainrotBoxes > 0 ? <Label tone="ink2">{b.boxes(data.brainrotBoxes)}</Label> : null}
            </View>
          </View>
        ) : showEmpty ? (
          <Body tone="ink2">{b.empty}</Body>
        ) : null}
        <View style={[styles.sectionHead, hasBody && styles.footnote]}>
          {limit > 0 ? <Label tone="ink2">{`${b.limit(limit)} ${from}`}</Label> : null}
          <Pressable
            onPress={() => setWhyOpen((o) => !o)}
            accessibilityRole="button"
            accessibilityState={{ expanded: whyOpen }}
            accessibilityLabel={b.whyToggle}
            style={styles.whyToggle}
          >
            <Text style={styles.whyText}>{b.whyToggle}</Text>
            {whyOpen ? (
              <ChevronUp size={18} color={color.primaryInk} />
            ) : (
              <ChevronDown size={18} color={color.primaryInk} />
            )}
          </Pressable>
          {whyOpen ? (
            <View style={styles.sectionHead}>
              <Label tone="ink2">{b.why}</Label>
              {/* The two studies behind the limit, verified on doi.org (src/research/references.ts). */}
              {[REFERENCES.chiossi2023, REFERENCES.nguyen2025].map((ref) => (
                <Pressable
                  key={ref.id}
                  onPress={() => void Linking.openURL(doiUrl(ref))}
                  accessibilityRole="link"
                  accessibilityLabel={b.readStudy(ref.cite)}
                  style={styles.studyLink}
                >
                  <Text style={styles.studyText}>{b.readStudy(ref.cite)}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>
      </Card>
    </Reveal>
  );
}

/** Today in plain counts, then the open session against the box limit. */
function TodayRot({ rot, limit, inBedMinutes }: { rot: BrainrotToday; limit: number; inBedMinutes: number }) {
  const b = t.insights.brainrot;
  const s = rot.session;
  const sessionMin = Math.round(s.brainrotMinutes);
  // Lying down at night is our estimate from the phone's sensors; the 5 to 4 ratio is the study's.
  const inBed = Math.round(inBedMinutes);
  const inBedStudy = REFERENCES.kheirinejad2022;
  return (
    <View style={styles.todayBlock}>
      <Label tone="ink2">{b.today}</Label>
      <View accessible accessibilityLabel={b.todayA11y(rot.videos, rot.allVideos, rot.minutes)} style={styles.rotRow}>
        <View style={styles.rotFigure}>
          <Text style={styles.brainrotNumber} numberOfLines={1} adjustsFontSizeToFit>
            {rot.videos}
          </Text>
          <Label tone="ink2">{b.videosUnit(rot.videos)}</Label>
          <Label>{b.ofVideos(rot.allVideos)}</Label>
        </View>
        <View style={styles.rotFigure}>
          <View style={styles.brainrotFigure}>
            <Text style={styles.brainrotNumber} numberOfLines={1} adjustsFontSizeToFit>
              {rot.minutes}
            </Text>
            <Text style={styles.catMinutes}>{t.common.minUnit}</Text>
          </View>
          <Label tone="ink2">{b.minutesToday}</Label>
        </View>
      </View>
      {s.active && limit > 0 ? (
        <View style={styles.sectionHead}>
          <ProgressBar progress={Math.min(1, sessionMin / limit)} accessibilityLabel={b.sessionA11y(sessionMin, limit)} />
          <Label tone="ink2">{sessionMin >= limit ? b.sessionOver(sessionMin, limit) : b.session(sessionMin, limit)}</Label>
        </View>
      ) : null}
      {inBed > 0 ? (
        <View style={styles.sectionHead}>
          <Label tone="ink2">{b.inBed(inBed, Math.round((inBedMinutes * 4) / 5))}</Label>
          <Pressable
            onPress={() => void Linking.openURL(doiUrl(inBedStudy))}
            accessibilityRole="link"
            accessibilityLabel={b.readStudy(inBedStudy.cite)}
            style={styles.studyLink}
          >
            <Text style={styles.studyText}>{b.readStudy(inBedStudy.cite)}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/**
 * What the week's videos were: how they left you feeling, whether they informed, and how many were
 * ads, clickbait or pushing you to buy. Counts come straight from the phone's daily flags.
 */
function FeedLensSection({ lens, reels }: { lens: Record<FeedLensFlag, number>; reels: number }) {
  const s = t.insights.lens;
  const any = FEED_LENS_FLAGS.some((f) => lens[f] > 0);
  const max = Math.max(reels, ...FEED_LENS_FLAGS.map((f) => lens[f]), 1);
  // Ads and shop pushes can overlap; the larger of the two is a floor for "selling something".
  const selling = Math.max(lens.ad, lens.shopping);
  const sellingPct = reels > 0 && selling <= reels ? Math.round((selling / reels) * 100) : null;
  return (
    <Reveal index={3} style={styles.gap}>
      <View style={styles.sectionHead}>
        <SectionHeader title={s.title} />
        <Label>{s.hint}</Label>
      </View>
      <Card>
        {!any ? (
          <Body tone="ink2">{s.empty}</Body>
        ) : (
          <View style={styles.catList}>
            {FEED_LENS_FLAGS.map((f) => (
              <View key={f} accessible accessibilityLabel={s.a11y(s.names[f], lens[f], reels)} style={styles.barBlock}>
                <View style={styles.barHead}>
                  <View style={styles.catName}>
                    <View style={[styles.dot, { backgroundColor: LENS_FILL[f] }]} />
                    <Body>{s.names[f]}</Body>
                  </View>
                  <Text style={styles.catMinutes}>{s.count(lens[f])}</Text>
                </View>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      { width: `${lens[f] > 0 ? Math.max(2, (lens[f] / max) * 100) : 0}%`, backgroundColor: LENS_FILL[f] },
                    ]}
                  />
                </View>
              </View>
            ))}
            {sellingPct != null && sellingPct > 0 ? <Body tone="ink2">{s.share(sellingPct)}</Body> : null}
            <Label>{s.how}</Label>
          </View>
        )}
      </Card>
    </Reveal>
  );
}

function ToneSection({ tones, checkIns }: { tones: Partial<Record<ContentTone, number>>; checkIns: number }) {
  const rows = BAR_TONES.map((tone) => [tone, Math.round(tones[tone] ?? 0)] as [ContentTone, number])
    .filter(([, m]) => m > 0)
    .sort((a, b) => b[1] - a[1]);
  const neutral = Math.round(tones.neutral ?? 0);
  const total = rows.reduce((s, [, m]) => s + m, 0) + neutral;
  const uplifting = Math.round(tones.uplifting ?? 0);
  const upliftingPct = total > 0 ? Math.round((uplifting / total) * 100) : 0;
  const max = Math.max(...rows.map(([, m]) => m), 1);
  return (
    <Reveal index={2} style={styles.gap}>
      <View style={styles.sectionHead}>
        <SectionHeader title={t.insights.feedFelt} />
        <Label>{t.insights.feedFeltHint}</Label>
      </View>
      <Card>
        {total === 0 ? (
          <Body tone="ink2">{t.insights.feedFeltEmpty}</Body>
        ) : (
          <View style={styles.catList}>
            {rows.map(([tone, minutes]) => (
              <View
                key={tone}
                accessible
                accessibilityLabel={`${t.tones[tone]}, ${t.common.minutes(minutes)}`}
                style={styles.barBlock}
              >
                <View style={styles.barHead}>
                  <View style={styles.catName}>
                    <View style={[styles.dot, { backgroundColor: TONE_FILL[tone] }]} />
                    <Body>{t.tones[tone]}</Body>
                  </View>
                  <Text style={styles.catMinutes}>{t.common.minShort(minutes)}</Text>
                </View>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      { width: `${Math.max(2, (minutes / max) * 100)}%`, backgroundColor: TONE_FILL[tone] },
                    ]}
                  />
                </View>
              </View>
            ))}
            {neutral > 0 ? <Label>{t.insights.neutralMinutes(neutral)}</Label> : null}
            {uplifting > 0 && upliftingPct > 0 ? (
              <Body tone="ink2">{t.insights.upliftingShare(upliftingPct)}</Body>
            ) : null}
            {checkIns > 0 ? <Body tone="ink2">{t.insights.checkInsSent(checkIns)}</Body> : null}
          </View>
        )}
      </Card>
    </Reveal>
  );
}

function HealthSection({ data, onConnect }: { data: Data; onConnect: () => void }) {
  const rows = data.health;
  const has = rows.some((r) => r.steps != null || r.sleep_min != null || r.active_min != null || r.resting_hr != null);
  if (!data.healthConnected && !has) {
    return (
      <Reveal index={3} style={styles.gap}>
        <SectionHeader title={t.insights.health} />
        <NoticeCard
          icon={HeartPulse}
          title={t.insights.noHealthTitle}
          body={t.insights.noHealthBody}
          actionLabel={t.insights.noHealthAction}
          onAction={onConnect}
        />
      </Reveal>
    );
  }
  const steps = rows.filter((r) => r.steps != null).map((r) => r.steps as number);
  const sleep = rows.filter((r) => r.sleep_min != null).map((r) => r.sleep_min as number);
  const bed = median(rows.filter((r) => r.sleep_start != null).map((r) => minutesOfDay(r.sleep_start as number)));
  const wake = median(rows.filter((r) => r.sleep_end != null).map((r) => minutesOfDay(r.sleep_end as number)));
  const active = rows.filter((r) => r.active_min != null).map((r) => r.active_min as number);
  const hr = rows.filter((r) => r.resting_hr != null).map((r) => r.resting_hr as number);
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const stepValues = data.days.map((d) => byDay.get(d)?.steps ?? 0);

  return (
    <Reveal index={3} style={styles.gap}>
      <View style={styles.sectionHead}>
        <SectionHeader title={t.insights.health} />
        <Label>{t.insights.week}</Label>
      </View>
      {data.stepsShared === false ? (
        <NoticeCard
          icon={Footprints}
          title={t.insights.stepsNotSharedTitle}
          body={t.insights.stepsNotSharedBody}
          actionLabel={t.insights.stepsNotSharedAction}
          onAction={openHealthSettings}
        />
      ) : null}
      <TileGrid>
        {sleep.length > 0 ? (
          <StatTile
            icon={BedDouble}
            fg={color.sleep}
            bg={color.sleepSoft}
            label={t.insights.sleepAvg}
            value={t.common.hoursMinutes(avg(sleep) ?? 0)}
          />
        ) : null}
        {sleep.length > 0 && bed != null ? (
          <StatTile icon={Moon} fg={color.sleep} bg={color.sleepSoft} label={t.insights.bedtime} value={clock(bed)} />
        ) : null}
        {sleep.length > 0 && wake != null ? (
          <StatTile icon={Sunrise} fg={color.sleep} bg={color.sleepSoft} label={t.insights.wake} value={clock(wake)} />
        ) : null}
        {active.length > 0 ? (
          <StatTile
            icon={Activity}
            fg={color.movement}
            bg={color.movementSoft}
            label={t.insights.activeMin}
            value={String(active.reduce((a, b) => a + b, 0))}
            unit={t.common.min}
          />
        ) : null}
        {hr.length > 0 ? (
          <StatTile
            icon={HeartPulse}
            fg={color.accentInk}
            bg={color.accentSoft}
            label={t.insights.restingHr}
            value={t.insights.bpm(avg(hr) ?? 0)}
          />
        ) : null}
      </TileGrid>
      {steps.length > 0 ? (
        <Card>
          <View style={styles.stepsHead}>
            <IconBadge icon={Footprints} fg={color.movement} bg={color.movementSoft} size={36} />
            <View style={styles.appText}>
              <Body>{t.insights.steps}</Body>
              <Label>{`${t.insights.stepsAvg}: ${avg(steps)?.toLocaleString() ?? ''}`}</Label>
            </View>
          </View>
          <WeekBars
            days={data.days}
            values={stepValues}
            format={(v) => t.insights.stepsCount(v)}
            accessibilityLabel={chartLabel(t.insights.steps, data.days, stepValues, t.insights.stepsCount)}
          />
        </Card>
      ) : null}
      {!has ? (
        <Card tone="sunk" flat>
          <View style={styles.appLine}>
            <IconBadge icon={HeartPulse} fg={color.primaryInk} bg={color.primarySoft} size={36} />
            <Body tone="ink2" style={styles.appText}>
              {t.insights.healthSyncing}
            </Body>
          </View>
        </Card>
      ) : null}
    </Reveal>
  );
}

const styles = StyleSheet.create({
  // Sections sit 24 apart (plus the header's own 8); a header sits 12 above its card.
  content: { gap: space.lg },
  headerText: { gap: space['3xs'] },
  title: { fontFamily: font.display, fontSize: 40, lineHeight: 46, color: color.ink, letterSpacing: -0.8 },
  gap: { gap: space.sm },
  sectionHead: { gap: space['2xs'] },
  notice: { alignItems: 'center', gap: space.xs, paddingTop: space.sm },

  heroLabel: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.onNightMuted },
  heroFigure: { flexDirection: 'row', alignItems: 'baseline', gap: space.xs },
  heroNumber: {
    fontFamily: font.hero,
    fontSize: 64,
    lineHeight: 70,
    letterSpacing: -2,
    color: color.onNight,
    fontVariant: ['tabular-nums'],
  },
  heroUnit: { fontFamily: font.bodyMedium, fontSize: text.body, color: color.primaryGlow },
  heroCaption: { fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.onNightMuted },
  heroChart: {
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.nightLine,
  },

  appRow: { gap: space.xs, paddingVertical: space.sm },
  appRule: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.hairline },
  appLine: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  appText: { flex: 1, gap: space['3xs'] },
  figureEnd: { alignItems: 'flex-end' },
  appMinutes: {
    fontFamily: font.display,
    fontSize: 28,
    lineHeight: 32,
    color: color.ink,
    fontVariant: ['tabular-nums'],
  },
  catList: { gap: space.md },
  todayBlock: { gap: space.xs },
  studyLink: { minHeight: hitTarget, justifyContent: 'center', alignSelf: 'flex-start' },
  studyText: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.primaryInk, textDecorationLine: 'underline' },
  rotRow: { flexDirection: 'row', gap: space.lg },
  rotFigure: { flex: 1, gap: space['3xs'] },
  weekChart: { paddingTop: space.xs },
  weekBlock: {
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.hairline,
  },
  footnote: {
    marginTop: space.md,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: color.hairline,
  },
  brainrotFigure: { flexDirection: 'row', alignItems: 'baseline', gap: space.xs },
  brainrotNumber: {
    fontFamily: font.hero,
    fontSize: 56,
    lineHeight: 62,
    letterSpacing: -1.5,
    color: color.ink,
    fontVariant: ['tabular-nums'],
  },
  weekNumber: {
    fontFamily: font.display,
    fontSize: text.display,
    lineHeight: leading.display,
    color: color.ink,
    fontVariant: ['tabular-nums'],
  },
  whyToggle: {
    minHeight: hitTarget,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space['2xs'],
  },
  whyText: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.primaryInk },
  barBlock: { gap: space.xs },
  barHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  catName: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  dot: { width: 10, height: 10, borderRadius: 5 },
  catMinutes: { fontFamily: font.bodyMedium, fontSize: text.sm, color: color.ink2, fontVariant: ['tabular-nums'] },
  barTrack: { height: 10, borderRadius: radius.pill, backgroundColor: color.surfaceSunk, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: radius.pill, backgroundColor: color.primary },
  stepsHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.sm },
});
