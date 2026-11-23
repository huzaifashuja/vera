import { View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { color } from '../../theme';

/**
 * A simple line figure for each stretch (100 x 100 frame): the body in oud, the movement cue
 * (arrows, circles, a line of sight) in forest. Unknown ids fall back to standing tall.
 */
type Pose = { head: [number, number]; body: string; cue?: string; dashed?: string; floor?: boolean };

const LEGS = 'M50 58 L43 90 M50 58 L57 90';
const ARMS_DOWN = 'M50 32 L39 54 M50 32 L61 54';
const STAND: Pose = { head: [50, 18], body: `M50 26 L50 58 ${LEGS} ${ARMS_DOWN}`, floor: true };

const POSES: Record<string, Pose> = {
  neck_tilt: {
    head: [43, 20],
    body: `M50 30 L50 58 ${LEGS} ${ARMS_DOWN}`,
    cue: 'M60 10 Q 54 3 45 5 M45 5 L49 2 M45 5 L48 9',
    floor: true,
  },
  shoulder_roll: {
    head: [50, 18],
    body: `M50 26 L50 58 ${LEGS} ${ARMS_DOWN}`,
    cue: 'M33 32 A6 6 0 1 1 39 38 M33 32 L31 36 M33 32 L37 33 M67 32 A6 6 0 1 0 61 38 M67 32 L69 36 M67 32 L63 33',
    floor: true,
  },
  chest_open: {
    head: [50, 18],
    body: `M50 26 L50 58 ${LEGS} M50 32 L32 40 L30 52 M50 32 L68 40 L70 52`,
    cue: 'M46 44 L38 44 M38 44 L41 41 M38 44 L41 47 M54 44 L62 44 M62 44 L59 41 M62 44 L59 47',
    floor: true,
  },
  wrist_circles: {
    head: [50, 18],
    body: `M50 26 L50 58 ${LEGS} M50 32 L36 46 L32 36 M50 32 L64 46 L68 36`,
    cue: 'M27 33 A5 5 0 1 1 32 38 M73 33 A5 5 0 1 0 68 38',
    floor: true,
  },
  reach_up: {
    head: [50, 20],
    body: `M50 28 L50 58 ${LEGS} M47 31 L41 5 M53 31 L59 5`,
    cue: 'M80 44 L80 18 M80 18 L76 23 M80 18 L84 23',
    floor: true,
  },
  side_bend: {
    head: [39, 21],
    body: `M50 58 Q 50 40 42 29 ${LEGS} M45 33 Q 56 12 38 6 M45 33 L40 52`,
    cue: 'M74 26 Q 72 12 60 8 M60 8 L64 6 M60 8 L63 12',
    floor: true,
  },
  seated_twist: {
    head: [46, 20],
    body: 'M46 28 L46 58 M46 58 L70 58 L70 86 M46 34 L32 44 M46 34 L60 46 M34 62 L76 62 M36 62 L36 90 M74 62 L74 90 M34 62 L34 34',
    cue: 'M30 26 Q 46 36 62 26 M62 26 L57 25 M62 26 L60 30',
  },
  calf_raise: {
    head: [50, 14],
    body: 'M50 22 L50 54 M50 54 L44 82 L42 90 M50 54 L56 82 L58 90 M50 28 L39 50 M50 28 L61 50',
    cue: 'M76 78 L76 56 M76 56 L72 61 M76 56 L80 61',
    floor: true,
  },
  far_focus: {
    head: [28, 30],
    body: 'M28 38 L28 66 M28 66 L23 90 M28 66 L33 90 M28 44 L20 62 M28 44 L36 62',
    dashed: 'M36 28 L80 28',
    cue: 'M80 62 L86 52 L92 62 Z M88 28 m-4 0 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0',
    floor: true,
  },
  forward_fold: {
    head: [33, 78],
    body: 'M54 56 L50 90 M54 56 L58 90 M54 56 Q 44 56 37 70 M42 62 L38 88 M44 60 L42 88',
    cue: 'M74 44 L74 70 M74 70 L70 65 M74 70 L78 65',
    floor: true,
  },
};

export function StretchFigure({ id, size = 168 }: { id: string; size?: number }) {
  const pose = POSES[id] ?? STAND;
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color.primarySoft, alignItems: 'center', justifyContent: 'center' }}
    >
      <Svg width={size * 0.78} height={size * 0.78} viewBox="0 0 100 100">
        {pose.floor ? <Path d="M24 92 L76 92" stroke={color.rule} strokeWidth={2} strokeLinecap="round" /> : null}
        <G fill="none" stroke={color.ink2} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round">
          <Path d={pose.body} />
          <Circle cx={pose.head[0]} cy={pose.head[1]} r={7} fill={color.ink2} />
        </G>
        {pose.dashed ? (
          <Path d={pose.dashed} fill="none" stroke={color.primaryInk} strokeWidth={2.5} strokeDasharray="4 4" strokeLinecap="round" />
        ) : null}
        {pose.cue ? (
          <Path d={pose.cue} fill="none" stroke={color.primaryInk} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
        ) : null}
      </Svg>
    </View>
  );
}
