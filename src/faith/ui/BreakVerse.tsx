import type { BreakId } from '../../breaks/catalog';
import { useApp } from '../../state/AppState';
import { dayKey } from '../../streak/dayKey';
import { breakVerse } from '../pick';
import { VerseCard } from './VerseCard';

/** Games after which the calm verse may show. */
const CALM_GAMES: readonly BreakId[] = ['breathe', 'stretch'];

/** A small calm verse after Breathe with Suki or the stretch break, only when the user chose verses. */
export function BreakVerse({ game }: { game: BreakId }) {
  const { settings } = useApp();
  if (!settings.faithVerse || !CALM_GAMES.includes(game)) return null;
  return <VerseCard verse={breakVerse(dayKey(new Date()))} variant="break" />;
}
