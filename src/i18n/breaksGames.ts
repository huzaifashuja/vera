/**
 * Strings for the two puzzle breaks, Oasis Blocks and Find Suki. Same rules as en.ts: sentence case,
 * no exclamation marks, no emoji, no em dashes, no joined-dot strings, never a "brain training" claim.
 */
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** A calm, coarse time left: never a ticking seconds count. */
const timeLeft = (s: number) => {
  if (s > 90) return `About ${Math.round(s / 60)} minutes left`;
  if (s > 45) return 'About a minute left';
  if (s > 15) return 'Under a minute left';
  return 'Nearly done';
};

export const breaksGames = {
  timer: {
    label: 'Time',
    left: timeLeft,
  },
  oasis: {
    title: 'Oasis Blocks',
    intro: 'Drag a block onto the sand. Fill a row or a column and it washes away.',
    introTap: 'Tap a block, then tap a spot on the board.',
    progress: (n: number, target: number) => `${n} of ${target} ${plural(target, 'line', 'lines')}`,
    progressLabel: 'Lines cleared',
    trayLabel: 'Blocks to place',
    piece: (cells: number, rows: number, cols: number) =>
      `Block of ${cells} ${plural(cells, 'square', 'squares')}, ${rows} tall and ${cols} wide`,
    pieceHint: 'Double tap to pick it up, then choose a spot on the board',
    pieceSelected: 'Picked up',
    selectedHelp: 'Now tap a spot on the board. Tap the block again to put it back.',
    emptySlot: 'Empty spot, new blocks come when all three are placed',
    cell: (row: number, col: number, state: 'empty' | 'sand' | 'block') =>
      `Row ${row}, column ${col}, ${state === 'empty' ? 'open' : state === 'sand' ? 'sand' : 'block'}`,
    cellPlaceHint: 'Double tap to place the block here',
    cellNoFit: 'The block does not fit here',
    noFit: 'That block does not fit there. Try another spot.',
    cleared: (n: number) => `${n} ${plural(n, 'line', 'lines')} washed away`,
    clearedAnnounce: (n: number, total: number, target: number) =>
      `${n} ${plural(n, 'line', 'lines')} cleared, ${total} of ${target}`,
    eased: 'Nothing fit, so a breeze moved some old sand away.',
    dealt: 'Three new blocks',
    done: 'All the lines are clear. Nicely done.',
    timeUp: 'That is the time. Thank you for taking the break.',
  },
  find: {
    title: 'Find Suki',
    intro: 'Suki is resting somewhere in the oasis. Look slowly and tap what you find.',
    listLabel: 'Things to find',
    progress: (n: number, total: number) => `${n} of ${total} found`,
    progressLabel: 'Found',
    sceneLabel: 'Desert oasis scene. Tap where you see something from the list.',
    items: {
      suki: 'Suki',
      palm: 'Little palm',
      star: 'Star',
      bird: 'Bird',
      lantern: 'Lantern',
      jar: 'Clay jar',
      shell: 'Shell',
      moon: 'Crescent moon',
    } as Record<string, string>,
    /** The same things inside a sentence. */
    itemRefs: {
      suki: 'Suki',
      palm: 'the little palm',
      star: 'the star',
      bird: 'the bird',
      lantern: 'the lantern',
      jar: 'the clay jar',
      shell: 'the shell',
      moon: 'the crescent moon',
    } as Record<string, string>,
    itemFallback: 'Something hidden',
    itemRefFallback: 'something hidden',
    chipFound: (name: string) => `${name}, found`,
    chipLeft: (name: string) => `${name}, not found yet`,
    itemButton: (name: string) => `${name}, hidden here`,
    itemButtonHint: 'Double tap to find it',
    found: (ref: string) => `You found ${ref}.`,
    foundSuki: 'You found Suki. Hello there.',
    foundAnnounce: (name: string, n: number, total: number) => `Found ${name}, ${n} of ${total}`,
    miss: 'Not quite. Take your time.',
    hint: (ref: string, v: 'upper' | 'middle' | 'lower', h: 'left' | 'middle' | 'right') => {
      const where = v === 'middle' && h === 'middle' ? 'the middle' : v === 'middle' ? `the ${h} side` : h === 'middle' ? `the ${v} middle` : `the ${v} ${h}`;
      return `Suki whispers: try ${where} for ${ref}.`;
    },
    done: 'You found everything. Enjoy the view a moment longer.',
    timeUp: 'That is the time. The oasis will be here next time.',
  },
} as const;
