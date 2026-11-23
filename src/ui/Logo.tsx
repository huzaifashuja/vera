import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import mark from '../../assets/brand/vera-mark.json';
import { color } from '../theme';

/**
 * The Vera mark: a forest ring of two swooshes holding four sage leaves around a coral dot, and the
 * VERA wordmark. Both are traced from the team's logo (assets/brand/vera-logo-source.png) into
 * assets/brand/vera-mark.json by scripts/make-brand.py, which also renders the launcher icon from
 * the same curves. Paths use the even-odd fill rule (letter counters are holes).
 */
const B = mark.bounds;
const C = mark.colors;
const W = mark.word.bounds;

/** Colours for light (linen, white) and dark (charcoal hero) surfaces. */
function inks(onNight: boolean) {
  return onNight
    ? { forest: color.onNight, sage: color.primaryGlow, coral: C.coral }
    : { forest: C.forest, sage: C.sage, coral: C.coral };
}

function MarkArt({ fill, onNight }: { fill: number; onNight: boolean }) {
  const s = fill / B.w;
  const tx = 50 - (B.x + B.w / 2) * s;
  const ty = 50 - (B.y + B.h / 2) * s;
  const ink = inks(onNight);
  return (
    <G transform={`translate(${tx} ${ty}) scale(${s})`}>
      {mark.shapes.map((sh) => (
        <Path key={sh.tone} d={sh.d} fillRule="evenodd" fill={sh.tone === 'forest' ? ink.forest : ink.sage} />
      ))}
      <Circle cx={mark.dot.cx} cy={mark.dot.cy} r={mark.dot.r} fill={ink.coral} />
    </G>
  );
}

type MarkProps = {
  size?: number;
  /** Draw the rounded tile behind the mark (as on the launcher). */
  tile?: boolean;
  /** Light ring for a dark surface. */
  onNight?: boolean;
};

/** The app icon. */
export function LogoMark({ size = 40, tile = false, onNight = false }: MarkProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityElementsHidden importantForAccessibility="no">
      {tile ? <Rect x={0} y={0} width={100} height={100} rx={24} fill={onNight ? color.night : color.paper} /> : null}
      <MarkArt fill={tile ? 80 : 96} onNight={onNight} />
    </Svg>
  );
}

/** The VERA wordmark, `height` tall (cap height), traced from the logo. */
export function Wordmark({ height = 24, onNight = false }: { height?: number; onNight?: boolean }) {
  const width = (height * W.w) / W.h;
  return (
    <Svg
      width={width}
      height={height}
      viewBox={`${W.x} ${W.y} ${W.w} ${W.h}`}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Path d={mark.word.d} fillRule="evenodd" fill={onNight ? color.onNight : C.forest} />
    </Svg>
  );
}

/** The tile plus the wordmark, in a row (headers). */
export function Logo({ size = 40, onNight = false }: { size?: number; onNight?: boolean }) {
  return (
    <View style={styles.row} accessible accessibilityRole="image" accessibilityLabel="Vera">
      <LogoMark size={size} tile onNight={onNight} />
      <Wordmark height={size * 0.42} onNight={onNight} />
    </View>
  );
}

/** The welcome lockup: the mark large, with VERA under it, as on the brand sheet. */
export function LogoLockup({ width = 180, onNight = false }: { width?: number; onNight?: boolean }) {
  return (
    <View style={styles.lockup} accessible accessibilityRole="image" accessibilityLabel="Vera">
      <LogoMark size={width} onNight={onNight} />
      <Wordmark height={width * 0.17} onNight={onNight} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  lockup: { alignItems: 'center', gap: 18 },
});
