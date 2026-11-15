import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import mark from '../../assets/brand/sukoon-mark.json';
import { color, font } from '../theme';

/**
 * The Sukoon mark: a dark swoosh holding rose flame leaves and a bronze sphere, from the team's
 * logo (assets/brand/sukoon-logo.svg, turned into assets/brand/sukoon-mark.json by
 * scripts/make-mark.mjs). Same art as the launcher icon from scripts/make-brand.mjs.
 */
const B = mark.bounds;
const C = mark.colors;

let uid = 0;

function MarkArt({ fill, ink }: { fill: number; ink?: string }) {
  const id = `mk${(uid = (uid + 1) % 100000)}`;
  const s = fill / B.w;
  const tx = 50 - (B.x + B.w / 2) * s;
  const ty = 50 - (B.y + B.h / 2) * s;
  const dark = ink ?? C.dark;
  return (
    <G transform={`translate(${tx} ${ty}) scale(${s})`}>
      <Defs>
        <RadialGradient id={id} cx="38%" cy="32%" r="75%">
          <Stop offset="0" stopColor={C.sphereLight} />
          <Stop offset="1" stopColor={C.sphereDark} />
        </RadialGradient>
      </Defs>
      {/* In order: the trace stacks shapes, so a later one may lie on top of an earlier one. */}
      {mark.shapes.map((sh, i) => (
        <Path key={i} d={sh.d} fill={sh.tone === 'dark' ? dark : C.rose} />
      ))}
      <Circle cx={mark.sphere.cx} cy={mark.sphere.cy} r={mark.sphere.r} fill={`url(#${id})`} />
    </G>
  );
}

type MarkProps = {
  size?: number;
  /** Draw the rounded sand tile behind the mark (as on the launcher). */
  tile?: boolean;
  /** Sand strokes for a dark surface. */
  onNight?: boolean;
};

/** The app icon. */
export function LogoMark({ size = 40, tile = false, onNight = false }: MarkProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityElementsHidden importantForAccessibility="no">
      {tile ? <Rect x={0} y={0} width={100} height={100} rx={24} fill={onNight ? color.night : color.paper} /> : null}
      <MarkArt fill={tile ? 80 : 96} ink={onNight ? color.paper : undefined} />
    </Svg>
  );
}

/** The tile plus the "sukoon" wordmark in Fraunces. */
export function Logo({ size = 40, onNight = false }: { size?: number; onNight?: boolean }) {
  return (
    <View style={styles.row} accessible accessibilityRole="image" accessibilityLabel="Sukoon">
      <LogoMark size={size} tile onNight={onNight} />
      <Text
        style={[
          styles.word,
          { fontSize: size * 0.72, lineHeight: size * 0.9, color: onNight ? color.onNight : color.ink },
        ]}
      >
        sukoon
      </Text>
    </View>
  );
}

/** The welcome lockup: the mark large, with "sukoon" under it. */
export function LogoLockup({ width = 180, onNight = false }: { width?: number; onNight?: boolean }) {
  return (
    <View style={styles.lockup} accessible accessibilityRole="image" accessibilityLabel="Sukoon">
      <LogoMark size={width} onNight={onNight} />
      <Text style={[styles.latin, { color: onNight ? color.onNight : color.ink }]}>sukoon</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  word: { fontFamily: font.display, letterSpacing: -0.5 },
  lockup: { alignItems: 'center', gap: 12 },
  latin: { fontFamily: font.display, fontSize: 40, lineHeight: 46, letterSpacing: -0.5 },
});
