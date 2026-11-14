import AccessibilityReader, { type DailyAggregate, type SessionStatus } from '../../modules/accessibility-reader';
import { rotMinutes } from './brainrot';

/** Today's brainrot level in plain counts: videos, minutes, and the open session. */
export type BrainrotToday = {
  /** Brainrot or AI-made videos today, each counted once. */
  videos: number;
  /** All counted videos today. */
  allVideos: number;
  minutes: number;
  session: SessionStatus;
};

const NO_SESSION: SessionStatus = { active: false, brainrotMinutes: 0, sessionMinutes: 0, lastVideoAt: 0 };

export function brainrotFromAggregate(agg: DailyAggregate | undefined, session: SessionStatus | null): BrainrotToday {
  return {
    videos: agg?.flags?.rot?.reels ?? 0,
    allVideos: agg?.reels ?? 0,
    minutes: Math.round(rotMinutes(agg)),
    session: session ?? NO_SESSION,
  };
}

/** Reads today's aggregate and the live session from the native module. */
export async function loadBrainrotToday(today: string): Promise<BrainrotToday> {
  const [aggs, session] = await Promise.all([
    AccessibilityReader.getDailyAggregates(today, today).catch(() => [] as DailyAggregate[]),
    AccessibilityReader.getSessionStatus().catch(() => null),
  ]);
  return brainrotFromAggregate(aggs.find((a) => a.day === today), session);
}
