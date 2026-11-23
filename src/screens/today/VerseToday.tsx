import { useEffect, useState } from 'react';

import { todayVerse } from '../../faith/today';
import { VerseCard } from '../../faith/ui/VerseCard';
import type { Verse } from '../../faith/verses';
import { navigationRef } from '../../navigation/types';
import { useApp } from '../../state/AppState';
import { dayKey } from '../../streak/dayKey';
import { Reveal } from '../../ui/Atmosphere';

/**
 * The opt-in daily verse under Lumi's message. Renders nothing unless the user chose it.
 * The theme follows the user's own data (src/faith/pick.ts); the first pick of the day is kept.
 */
export function VerseToday({
  revealIndex,
  streakPaused,
  brainrotHigh,
  dayComplete,
}: {
  /** Position in Today's staggered reveal. */
  revealIndex: number;
  streakPaused: boolean;
  brainrotHigh: boolean;
  dayComplete: boolean;
}) {
  const { settings } = useApp();
  const on = settings.faithVerse;
  const sleepGoal = settings.goals.includes('sleep');
  const [verse, setVerse] = useState<Verse | null>(null);

  useEffect(() => {
    if (!on) {
      setVerse(null);
      return;
    }
    let live = true;
    const now = new Date();
    todayVerse({ day: dayKey(now), hour: now.getHours(), brainrotHigh, sleepGoal, streakBroken: streakPaused, dayComplete })
      .then((v) => live && setVerse(v))
      .catch(() => live && setVerse(null));
    return () => {
      live = false;
    };
  }, [on, sleepGoal, streakPaused, brainrotHigh, dayComplete]);

  // Null (not an empty wrapper) when off, so Today's spacing is unchanged.
  if (!on || !verse) return null;
  return (
    <Reveal index={revealIndex}>
      <VerseCard verse={verse} onPress={() => navigationRef.navigate('Verse', { key: verse.key })} />
    </Reveal>
  );
}
