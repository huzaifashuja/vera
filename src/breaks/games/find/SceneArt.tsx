import { memo } from 'react';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { color } from '../../../theme';
import type { FindRound } from '../../engine';
import { ItemArt } from './ItemArt';
import { ART, dunePath, ITEM_R, ridgeLine, ridgeY, SCENE_H, SCENE_W } from './scene';

/** The three dune layers: base line and height of the tallest crest, far to near. */
const FAR = { base: 64, amp: 22 };
const MID = { base: 100, amp: 26 };
const NEAR = { base: 134, amp: 16 };

type Props = {
  round: FindRound;
  found: ReadonlySet<string>;
  /** Measured size in points: SVG layers never use percentages here. */
  width: number;
  height: number;
};

/**
 * The oasis, drawn from the round: a warm dusk sky, three dune layers from its profile (each
 * with fine contour lines), palms on the middle dune with a small pool, and the hidden things
 * on top in the dunes' tones with a dark outline, so each one stands out from the sand once you
 * look at it (3:1 or more). Found things get a thin brass ring.
 */
export const Scene = memo(function Scene({ round, found, width, height }: Props) {
  const far = round.dunes;
  // The nearer layers reuse the profile turned around and shifted, so all three differ.
  const mid = [...round.dunes].reverse();
  const near = round.dunes.map((_, i) => round.dunes[(i + 1) % round.dunes.length] * 0.8 + 0.1);
  const palms = round.palms.map((x) => Math.max(8, Math.min(92, x)));
  const pool = palms.length ? Math.max(18, Math.min(82, palms[0] + 7)) : null;

  return (
    <Svg width={width} height={height} viewBox={`0 0 ${SCENE_W} ${SCENE_H}`}>
      <Defs>
        <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color.roseSoft} />
          <Stop offset="0.45" stopColor={color.paper} />
        </LinearGradient>
        <LinearGradient id="near" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color.brassSoft} />
          <Stop offset="1" stopColor={color.paper3} />
        </LinearGradient>
      </Defs>

      <Rect x={0} y={0} width={SCENE_W} height={SCENE_H} fill="url(#sky)" />
      <Circle cx={74} cy={34} r={10} fill={color.brassGlow} opacity={0.28} />
      <Circle cx={74} cy={34} r={6} fill={color.brassGlow} opacity={0.35} />

      <Path d={dunePath(far, FAR.base, FAR.amp)} fill={color.roseSoft} />
      {[3, 7].map((dy) => (
        <Path key={`f${dy}`} d={ridgeLine(far, FAR.base, FAR.amp, dy, 6, 94)} stroke={color.surface} strokeWidth={0.35} fill="none" opacity={0.7} />
      ))}

      <Path d={dunePath(mid, MID.base, MID.amp)} fill={color.paper3} />
      {[4, 9, 15].map((dy) => (
        <Path key={`m${dy}`} d={ridgeLine(mid, MID.base, MID.amp, dy, 4, 96)} stroke={color.rule} strokeWidth={0.35} fill="none" />
      ))}

      {pool != null ? (
        <G>
          <Ellipse cx={pool} cy={ridgeY(mid, pool, MID.base, MID.amp) + 7} rx={11} ry={2.6} fill={color.sleepSoft} />
          <Path
            d={`M${pool - 6} ${ridgeY(mid, pool, MID.base, MID.amp) + 6.6} L${pool + 3} ${ridgeY(mid, pool, MID.base, MID.amp) + 6.6}`}
            stroke={color.surface}
            strokeWidth={0.4}
            strokeLinecap="round"
          />
        </G>
      ) : null}
      {palms.map((x, i) => (
        <Palm key={`p${i}`} x={x} y={ridgeY(mid, x, MID.base, MID.amp) + 3} tall={20 + (i % 2) * 5} lean={i % 2 ? -1 : 1} />
      ))}

      <Path d={dunePath(near, NEAR.base, NEAR.amp)} fill="url(#near)" />
      {[3, 7, 12].map((dy) => (
        <Path key={`n${dy}`} d={ridgeLine(near, NEAR.base, NEAR.amp, dy, 2, 98)} stroke={color.rule} strokeWidth={0.35} fill="none" />
      ))}

      {round.items.map((item) => {
        const isFound = found.has(item.id);
        const s = ART * item.scale;
        return (
          <G key={item.id} transform={`translate(${item.x} ${item.y})`}>
            <G transform={`scale(${s})`}>
              <ItemArt id={item.id} />
            </G>
            {isFound ? <Circle r={ITEM_R * item.scale + 1.6} stroke={color.brassInk} strokeWidth={0.8} fill="none" /> : null}
          </G>
        );
      })}
    </Svg>
  );
});

/** A date palm: a gently curved trunk with rings and a crown of drooping fronds. */
function Palm({ x, y, tall, lean }: { x: number; y: number; tall: number; lean: 1 | -1 }) {
  const tx = x + lean * 3;
  const ty = y - tall;
  const fronds = [
    [-9, 3],
    [-6, -2],
    [-1, -4],
    [5, -2.5],
    [9, 2.5],
  ];
  return (
    <G>
      <Path d={`M${x} ${y} Q${x + lean * 0.5} ${y - tall * 0.6} ${tx} ${ty}`} stroke={color.ink2} strokeWidth={1.3} strokeLinecap="round" fill="none" opacity={0.8} />
      {[0.25, 0.45, 0.65].map((f) => (
        <Path
          key={f}
          d={`M${x + lean * f * 2 - 0.7} ${y - tall * f} l1.4 -0.4`}
          stroke={color.paper3}
          strokeWidth={0.35}
        />
      ))}
      {fronds.map(([dx, dy], i) => (
        <Path
          key={i}
          d={`M${tx} ${ty} Q${tx + dx * 0.5} ${ty + dy - 3} ${tx + dx} ${ty + dy}`}
          stroke={color.nutrition}
          strokeWidth={1.5}
          strokeLinecap="round"
          fill="none"
        />
      ))}
    </G>
  );
}
