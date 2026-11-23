import { memo, useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type AnimatedRef,
} from 'react-native-reanimated';

import { t } from '../../../i18n';
import { color, dur, ease, radius } from '../../../theme';
import type { Piece } from '../../engine';
import { anchorCovering, idx, isSand, type Board as BoardState, type Cell } from './logic';
import { Tile, type TileKind } from './Tiles';

/** Where squares sit: inner padding, square size and square-to-square pitch, in points. */
export type Geometry = { side: number; pad: number; cell: number; gap: number; pitch: number };

export function boardGeometry(side: number, size: number, pad: number, gap: number): Geometry {
  const cell = Math.max(4, (side - pad * 2 - gap * (size - 1)) / size);
  return { side, pad, cell, gap, pitch: cell + gap };
}

/** Where a dragged or selected piece would land. */
export type Ghost = { cells: Cell[]; valid: boolean; clears: Cell[] };

/** Squares washing away after a clear ("wave"), or old sand drifting off when stuck ("breeze"). */
export type Wave = { id: number; mode: 'wave' | 'breeze'; cells: { r: number; c: number; kind: TileKind }[] };

/** How long a wave of `n` squares takes, so the game can drop it afterwards. */
export const waveMs = (n: number) => n * WAVE_STEP + WAVE_LIFT + WAVE_FADE + 80;
const WAVE_STEP = 28;
const WAVE_LIFT = 140;
const WAVE_FADE = 360;

type Props = {
  boardRef: AnimatedRef<View>;
  board: BoardState;
  geo: Geometry;
  ghost: Ghost | null;
  waves: Wave[];
  /** Stamp of the newest piece, whose squares play the landing. */
  settleStamp: number;
  /** The piece picked up by tap, for tap-to-place and screen readers. */
  selected: Piece | null;
  disabled: boolean;
  reduceMotion: boolean;
  onCellPress: (row: number, col: number) => void;
};

export function OasisBoard({ boardRef, board, geo, ghost, waves, settleStamp, selected, disabled, reduceMotion, onCellPress }: Props) {
  const s = t.breaks.oasis;
  const { size, cells } = board;
  const at = (r: number, c: number) => ({ left: geo.pad + c * geo.pitch, top: geo.pad + r * geo.pitch });

  const squares = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const stamp = cells[idx(size, r, c)];
      const kind: TileKind = !stamp ? 'empty' : isSand(board, stamp) ? 'sand' : 'block';
      const fits = selected != null && !stamp && anchorCovering(board, selected, r, c) != null;
      squares.push(
        <BoardCell
          key={`${r}-${c}-${stamp}`}
          row={r}
          col={c}
          kind={kind}
          size={geo.cell}
          pitch={geo.pitch}
          pad={geo.pad}
          settle={!reduceMotion && stamp === settleStamp && kind === 'block'}
          picking={selected != null && !disabled}
          fits={fits}
          label={s.cell(r + 1, c + 1, kind)}
          onPress={onCellPress}
        />
      );
    }
  }

  return (
    <Animated.View ref={boardRef} collapsable={false} style={[styles.board, { width: geo.side, height: geo.side }]}>
      {squares}
      {ghost ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {ghost.clears.map(([r, c]) => (
            <View key={`k${r}-${c}`} style={[styles.clears, at(r, c), { width: geo.cell, height: geo.cell }]} />
          ))}
          {ghost.cells.map(([r, c]) => (
            <View
              key={`g${r}-${c}`}
              style={[ghost.valid ? styles.ghostOk : styles.ghostNo, at(r, c), { width: geo.cell, height: geo.cell }]}
            />
          ))}
        </View>
      ) : null}
      {waves.length ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {waves.flatMap((w) =>
            w.cells.map((cell, k) => (
              <WaveTile key={`${w.id}-${cell.r}-${cell.c}`} {...at(cell.r, cell.c)} size={geo.cell} lift={geo.pitch * 0.22} kind={cell.kind} delay={k * WAVE_STEP} mode={w.mode} />
            ))
          )}
        </View>
      ) : null}
    </Animated.View>
  );
}

type CellProps = {
  row: number;
  col: number;
  kind: TileKind;
  size: number;
  pitch: number;
  pad: number;
  settle: boolean;
  picking: boolean;
  fits: boolean;
  label: string;
  onPress: (row: number, col: number) => void;
};

/** A square that is also a button while a piece is picked up (tap-to-place). */
const BoardCell = memo(function BoardCell({ row, col, kind, size, pitch, pad, settle, picking, fits, label, onPress }: CellProps) {
  const s = t.breaks.oasis;
  // The hit area spans the whole pitch so neighbouring squares leave no dead gaps.
  const hit = (pitch - size) / 2;
  return (
    <Pressable
      onPress={() => onPress(row, col)}
      disabled={!picking}
      hitSlop={hit}
      accessibilityRole={picking ? 'button' : undefined}
      accessibilityLabel={picking && !fits && kind === 'empty' ? `${label}. ${s.cellNoFit}` : label}
      accessibilityHint={picking && fits ? s.cellPlaceHint : undefined}
      accessibilityState={{ disabled: !picking }}
      style={{ position: 'absolute', left: pad + col * pitch, top: pad + row * pitch, width: size, height: size }}
    >
      <Tile kind={kind} size={size} settle={settle} />
    </Pressable>
  );
});

type WaveProps = { left: number; top: number; size: number; lift: number; kind: TileKind; delay: number; mode: Wave['mode'] };

/** A cleared square rising a touch and fading, one after another along the line like a soft wave. */
function WaveTile({ left, top, size, lift, kind, delay, mode }: WaveProps) {
  const p = useSharedValue(0);
  useEffect(() => {
    const out = Easing.bezier(...ease.out);
    p.value =
      mode === 'wave'
        ? withDelay(delay, withSequence(withTiming(0.4, { duration: WAVE_LIFT, easing: out }), withTiming(1, { duration: WAVE_FADE, easing: Easing.bezier(...ease.in) })))
        : withDelay(delay / 2, withTiming(1, { duration: dur.long * 1.5, easing: out }));
  }, [p, delay, mode]);
  const style = useAnimatedStyle(() => {
    const v = p.value;
    if (mode === 'breeze') return { opacity: 1 - v, transform: [{ translateX: v * size * 0.5 }, { scale: 1 - v * 0.3 }] };
    const up = v <= 0.4 ? v / 0.4 : 1 - (v - 0.4) / 0.6;
    return {
      opacity: v <= 0.4 ? 1 : 1 - (v - 0.4) / 0.6,
      transform: [{ translateY: -lift * up }, { scale: 1 + 0.06 * up - (v > 0.4 ? (v - 0.4) * 0.5 : 0) }],
    };
  });
  return (
    <Animated.View style={[{ position: 'absolute', left, top }, style]}>
      <Tile kind={kind} size={size} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  board: { borderRadius: radius.tile, backgroundColor: color.paper3 },
  ghostOk: { position: 'absolute', borderRadius: radius.part, backgroundColor: color.primarySoft, borderWidth: 2, borderColor: color.primaryInk },
  ghostNo: { position: 'absolute', borderRadius: radius.part, backgroundColor: color.accentSoft, borderWidth: 2, borderColor: color.accentInk, opacity: 0.85 },
  clears: { position: 'absolute', borderRadius: radius.part, backgroundColor: color.primaryGlow, opacity: 0.45 },
});
