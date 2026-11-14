import { makeRound, type Piece } from '../engine';
import {
  anchorCovering,
  anyFits,
  canPlace,
  clearLines,
  easeBoard,
  firstFit,
  fullLines,
  isSand,
  lineCells,
  makeBoard,
  oasisScore,
  pieceAt,
  pieceBounds,
  place,
  playMove,
  startState,
  type Board,
  type Cell,
  type MoveResult,
} from '../games/oasis/logic';

const DOT: Piece = [[0, 0]];
const BAR2: Piece = [[0, 0], [0, 1]];
const BAR3: Piece = [[0, 0], [0, 1], [0, 2]];
const SQUARE: Piece = [[0, 0], [0, 1], [1, 0], [1, 1]];
const PLUS: Piece = [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]];

/** A board with every cell filled except the listed ones. */
function fullExcept(size: number, holes: Cell[]): Board {
  const all: Cell[] = [];
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) all.push([r, c]);
  const skip = new Set(holes.map(([r, c]) => `${r},${c}`));
  return makeBoard(size, all.filter(([r, c]) => !skip.has(`${r},${c}`)));
}

describe('board basics', () => {
  it('lays the sand in order and ignores repeats and stray cells', () => {
    const b = makeBoard(6, [[0, 0], [2, 3], [0, 0], [9, 9]]);
    expect(b.sandMax).toBe(2);
    expect(b.cells[0]).toBe(1);
    expect(b.cells[2 * 6 + 3]).toBe(2);
    expect(b.cells.filter(Boolean)).toHaveLength(2);
    expect(isSand(b, 1)).toBe(true);
    expect(isSand(b, 3)).toBe(false);
  });

  it('measures pieces', () => {
    expect(pieceBounds(BAR3)).toEqual({ rows: 1, cols: 3 });
    expect(pieceBounds(PLUS)).toEqual({ rows: 3, cols: 3 });
  });

  it('places only on empty cells inside the board', () => {
    const b = makeBoard(6, [[1, 1]]);
    expect(canPlace(b, SQUARE, 0, 0)).toBe(false);
    expect(canPlace(b, SQUARE, 0, 2)).toBe(true);
    expect(canPlace(b, BAR3, 0, 4)).toBe(false);
    expect(canPlace(b, DOT, -1, 0)).toBe(false);
    const placed = place(b, SQUARE, 0, 2);
    expect(placed.cells[2]).toBe(b.nextStamp);
    expect(placed.nextStamp).toBe(b.nextStamp + 1);
    expect(b.cells[2]).toBe(0); // the original board is untouched
  });
});

describe('lines', () => {
  it('finds full rows and columns and clears them together', () => {
    const b = fullExcept(6, [[2, 2]]);
    expect(fullLines(b)).toEqual({ rows: [0, 1, 3, 4, 5], cols: [0, 1, 3, 4, 5] });
    const one = makeBoard(6, [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0]]);
    const lines = fullLines(one);
    expect(lines).toEqual({ rows: [0], cols: [0] });
    const cells = lineCells(6, lines);
    expect(cells).toHaveLength(11); // the shared corner counts once
    expect(cells[0]).toEqual([0, 0]);
    expect(clearLines(one, lines).cells.every((c) => c === 0)).toBe(true);
  });
});

describe('fitting', () => {
  it('finds the first spot and knows when nothing fits', () => {
    const b = fullExcept(6, [[5, 4], [5, 5]]);
    expect(firstFit(b, BAR2)).toEqual([5, 4]);
    expect(firstFit(b, BAR3)).toBeNull();
    expect(anyFits(b, [BAR3, SQUARE])).toBe(false);
    expect(anyFits(b, [BAR3, BAR2])).toBe(true);
  });

  it('finds a spot covering a tapped cell, even for pieces with an open top-left', () => {
    const b = makeBoard(6, []);
    expect(anchorCovering(b, BAR3, 2, 2)).toEqual([2, 2]);
    expect(anchorCovering(b, BAR3, 2, 5)).toEqual([2, 3]);
    expect(anchorCovering(b, PLUS, 0, 1)).toEqual([0, 0]);
    expect(anchorCovering(fullExcept(6, [[3, 3]]), BAR2, 3, 3)).toBeNull();
  });

  it('eases a stuck board by freeing the oldest cells first', () => {
    const b = fullExcept(6, [[5, 5]]);
    const { board, freed } = easeBoard(b, [BAR2]);
    expect(freed[0]).toEqual([0, 0]);
    expect(anyFits(board, [BAR2])).toBe(true);
    // Nothing to do when a piece already fits.
    expect(easeBoard(board, [BAR2]).freed).toEqual([]);
  });
});

describe('a round', () => {
  const round = makeRound('oasis_blocks', 5, 42, { hour: 12, history: [] });
  if (round.kind !== 'oasis_blocks') throw new Error('wrong round');

  it('starts with the sand and three pieces', () => {
    const s = startState(round);
    expect(s.tray).toEqual([0, 1, 2]);
    expect(s.next).toBe(3);
    expect(s.cleared).toBe(0);
    expect(s.board.cells.filter(Boolean).length).toBeGreaterThan(0);
  });

  it('rejects a move that does not fit and deals after the third piece', () => {
    const pieces: Piece[] = [DOT, DOT, DOT, BAR2, BAR2, BAR2];
    let s = startState({ size: 6, prefilled: [[0, 0]], pieces });
    expect(playMove(s, pieces, 0, 0, 0).ok).toBe(false);
    const spots: Cell[] = [[1, 1], [2, 2], [3, 3]];
    let res: MoveResult = { ok: false, state: s };
    for (let k = 0; k < 3; k++) {
      res = playMove(s, pieces, k, ...spots[k]);
      expect(res.ok).toBe(true);
      s = res.state;
    }
    expect(res.ok && res.dealt).toBe(true);
    expect(s.tray).toEqual([3, 4, 5]);
    expect(playMove(s, pieces, 0, 5, 5).ok).toBe(false); // a bar off the edge
  });

  it('counts cleared lines', () => {
    const pieces: Piece[] = [BAR3, DOT, DOT];
    const s = startState({ size: 6, prefilled: [[0, 0], [0, 1], [0, 2]], pieces });
    const res = playMove(s, pieces, 0, 0, 3);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.lines).toEqual({ rows: [0], cols: [] });
    expect(res.clearedCells).toHaveLength(6);
    expect(res.state.cleared).toBe(1);
    expect(res.state.board.cells.every((c) => c === 0)).toBe(true);
  });

  it('never ends stuck: it eases the board when nothing in the tray fits', () => {
    const pieces: Piece[] = [DOT, SQUARE, SQUARE];
    // Two scattered holes per row and column: after the dot no line is full and no square fits.
    const holes = Array.from({ length: 6 }, (_, i) => [[i, i], [i, (i + 3) % 6]] as Cell[]).flat();
    const s = { ...startState({ size: 6, prefilled: [], pieces }), board: fullExcept(6, holes) };
    const res = playMove(s, pieces, 0, 0, 0);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.lines).toEqual({ rows: [], cols: [] });
    expect(res.eased[0]).toEqual([0, 1]); // the oldest sand goes first
    expect(res.eased.length).toBeGreaterThan(0);
    expect(anyFits(res.state.board, [SQUARE])).toBe(true);
  });

  it('repeats the piece list in a long round and scores against the target', () => {
    expect(pieceAt([DOT, BAR2], 3)).toBe(BAR2);
    expect(oasisScore(2, 4)).toBe(0.5);
    expect(oasisScore(9, 4)).toBe(1);
  });
});
