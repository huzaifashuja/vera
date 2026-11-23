import { useCallback, useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  measure,
  useAnimatedRef,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type AnimatedRef,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { t } from '../../../i18n';
import { color, dur, radius } from '../../../theme';
import type { Piece } from '../../engine';
import type { Geometry } from './Board';
import { pieceBounds } from './logic';
import { PieceShape, SETTLE } from './Tiles';

/** No hover: the piece is away from the board. */
export const OFF = -9999;

type Props = {
  slot: number;
  piece: Piece;
  /** Tray square size as a share of the board square. */
  k: number;
  geo: Geometry;
  boardRef: AnimatedRef<View>;
  width: number;
  height: number;
  selected: boolean;
  disabled: boolean;
  reduceMotion: boolean;
  onSelect: (slot: number) => void;
  onLift: (slot: number) => void;
  onHover: (slot: number, row: number, col: number) => void;
  /** Returns true when the piece was placed. */
  onDrop: (slot: number, row: number, col: number) => boolean;
};

/**
 * A piece in the tray. Drag it (Gesture Handler pan on the UI thread): it grows to board size,
 * floats a little above the finger so it stays visible, and reports the board square under it so
 * the board can show where it would land. Let go on a good spot and it settles there; anywhere
 * else it springs home. A tap picks it up instead, for tap-to-place and screen readers.
 */
export function TrayPiece(props: Props) {
  const { slot, piece, k, geo, boardRef, width, height, selected, disabled, reduceMotion } = props;
  const { rows, cols } = pieceBounds(piece);
  const slotRef = useAnimatedRef<View>();

  // Raw pan translation, the touch point from the slot centre, and how lifted the piece is (0..1).
  const panX = useSharedValue(0);
  const panY = useSharedValue(0);
  const offX = useSharedValue(0);
  const offY = useSharedValue(0);
  const lift = useSharedValue(0);
  const hidden = useSharedValue(0);
  const pick = useSharedValue(selected ? 1 : 0);
  const active = useSharedValue(false);
  const last = useSharedValue(OFF);
  // Board and slot positions on screen, measured when a drag begins.
  const geom = useSharedValue({ bx: 0, by: 0, bw: 0, bh: 0, sx: 0, sy: 0 });

  useEffect(() => {
    pick.value = reduceMotion ? (selected ? 1 : 0) : withSpring(selected ? 1 : 0, SETTLE);
  }, [selected, reduceMotion, pick]);

  // JS side callbacks, kept stable so the gesture is not rebuilt with every board change.
  const latest = useRef(props);
  latest.current = props;
  const dragged = useRef(false);

  const lifted = useCallback(() => {
    dragged.current = true;
    latest.current.onLift(slot);
  }, [slot]);
  const hovered = useCallback((row: number, col: number) => latest.current.onHover(slot, row, col), [slot]);
  const dropped = useCallback(
    (row: number, col: number) => {
      const placed = row !== OFF && latest.current.onDrop(slot, row, col);
      if (placed) {
        // The tray re-renders without this piece; keep it out of sight until then.
        hidden.value = 1;
        return;
      }
      if (latest.current.reduceMotion) {
        panX.value = 0;
        panY.value = 0;
        lift.value = 0;
      } else {
        panX.value = withSpring(0, SETTLE);
        panY.value = withSpring(0, SETTLE);
        lift.value = withTiming(0, { duration: dur.short });
      }
    },
    [slot, hidden, panX, panY, lift]
  );

  const scale = 1 / k;
  // The piece floats this far above the finger, so the finger never covers it.
  const raise = (rows * geo.pitch) / 2 + geo.cell * 0.9;
  const pieceW = cols * geo.pitch - geo.gap;
  const pieceH = rows * geo.pitch - geo.gap;
  const { pad, pitch, side } = geo;

  const pan = usePanGesture({
    enabled: !disabled,
    minDistance: 4,
    onBegin: (e) => {
      'worklet';
      active.value = false;
      last.value = OFF;
      offX.value = e.x - width / 2;
      offY.value = e.y - height / 2;
      const b = measure(boardRef);
      const s = measure(slotRef);
      if (b && s) geom.value = { bx: b.pageX, by: b.pageY, bw: b.width, bh: b.height, sx: s.pageX + s.width / 2, sy: s.pageY + s.height / 2 };
    },
    onActivate: () => {
      'worklet';
      active.value = true;
      lift.value = reduceMotion ? 1 : withSpring(1, SETTLE);
      scheduleOnRN(lifted);
    },
    onUpdate: (e) => {
      'worklet';
      panX.value = e.translationX;
      panY.value = e.translationY;
      const g = geom.value;
      // Centre of the floating piece, in board points.
      const cx = g.sx + offX.value + e.translationX - g.bx;
      const cy = g.sy + offY.value - raise + e.translationY - g.by;
      let key = OFF;
      let row = OFF;
      let col = OFF;
      if (g.bw > 0 && cx > -pitch && cy > -pitch && cx < side + pitch && cy < side + pitch) {
        col = Math.round((cx - pieceW / 2 - pad) / pitch);
        row = Math.round((cy - pieceH / 2 - pad) / pitch);
        key = (row + 50) * 1000 + col + 50;
      }
      if (key !== last.value) {
        last.value = key;
        scheduleOnRN(hovered, row, col);
      }
    },
    onFinalize: () => {
      'worklet';
      if (!active.value) return;
      active.value = false;
      const key = last.value;
      const row = key === OFF ? OFF : Math.floor(key / 1000) - 50;
      const col = key === OFF ? OFF : (key % 1000) - 50;
      scheduleOnRN(dropped, row, col);
    },
  });

  const floating = useAnimatedStyle(() => {
    const l = lift.value;
    const sc = 1 + pick.value * 0.06 + l * (scale - 1);
    return {
      opacity: hidden.value ? 0 : 1,
      transform: [
        { translateX: panX.value + l * offX.value },
        { translateY: panY.value + l * (offY.value - raise) },
        { scale: sc },
      ],
    };
  });

  const s = t.breaks.oasis;
  return (
    <GestureDetector gesture={pan}>
      <Animated.View ref={slotRef} collapsable={false} style={{ width, height }}>
        <Pressable
          onPressIn={() => {
            dragged.current = false;
          }}
          onPress={() => {
            if (!dragged.current) props.onSelect(slot);
          }}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={s.piece(piece.length, rows, cols)}
          accessibilityHint={selected ? s.selectedHelp : s.pieceHint}
          accessibilityState={{ selected, disabled }}
          style={[styles.slot, selected && styles.selected]}
        >
          <Animated.View style={floating}>
            <PieceShape piece={piece} cell={geo.cell * k} gap={geo.gap * k} />
          </Animated.View>
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

/** An empty tray spot, waiting for the next three. */
export function EmptySlot({ width, height }: { width: number; height: number }) {
  return (
    <View
      accessible
      accessibilityLabel={t.breaks.oasis.emptySlot}
      style={[styles.slot, styles.empty, { width, height }]}
    />
  );
}

const styles = StyleSheet.create({
  slot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.tile,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  selected: { backgroundColor: color.primarySoft, borderColor: color.primaryInk },
  empty: { flex: 0, borderColor: color.sandEdge, borderStyle: 'dashed', borderWidth: 1.5 },
});
