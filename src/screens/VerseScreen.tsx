import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { setAudioModeAsync, useAudioPlaylist, useAudioPlaylistStatus } from 'expo-audio';
import { Pause, Play, RotateCcw, RotateCw, X } from 'lucide-react-native';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AccessibilityReader from '../../modules/accessibility-reader';
import { reference } from '../faith/pick';
import {
  arabicWords,
  clock,
  locate,
  positionOf,
  skip,
  SKIP_MS,
  trackFor,
  verseByKey,
  wordAt,
  type Track,
} from '../faith/player';
import { RECITER } from '../faith/recitations';
import { NightSky } from '../faith/ui/NightSky';
import type { Verse } from '../faith/verses';
import { WORD_TIMINGS } from '../faith/wordTimings';
import { t } from '../i18n';
import type { RootParamList } from '../navigation/types';
import { color, font, hitTarget, leading, radius, space, text } from '../theme';
import { Button } from '../ui';

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const arabicNumber = (n: number) => String(n).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)]);

/**
 * One verse, full screen, on a night sky, with its recitation by Mishary Rashid Alafasy (bundled,
 * src/faith/recitations.ts). Opened by tapping the verse card on Today or after a break. The
 * recitation starts on its own unless the phone is on silent or vibrate; it stops when the screen
 * closes and pauses when the app goes to the background. The ayah being recited is highlighted and,
 * while it plays, each of its words lights up in turn (src/faith/wordTimings.ts). The highlight only
 * changes colour, never size, weight or position, so it needs no motion and nothing jumps.
 * Nothing about the verse leaves the phone.
 */
export default function VerseScreen() {
  const route = useRoute<RouteProp<RootParamList, 'Verse'>>();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const verse = verseByKey(route.params.key);
  const track = useMemo(() => (verse ? trackFor(verse) : null), [verse]);
  const s = t.faith.screen;
  const close = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Tabs' as never));

  return (
    <View style={styles.root}>
      <NightSky width={width} height={height} seed={route.params.key} />
      <View style={[styles.bar, { paddingTop: insets.top + space.xs }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={s.close}
          onPress={close}
          hitSlop={8}
          style={({ pressed }) => [styles.round, pressed && styles.pressed]}
        >
          <X size={24} color={color.onNight} strokeWidth={2} />
        </Pressable>
      </View>
      {!verse ? (
        <View style={styles.missing}>
          <Text style={styles.english}>{s.notFound}</Text>
          <Button variant="secondary" label={s.goBack} onPress={close} />
        </View>
      ) : track ? (
        <Recitation verse={verse} track={track} bottomInset={insets.bottom} />
      ) : (
        <>
          <VerseText verse={verse} current={null} />
          <Text style={[styles.note, styles.center, { marginBottom: insets.bottom + space.lg }]}>{s.noAudio}</Text>
        </>
      )}
    </View>
  );
}

/**
 * The verse, with the ayah being recited at full brightness and the others softer. With `word`
 * (the index of the word being recited in the current ayah, -1 before its first word), that ayah is
 * drawn word by word: recited words full, the current one on a soft forest highlight, the rest soft.
 */
const VerseText = memo(function VerseText({
  verse,
  current,
  word = null,
}: {
  verse: Verse;
  current: number | 'basmala' | null;
  word?: number | null;
}) {
  const lit = (i: number) => current == null || current === i;
  return (
    <ScrollView contentContainerStyle={styles.text} showsVerticalScrollIndicator={false}>
      {verse.basmala ? (
        <Text style={[styles.basmala, current != null && current !== 'basmala' && styles.dim]} accessibilityLanguage="ar">
          {verse.basmala}
        </Text>
      ) : null}
      <Text style={styles.arabic} accessibilityLanguage="ar">
        {verse.arabic.map((a, i) =>
          word != null && current === i ? (
            <AyahWords key={i} text={a} ayah={verse.from + i} word={word} last={i === verse.arabic.length - 1} />
          ) : (
            <Text key={i} style={!lit(i) && styles.dim}>
              {`${a} ۝${arabicNumber(verse.from + i)}`}
              {i < verse.arabic.length - 1 ? ' ' : ''}
            </Text>
          ),
        )}
      </Text>
      <Text style={styles.english}>
        {verse.english.map((e, i) => (
          <Text key={i} style={!lit(i) && styles.dim}>
            {e}
            {i < verse.english.length - 1 ? ' ' : ''}
          </Text>
        ))}
      </Text>
      <Text style={styles.ref}>{reference(verse)}</Text>
      <Text style={styles.note}>
        {t.faith.screen.translation}. {t.faith.screen.recitedBy(RECITER)}.
      </Text>
    </ScrollView>
  );
});

/** One ayah as words inside the verse's RTL Text, so lines still wrap naturally. */
function AyahWords({ text: ayahText, ayah, word, last }: { text: string; ayah: number; word: number; last: boolean }) {
  const words = useMemo(() => arabicWords(ayahText), [ayahText]);
  return (
    <Text>
      {words.map((w, j) => (
        <Text key={j}>
          <Text style={j === word ? styles.word : j > word && styles.dim}>{w}</Text>{' '}
        </Text>
      ))}
      <Text style={word < words.length - 1 && styles.dim}>{`۝${arabicNumber(ayah)}`}</Text>
      {last ? '' : ' '}
    </Text>
  );
}

/** The verse and its player: one playlist of ayah files, shown as one track. */
function Recitation({ verse, track, bottomInset }: { verse: Verse; track: Track; bottomInset: number }) {
  const s = t.faith.screen;
  const sources = useMemo(() => track.segments.map((seg) => seg.file), [track]);
  // 100 ms: often enough for the word highlight; VerseText is memoised, so it redraws per word, not per update.
  const playlist = useAudioPlaylist({ sources, updateInterval: 100 });
  const status = useAudioPlaylistStatus(playlist);
  const [silent, setSilent] = useState(false);
  const [ended, setEnded] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);
  const last = track.segments.length - 1;

  const index = Math.min(Math.max(status.currentIndex ?? 0, 0), last);
  const position = ended ? track.totalMs : positionOf(track, index, (status.currentTime ?? 0) * 1000);
  const shown = drag ?? position;

  // Start on its own unless the phone is on silent or vibrate: then wait for the user.
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false, allowsRecording: false });
      } catch {
        // Defaults are fine.
      }
      const ringer = await AccessibilityReader.getRingerMode().catch(() => 'unknown' as const);
      if (!live) return;
      if (ringer === 'silent' || ringer === 'vibrate') setSilent(true);
      else playlist.play();
    })();
    return () => {
      live = false;
    };
  }, [playlist]);

  // Leaving the app pauses it; the screen closing releases the player.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') playlist.pause();
    });
    return () => sub.remove();
  }, [playlist]);

  // The last ayah finished: show the replay state.
  useEffect(() => {
    if (status.didJustFinish && index === last) setEnded(true);
  }, [status.didJustFinish, index, last]);

  const seek = (target: number) => {
    const wasPlaying = status.playing;
    const at = locate(track, target);
    setEnded(false);
    if (at.index !== index) playlist.skipTo(at.index);
    void playlist.seekTo(at.offsetMs / 1000).catch(() => {});
    if (wasPlaying) playlist.play();
  };

  const toggle = () => {
    setSilent(false);
    if (status.playing) {
      playlist.pause();
      return;
    }
    if (ended || position >= track.totalMs - 100) {
      setEnded(false);
      playlist.skipTo(0);
      void playlist.seekTo(0).catch(() => {});
    }
    playlist.play();
  };

  const seg = track.segments[index];
  const current = ended || (!status.playing && position === 0) ? null : seg.ayah == null ? ('basmala' as const) : seg.ayah;
  // The word being recited, only while playing an ayah that has word timings (paused shows the ayah).
  const timings = seg.ayah != null && status.playing && !ended ? WORD_TIMINGS[seg.id] : undefined;
  const word = timings ? wordAt(timings, (status.currentTime ?? 0) * 1000) : null;
  const PlayIcon = status.playing ? Pause : Play;

  return (
    <>
      <VerseText verse={verse} current={current} word={word} />
      <View style={[styles.player, { paddingBottom: bottomInset + space.md }]}>
        {silent ? <Text style={[styles.note, styles.center]}>{s.silent}</Text> : null}
        <Progress
          totalMs={track.totalMs}
          positionMs={shown}
          onDrag={setDrag}
          onSeek={(ms) => {
            setDrag(null);
            seek(ms);
          }}
        />
        <View style={styles.times}>
          <Text style={styles.time}>{clock(shown)}</Text>
          <Text style={styles.time}>{clock(track.totalMs)}</Text>
        </View>
        <View style={styles.controls}>
          <Control label={s.back} onPress={() => seek(skip(track, position, -SKIP_MS))}>
            <RotateCcw size={26} color={color.onNight} strokeWidth={2} />
          </Control>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={status.playing ? s.pause : ended ? s.replay : s.play}
            onPress={toggle}
            style={({ pressed }) => [styles.play, pressed && styles.playPressed]}
          >
            <PlayIcon size={32} color={color.night} fill={color.night} strokeWidth={1.5} />
          </Pressable>
          <Control label={s.forward} onPress={() => seek(skip(track, position, SKIP_MS))}>
            <RotateCw size={26} color={color.onNight} strokeWidth={2} />
          </Control>
        </View>
      </View>
    </>
  );
}

function Control({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.round, styles.control, pressed && styles.pressed]}
    >
      {children}
      <Text style={styles.five}>5</Text>
    </Pressable>
  );
}

/** The position bar: tap or drag anywhere on it to move through the recitation. */
function Progress({
  totalMs,
  positionMs,
  onDrag,
  onSeek,
}: {
  totalMs: number;
  positionMs: number;
  onDrag: (ms: number) => void;
  onSeek: (ms: number) => void;
}) {
  const s = t.faith.screen;
  const widthRef = useRef(0);
  const at = (e: GestureResponderEvent) => {
    const w = widthRef.current;
    return w > 0 ? Math.min(1, Math.max(0, e.nativeEvent.locationX / w)) * totalMs : 0;
  };
  const share = totalMs > 0 ? Math.min(1, positionMs / totalMs) : 0;
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={s.progress}
      accessibilityValue={{ text: s.progressValue(clock(positionMs), clock(totalMs)) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) =>
        onSeek(Math.min(totalMs, Math.max(0, positionMs + (e.nativeEvent.actionName === 'increment' ? SKIP_MS : -SKIP_MS))))
      }
      onLayout={(e: LayoutChangeEvent) => {
        widthRef.current = e.nativeEvent.layout.width;
      }}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={(e) => onDrag(at(e))}
      onResponderMove={(e) => onDrag(at(e))}
      onResponderRelease={(e) => onSeek(at(e))}
      onResponderTerminate={(e) => onSeek(at(e))}
      style={styles.track}
    >
      <View style={styles.rail}>
        <View style={[styles.fill, { width: `${share * 100}%` }]} />
      </View>
      <View style={[styles.knob, { left: `${share * 100}%` }]} />
    </View>
  );
}

const KNOB = 16;
const PLAY = 72;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.night },
  // Close sits top right.
  bar: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: space.md },
  round: {
    width: hitTarget,
    height: hitTarget,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.nightLine,
  },
  pressed: { opacity: 0.7 },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md, paddingHorizontal: space.lg },

  text: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: space.lg, paddingVertical: space.lg, gap: space.md },
  basmala: {
    fontFamily: font.arabic,
    fontSize: text.arabicSm,
    lineHeight: leading.arabicSm,
    color: color.onNightMuted,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  arabic: {
    fontFamily: font.arabic,
    fontSize: 30,
    lineHeight: 58,
    color: color.onNight,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  english: {
    fontFamily: font.display,
    fontSize: text.lg,
    lineHeight: leading.lg + 4,
    color: color.onNight,
    textAlign: 'center',
  },
  dim: { color: color.onNightMuted, opacity: 0.55 },
  // The word being recited: same font, size and weight as the rest, only a soft forest highlight behind it.
  // The word being recited: forest text, no box behind it.
  word: { color: color.primaryGlow },
  ref: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm, color: color.primaryGlow, textAlign: 'center' },
  note: { fontFamily: font.body, fontSize: text.xs, lineHeight: leading.xs, color: color.onNightMuted, textAlign: 'center' },
  center: { paddingHorizontal: space.lg },

  player: { paddingHorizontal: space.lg, paddingTop: space.sm, gap: space.xs },
  track: { height: hitTarget, justifyContent: 'center' },
  rail: { height: 4, borderRadius: radius.pill, backgroundColor: color.nightLine, overflow: 'hidden' },
  fill: { height: 4, backgroundColor: color.primaryGlow },
  knob: {
    position: 'absolute',
    width: KNOB,
    height: KNOB,
    marginLeft: -KNOB / 2,
    borderRadius: KNOB / 2,
    backgroundColor: color.primaryGlow,
  },
  times: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -space.xs },
  time: { fontFamily: font.bodyMedium, fontSize: text.xs, lineHeight: leading.xs, color: color.onNightMuted, fontVariant: ['tabular-nums'] },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xl, marginTop: space.xs },
  control: { width: hitTarget + space.xs, height: hitTarget + space.xs },
  five: {
    position: 'absolute',
    fontFamily: font.bodyMedium,
    fontSize: 9,
    lineHeight: 11,
    color: color.onNight,
  },
  play: {
    width: PLAY,
    height: PLAY,
    borderRadius: PLAY / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: color.primaryGlow,
  },
  playPressed: { backgroundColor: color.primarySoft },
});
