import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { useAnimatedRef } from 'react-native-reanimated';

import { t } from '../../i18n';
import { color, font, leading, space, text } from '../../theme';
import { MascotImage } from '../../ui/MascotImage';
import { useReduceMotion } from '../../ui/useReduceMotion';
import type { OasisRound } from '../engine';
import type { GameProps } from '../types';
import { boardGeometry, OasisBoard, waveMs, type Ghost, type Wave } from './oasis/Board';
import { haptic } from './oasis/haptics';
import {
  anchorCovering,
  canPlace,
  clearLines,
  fullLines,
  isSand,
  lineCells,
  oasisScore,
  pieceAt,
  place,
  playMove,
  startState,
  TRAY_SIZE,
  type Board,
  type Cell,
  type OasisState,
} from './oasis/logic';
import { TimeBar, useCountdown } from './oasis/TimeBar';
import { EmptySlot, OFF, TrayPiece } from './oasis/TrayPiece';
import type { TileKind } from './oasis/Tiles';

const PAD = space.xs;
const GAP = space['2xs'];
/** Room for the header, Suki's line and the gaps around the board and tray. */
const CHROME = 176;
/** A pause before handing over, so the last wave and message land first. */
const FINISH_MS = 900;

/**
 * Oasis Blocks: an original, calm block-placement puzzle. Drag pieces from the tray onto the
 * sand (or tap a piece, then a square); a full row or column washes away. Three new pieces come
 * when the tray is empty, and if nothing fits a breeze clears the oldest sand, so the round never
 * ends in a loss. It finishes when the round's lines are cleared, or after its three minutes.
 */
export default function OasisBlocksGame({ round, onFinish, onProgress }: GameProps<OasisRound>) {
  const s = t.breaks.oasis;
  const reduce = useReduceMotion();
  const boardRef = useAnimatedRef<View>();

  const [game, setGame] = useState<OasisState>(() => startState(round));
  const gameRef = useRef(game);
  const [selected, setSelected] = useState<number | null>(null);
  const [hover, setHover] = useState<{ slot: number; row: number; col: number } | null>(null);
  const [lifted, setLifted] = useState<number | null>(null);
  const [waves, setWaves] = useState<Wave[]>([]);
  const [settleStamp, setSettleStamp] = useState(0);
  const [message, setMessage] = useState<string>(s.intro);
  const [over, setOver] = useState(false);
  const [box, setBox] = useState({ w: 0, h: 0 });

  const finished = useRef(false);
  const finishRef = useRef(onFinish);
  finishRef.current = onFinish;
  const progressRef = useRef(onProgress);
  progressRef.current = onProgress;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const waveId = useRef(0);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (fn: () => void, ms: number) => {
    timers.current.push(setTimeout(fn, ms));
  };

  // ---------- layout ----------

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (Math.abs(width - box.w) > 0.5 || Math.abs(height - box.h) > 0.5) setBox({ w: width, h: height });
  };
  const size = round.size;
  // The tray holds pieces up to 4 wide and 3 tall at a share k of the board square.
  const trayK = 0.55;
  const innerW = box.w - space.md * 2;
  const innerH = box.h - space.sm;
  // Fit the height too, unless the space is unbounded or too short to matter (then width rules).
  const byHeight = innerH > CHROME + 200 ? (innerH - CHROME) / (1 + (3 * trayK) / size) : Infinity;
  const side = Math.max(0, Math.min(innerW, byHeight, 520));
  const geo = boardGeometry(side, size, PAD, GAP);
  const slotGap = space.sm;
  const slotW = (side - slotGap * (TRAY_SIZE - 1)) / TRAY_SIZE;
  const k = Math.min(trayK, Math.max(0.2, (slotW - space.md) / (4 * geo.pitch)));
  const slotH = 3 * geo.pitch * k + space.md;

  // ---------- finishing ----------

  const finish = useCallback((score: number, line: string) => {
    if (finished.current) return;
    finished.current = true;
    setOver(true);
    setSelected(null);
    setHover(null);
    setMessage(line);
    AccessibilityInfo.announceForAccessibility(line);
    haptic.done();
    later(() => finishRef.current({ completed: true, score }), FINISH_MS);
  }, []);

  const left = useCountdown(round.timeLimitS, !over, () => finish(oasisScore(gameRef.current.cleared, round.target), s.timeUp));

  // ---------- moves ----------

  const addWave = (mode: Wave['mode'], cells: Cell[], board: Board) => {
    if (reduce || !cells.length) return;
    const id = ++waveId.current;
    const kinds = cells.map(([r, c]) => ({ r, c, kind: kindOf(board, r, c) }));
    setWaves((w) => [...w, { id, mode, cells: kinds }]);
    later(() => setWaves((w) => w.filter((x) => x.id !== id)), waveMs(cells.length) + 400);
  };

  /** Plays a move. Returns false when the piece does not fit there. */
  const commit = (slot: number, row: number, col: number): boolean => {
    if (finished.current) return false;
    const before = gameRef.current;
    const res = playMove(before, round.pieces, slot, row, col);
    if (!res.ok) return false;
    gameRef.current = res.state;
    setGame(res.state);
    setSelected(null);
    setHover(null);
    setLifted(null);
    setSettleStamp(before.board.nextStamp);
    haptic.place();

    // The squares as they were just before washing away, for the wave.
    const placedBoard = place(before.board, pieceAt(round.pieces, before.tray[slot]!), row, col);
    const n = res.lines.rows.length + res.lines.cols.length;
    if (n) {
      addWave('wave', res.clearedCells, placedBoard);
      later(haptic.clear, reduce ? 0 : 120);
      setMessage(s.cleared(n));
      progressRef.current?.(oasisScore(res.state.cleared, round.target));
      AccessibilityInfo.announceForAccessibility(s.clearedAnnounce(n, res.state.cleared, round.target));
    }
    if (res.eased.length) {
      addWave('breeze', res.eased, clearLines(placedBoard, res.lines));
      setMessage(s.eased);
      AccessibilityInfo.announceForAccessibility(s.eased);
    } else if (!n && res.dealt) {
      setMessage(s.dealt);
    }
    if (res.state.cleared >= round.target) later(() => finish(1, s.done), reduce ? 0 : waveMs(res.clearedCells.length));
    return true;
  };

  const onSelect = (slot: number) => {
    if (over) return;
    haptic.pick();
    setSelected((cur) => (cur === slot ? null : slot));
    setMessage(selected === slot ? s.intro : s.selectedHelp);
  };

  const onCellPress = (row: number, col: number) => {
    if (selected == null || over) return;
    const index = game.tray[selected];
    if (index == null) return;
    const anchor = anchorCovering(game.board, pieceAt(round.pieces, index), row, col);
    if (!anchor || !commit(selected, anchor[0], anchor[1])) {
      haptic.soft();
      setMessage(s.noFit);
      AccessibilityInfo.announceForAccessibility(s.noFit);
    }
  };

  const onLift = (slot: number) => {
    haptic.pick();
    setLifted(slot);
    setSelected(null);
  };
  const onHover = (slot: number, row: number, col: number) => setHover(row === OFF ? null : { slot, row, col });
  const onDrop = (slot: number, row: number, col: number) => {
    setHover(null);
    setLifted(null);
    const ok = commit(slot, row, col);
    if (!ok) haptic.soft();
    return ok;
  };

  // ---------- preview ----------

  const ghost = useMemo<Ghost | null>(() => {
    if (!hover) return null;
    const index = game.tray[hover.slot];
    if (index == null) return null;
    const piece = pieceAt(round.pieces, index);
    const valid = canPlace(game.board, piece, hover.row, hover.col);
    const cells = piece
      .map(([dr, dc]) => [hover.row + dr, hover.col + dc] as Cell)
      .filter(([r, c]) => r >= 0 && c >= 0 && r < size && c < size);
    const clears = valid ? lineCells(size, fullLines(place(game.board, piece, hover.row, hover.col))) : [];
    return { cells, valid, clears };
  }, [hover, game, round.pieces, size]);

  const selectedPiece = selected != null && game.tray[selected] != null ? pieceAt(round.pieces, game.tray[selected]!) : null;

  return (
    <View style={styles.root} onLayout={onLayout}>
      <View style={[styles.header, { width: side }]}>
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={s.progressLabel}
          accessibilityValue={{ min: 0, max: round.target, now: game.cleared, text: s.progress(game.cleared, round.target) }}
        >
          <Text style={styles.progress}>{s.progress(Math.min(game.cleared, round.target), round.target)}</Text>
        </View>
        <View style={styles.timer}>
          <TimeBar limitS={round.timeLimitS} leftS={left} running={!over} reduceMotion={reduce} />
        </View>
      </View>

      {side > 0 ? (
        <>
          <OasisBoard
            boardRef={boardRef}
            board={game.board}
            geo={geo}
            ghost={ghost}
            waves={waves}
            settleStamp={settleStamp}
            selected={selectedPiece}
            disabled={over}
            reduceMotion={reduce}
            onCellPress={onCellPress}
          />

          <View style={[styles.suki, { width: side }]} accessibilityLiveRegion="polite">
            <MascotImage size={space.xl} pose="playful" variant="face" />
            <Text style={styles.message}>{message}</Text>
          </View>

          <View style={[styles.tray, { width: side, gap: slotGap }]}>
            {game.tray.map((index, slot) =>
              index == null ? (
                <EmptySlot key={`e${slot}`} width={slotW} height={slotH} />
              ) : (
                <View key={`p${index}`} style={{ zIndex: lifted === slot ? 2 : 1 }}>
                  <TrayPiece
                    slot={slot}
                    piece={pieceAt(round.pieces, index)}
                    k={k}
                    geo={geo}
                    boardRef={boardRef}
                    width={slotW}
                    height={slotH}
                    selected={selected === slot}
                    disabled={over}
                    reduceMotion={reduce}
                    onSelect={onSelect}
                    onLift={onLift}
                    onHover={onHover}
                    onDrop={onDrop}
                  />
                </View>
              )
            )}
          </View>
        </>
      ) : null}
    </View>
  );
}

function kindOf(board: Board, r: number, c: number): TileKind {
  const stamp = board.cells[r * board.size + c];
  return !stamp ? 'empty' : isSand(board, stamp) ? 'sand' : 'block';
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', gap: space.md, paddingHorizontal: space.md, paddingTop: space.sm },
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },
  progress: { fontFamily: font.display, fontSize: text.md, lineHeight: leading.md, color: color.ink, fontVariant: ['tabular-nums'] },
  timer: { flex: 1 },
  suki: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: space.xl },
  message: { flex: 1, fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.ink2 },
  tray: { flexDirection: 'row', justifyContent: 'space-between' },
});
