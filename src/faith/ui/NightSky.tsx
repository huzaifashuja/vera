import { memo } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { color } from '../../theme';
import { daySeed } from '../pick';

/** A small seeded random generator, so a verse always gets the same sky. */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

const STARS = 70;

/**
 * The verse screen's background: a Deep Charcoal night sky with faint stars, soft forest light rising
 * from the horizon, a little coral low on one side, and dune ridges with fine forest contour lines.
 * The app's own night palette, drawn at the measured size (percent sizes render wrong here).
 */
export const NightSky = memo(function NightSky({ width, height, seed }: { width: number; height: number; seed: string }) {
  const r = rng(daySeed(seed));
  const horizon = height * 0.8;
  const stars = Array.from({ length: STARS }, () => ({
    x: r() * width,
    y: r() * horizon * 0.85,
    rad: 0.5 + r() * 1.1,
    o: 0.18 + r() * 0.55,
  }));
  const ridge = (base: number, a: number, b: number) =>
    `M0 ${base} C ${width * 0.22} ${base - a}, ${width * 0.45} ${base + b}, ${width * 0.68} ${base - a * 0.4} S ${width * 0.92} ${base - b}, ${width} ${base - a * 0.6}`;
  const far = ridge(horizon, 26, 14);
  const near = ridge(horizon + height * 0.09, 18, 22);
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height} pointerEvents="none">
      <Defs>
        <LinearGradient id="vsSky" x1={0} y1={0} x2={0} y2={height} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={color.night} />
          <Stop offset="0.75" stopColor={color.night2} />
          <Stop offset="1" stopColor={color.night} />
        </LinearGradient>
        <RadialGradient
          id="vsGlow"
          cx={width * 0.55}
          cy={horizon}
          rx={width * 0.9}
          ry={height * 0.38}
          gradientUnits="userSpaceOnUse"
        >
          <Stop offset="0" stopColor={color.primaryGlow} stopOpacity={0.42} />
          <Stop offset="0.5" stopColor={color.primary} stopOpacity={0.14} />
          <Stop offset="1" stopColor={color.primary} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="vsRose" cx={0} cy={horizon} rx={width * 0.7} ry={height * 0.3} gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={color.accent} stopOpacity={0.28} />
          <Stop offset="1" stopColor={color.accent} stopOpacity={0} />
        </RadialGradient>
      </Defs>

      <Rect width={width} height={height} fill="url(#vsSky)" />
      <Rect width={width} height={height} fill="url(#vsGlow)" />
      <Rect width={width} height={height} fill="url(#vsRose)" />

      <G fill={color.onNight}>
        {stars.map((s, i) => (
          <Circle key={i} cx={s.x} cy={s.y} r={s.rad} opacity={s.o} />
        ))}
      </G>

      <Path d={`${far} L${width} ${height} L0 ${height} Z`} fill={color.night2} />
      <Path d={far} stroke={color.primaryGlow} strokeWidth={1} opacity={0.35} fill="none" />
      <Path d={`${near} L${width} ${height} L0 ${height} Z`} fill={color.night} />
      <G fill="none" stroke={color.primaryGlow} strokeWidth={1} strokeLinecap="round">
        <Path d={near} opacity={0.28} />
        <Path d={ridge(horizon + height * 0.12, 16, 20)} opacity={0.14} />
        <Path d={ridge(horizon + height * 0.15, 14, 18)} opacity={0.08} />
      </G>
    </Svg>
  );
});
