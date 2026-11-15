import Animated, { FadeIn } from 'react-native-reanimated';

import type { BreakId } from '../../breaks/catalog';
import { useApp } from '../../state/AppState';
import { navigationRef } from '../../navigation/types';
import { dayKey } from '../../streak/dayKey';
import { dur } from '../../theme';
import { useReduceMotion } from '../../ui/useReduceMotion';
import { breakVerse } from '../pick';
import { VerseCard } from './VerseCard';

/** Games after which the calm verse may show. */
const CALM_GAMES: readonly BreakId[] = ['breathe', 'stretch'];

/** Whether the calm verse shows after this game: Breathe or Stretch, and only for users who chose verses. */
export function hasBreakVerse(game: BreakId, faithVerse: boolean): boolean {
  return faithVerse && CALM_GAMES.includes(game);
}

/**
 * A small calm verse after Breathe with Suki or the stretch break, only when the user chose verses.
 * It sits at the top of the result, right under Suki's line, and fades in before the result card.
 */
export function BreakVerse({ game }: { game: BreakId }) {
  const { settings } = useApp();
  const reduce = useReduceMotion();
  if (!hasBreakVerse(game, settings.faithVerse)) return null;
  const verse = breakVerse(dayKey(new Date()));
  return (
    <Animated.View entering={reduce ? undefined : FadeIn.delay(dur.short).duration(dur.long)}>
      <VerseCard verse={verse} variant="break" onPress={() => navigationRef.navigate('Verse', { key: verse.key })} />
    </Animated.View>
  );
}
