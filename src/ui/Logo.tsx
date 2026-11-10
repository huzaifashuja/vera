import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import brand from '../../assets/brand/sukoon-word.json';
import { color, font } from '../theme';

/**
 * The Sukoon logo: the word سكون in brown (Reem Kufi Fun outlines, so no font file is needed),
 * a brass ring above it (the sukūn mark, the small circle Arabic writes for "stillness") and a
 * rose curve below. Same art as the launcher icon from scripts/make-brand.mjs.
 */
const I = brand.icon;
const WORD_TRANSFORM = `translate(${I.wordX} ${I.wordBaseline}) scale(${I.wordScale}) translate(${-brand.origin.x} ${-brand.origin.y})`;

function Art({ ink }: { ink: string }) {
  return (
    <>
      <Circle cx={I.ring.cx} cy={I.ring.cy} r={I.ring.r} fill="none" stroke={color.brass} strokeWidth={I.ring.stroke} />
      <Path transform={WORD_TRANSFORM} fill={ink} d={brand.d} />
      <Path d={I.smile.d} fill="none" stroke={color.rose} strokeWidth={I.smile.stroke} strokeLinecap="round" />
    </>
  );
}

type MarkProps = {
  size?: number;
  /** Draw the rounded tile behind the art (as on the launcher). */
  tile?: boolean;
  /** Sand letters for a dark surface. */
  onNight?: boolean;
};

/** The app icon. */
export function LogoMark({ size = 40, tile = false, onNight = false }: MarkProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" accessibilityElementsHidden importantForAccessibility="no">
      {tile ? <Rect x={0} y={0} width={100} height={100} rx={24} fill={onNight ? color.night : color.paper} /> : null}
      <G>
        <Art ink={onNight ? color.paper : color.ink} />
      </G>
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

/** The welcome lockup: the icon art large, with "sukoon" in Latin letters under it. */
export function LogoLockup({ width = 200, onNight = false }: { width?: number; onNight?: boolean }) {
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
  lockup: { alignItems: 'center', gap: 0 },
  latin: { fontFamily: font.display, fontSize: 34, lineHeight: 40, letterSpacing: -0.5, marginTop: -8 },
});
