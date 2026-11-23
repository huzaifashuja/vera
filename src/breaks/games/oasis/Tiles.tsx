import { memo, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { color, radius } from '../../../theme';
import type { Piece } from '../../engine';
import { pieceBounds } from './logic';

/** The look of one square on the board or in the tray. */
export type TileKind = 'empty' | 'sand' | 'block';

/** Soft spring for a block settling into place: a little give, no bounce back. */
export const SETTLE = { damping: 16, stiffness: 240, mass: 0.7 } as const;

/**
 * One square. Sand carries a fine dune line, a block a forest face with a lighter top edge.
 * `settle` plays a short springy landing when the square first appears.
 */
export const Tile = memo(function Tile({ kind, size, settle = false }: { kind: TileKind; size: number; settle?: boolean }) {
  const s = useSharedValue(settle ? 0.82 : 1);
  useEffect(() => {
    if (settle) s.value = withSpring(1, SETTLE);
  }, [settle, s]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Animated.View style={[styles.tile, { width: size, height: size }, tileStyle[kind], style]}>
      {kind === 'sand' ? <View style={[styles.ripple, { top: size * 0.58, left: size * 0.18, right: size * 0.3 }]} /> : null}
    </Animated.View>
  );
});

/** A piece drawn at a cell size and gap, inside a box of exactly its own size. */
export function PieceShape({ piece, cell, gap }: { piece: Piece; cell: number; gap: number }) {
  const { rows, cols } = pieceBounds(piece);
  const pitch = cell + gap;
  return (
    <View style={{ width: cols * pitch - gap, height: rows * pitch - gap }}>
      {piece.map(([r, c]) => (
        <View key={`${r}-${c}`} style={{ position: 'absolute', left: c * pitch, top: r * pitch }}>
          <Tile kind="block" size={cell} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: radius.part, overflow: 'hidden' },
  ripple: { position: 'absolute', height: 1.5, borderRadius: radius.pill, backgroundColor: color.sandEdge },
});

// Open squares are light; sand and blocks carry a dark edge, so filled and open read apart at a
// glance (3:1 or more), not only by a slight change of tone.
const tileStyle = StyleSheet.create({
  empty: { backgroundColor: color.surface, borderWidth: 1, borderColor: color.rule },
  sand: { backgroundColor: color.sandFill, borderWidth: 1.5, borderColor: color.sandEdge },
  block: { backgroundColor: color.primary, borderWidth: 1.5, borderColor: color.primaryInk, borderTopColor: color.primaryGlow },
});
