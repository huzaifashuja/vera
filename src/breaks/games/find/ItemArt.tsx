import { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { color } from '../../../theme';

/** Outline width for every item, in art units: enough to read against any dune tone. */
const EDGE = 0.6;

/**
 * The things to find, drawn small in the palette so they sit inside the scene, each with a dark
 * outline (brassInk, roseInk, ink2 or nutritionInk) so it reads at 3:1 or more on the sand and the
 * sky. Each is centred on 0,0 in a box about 14 units across.
 */
export function ItemArt({ id }: { id: string }) {
  switch (id) {
    case 'suki':
      // Suki resting on the sand, facing right: one soft hump, folded legs, a curl on top.
      return (
        <G>
          {/* The neck drawn twice: a dark stroke under the light one gives it an outline. */}
          <Path d="M2.6 0.6 C3.6 -1 4.2 -2.6 4.8 -3.8" stroke={color.brassInk} strokeWidth={2.2 + EDGE * 2} strokeLinecap="round" fill="none" />
          <Path d="M-6.5 4 C-7 1 -5.5 -1.5 -3.2 -1.6 C-2.4 -4.6 0.6 -4.8 1.6 -2 C2.6 -1.4 3.6 -0.2 3.8 1.6 L3.8 4 Z" fill={color.brassGlow} stroke={color.brassInk} strokeWidth={EDGE} strokeLinejoin="round" />
          <Path d="M-6.5 4 C-6.2 2.6 -4.5 2.2 -2 2.4 L3.8 2.6 L3.8 4 Z" fill={color.brass} />
          <Path d="M2.6 0.6 C3.6 -1 4.2 -2.6 4.8 -3.8" stroke={color.brassGlow} strokeWidth={2.2} strokeLinecap="round" fill="none" />
          <Ellipse cx={5.8} cy={-4.4} rx={2.1} ry={1.45} fill={color.brassGlow} stroke={color.brassInk} strokeWidth={EDGE} />
          <Ellipse cx={7.4} cy={-4} rx={0.8} ry={0.7} fill={color.rose} />
          <Path d="M4.6 -5.6 L4.2 -6.9 L5.3 -6" fill={color.brassInk} />
          <Path d="M5.4 -5.8 C5.2 -7.2 6.6 -7.4 6.6 -6.3" stroke={color.brassInk} strokeWidth={EDGE} fill="none" strokeLinecap="round" />
          <Circle cx={6.3} cy={-4.7} r={0.4} fill={color.ink} />
          <Path d="M-6.5 4 L3.8 4" stroke={color.brassInk} strokeWidth={EDGE} />
        </G>
      );
    case 'palm':
      // A young palm: short trunk, three fronds.
      return (
        <G>
          <Ellipse cx={0} cy={6} rx={2.6} ry={0.7} fill={color.sandEdge} />
          <Path d="M0 6 C0.3 3 0.2 0.5 0 -2" stroke={color.ink2} strokeWidth={1.1} strokeLinecap="round" fill="none" />
          <Path d="M0 -2 C-2 -4.5 -4.6 -4.2 -6 -2.4" stroke={color.nutritionInk} strokeWidth={1.5} strokeLinecap="round" fill="none" />
          <Path d="M0 -2 C2 -4.6 4.6 -4.3 6 -2.6" stroke={color.nutritionInk} strokeWidth={1.5} strokeLinecap="round" fill="none" />
          <Path d="M0 -2 C-0.4 -4.5 0.6 -6 1.8 -6.6" stroke={color.nutritionInk} strokeWidth={1.4} strokeLinecap="round" fill="none" />
        </G>
      );
    case 'star':
      // An eight-pointed star, two squares turned against each other.
      return (
        <G>
          {/* Both squares outlined first, then both filled on top: only the star's outer edge shows. */}
          <Rect x={-3.6} y={-3.6} width={7.2} height={7.2} fill={color.brassInk} stroke={color.brassInk} strokeWidth={EDGE * 2} />
          <Rect x={-3.6} y={-3.6} width={7.2} height={7.2} fill={color.brassInk} stroke={color.brassInk} strokeWidth={EDGE * 2} transform="rotate(45)" />
          <Rect x={-3.6} y={-3.6} width={7.2} height={7.2} fill={color.brassGlow} />
          <Rect x={-3.6} y={-3.6} width={7.2} height={7.2} fill={color.brassGlow} transform="rotate(45)" />
          <Circle r={1.5} fill={color.brassInk} />
        </G>
      );
    case 'bird':
      // A bird gliding, two soft wing strokes.
      return (
        <G>
          <Path d="M-6 0.5 C-4.5 -2.5 -2 -2.6 0 0.4 C2 -2.6 4.5 -2.5 6 0.5" stroke={color.ink2} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </G>
      );
    case 'lantern':
      // A small brass lantern with a warm window.
      return (
        <G>
          <Circle cy={-6} r={1} stroke={color.brassInk} strokeWidth={EDGE} fill="none" />
          <Path d="M-2.6 -3.6 L0 -5.2 L2.6 -3.6 Z" fill={color.brassInk} />
          <Path d="M-2.4 -3.4 L2.4 -3.4 L3 3.6 L-3 3.6 Z" fill={color.brass} stroke={color.brassInk} strokeWidth={EDGE} strokeLinejoin="round" />
          <Path d="M-1.2 -2 L1.2 -2 L1.6 2.4 L-1.6 2.4 Z" fill={color.brassGlow} />
          <Rect x={-3.4} y={3.6} width={6.8} height={1.4} rx={0.5} fill={color.brassInk} />
        </G>
      );
    case 'jar':
      // A clay jar with two handles.
      return (
        <G>
          <Path d="M-1.6 -5 L1.6 -5 L1.4 -3.4 C4 -2.4 4.6 1 3 4 C2 5.6 -2 5.6 -3 4 C-4.6 1 -4 -2.4 -1.4 -3.4 Z" fill={color.rose} stroke={color.roseInk} strokeWidth={EDGE} strokeLinejoin="round" />
          <Path d="M-1.4 -3.4 C-3.4 -3.6 -3.6 -1 -2.6 -0.6 M1.4 -3.4 C3.4 -3.6 3.6 -1 2.6 -0.6" stroke={color.roseInk} strokeWidth={0.7} fill="none" />
          <Path d="M-3.4 0.6 C-1 1.4 1 1.4 3.4 0.6" stroke={color.roseSoft} strokeWidth={0.5} fill="none" />
          <Rect x={-2} y={-5.6} width={4} height={0.9} rx={0.4} fill={color.roseInk} />
        </G>
      );
    case 'shell':
      // A scallop shell with fine ridges.
      return (
        <G>
          <Path d="M0 4 L-5 -1 C-4 -4.6 4 -4.6 5 -1 Z" fill={color.rose} stroke={color.roseInk} strokeWidth={EDGE} strokeLinejoin="round" />
          <Path d="M0 4 L-2.6 -3.6 M0 4 L0 -4.2 M0 4 L2.6 -3.6" stroke={color.roseInk} strokeWidth={0.5} />
          <Path d="M-1.4 4 L1.4 4 L0.8 5 L-0.8 5 Z" fill={color.roseInk} />
        </G>
      );
    case 'moon':
      // A thin crescent moon.
      return <Path d="M1.5 -5.6 A5.8 5.8 0 1 0 1.5 5.6 A8 8 0 0 1 1.5 -5.6 Z" fill={color.brassGlow} stroke={color.brassInk} strokeWidth={EDGE} />;
    default:
      return <Circle r={3} fill={color.brassGlow} stroke={color.brassInk} strokeWidth={EDGE} />;
  }
}
