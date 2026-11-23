import { Blocks, PersonStanding, ScanEye, Wind, type LucideIcon } from 'lucide-react-native';

import { color } from '../../theme';
import type { BreakId } from '../catalog';

/** Icon and tint for each break, for the hub card, its rows and the play header. */
export const BREAK_VISUAL: Record<BreakId, { icon: LucideIcon; fg: string; bg: string }> = {
  oasis_blocks: { icon: Blocks, fg: color.screen, bg: color.screenSoft },
  breathe: { icon: Wind, fg: color.sleep, bg: color.sleepSoft },
  stretch: { icon: PersonStanding, fg: color.primaryInk, bg: color.movementSoft },
  find_suki: { icon: ScanEye, fg: color.nutrition, bg: color.nutritionSoft },
};
