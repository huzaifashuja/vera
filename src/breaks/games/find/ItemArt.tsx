import { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';

import { color } from '../../../theme';

/** Outline width for every item, in art units: enough to read against any dune tone. */
const EDGE = 0.6;

/**
 * The things to find, drawn small in the palette so they sit inside the scene, each with a dark
 * outline (primaryInk, accentInk, ink2 or nutritionInk) so it reads at 3:1 or more on the sand and the
 * sky. Each is centred on 0,0 in a box about 14 units across.
 */
export function ItemArt({ id }: { id: string }) {
  switch (id) {
    case 'suki':
      // Lumi sitting, facing out, with the ringed tail curled up on the left. (The id stays 'suki'
      // so saved break history keeps matching.)
      return (
        <G>
          {/* Tail: a dark stroke under a coral one with gaps, so the gaps read as the dark rings. */}
          <Path d="M-2.4 3 C-6.4 3.4 -7.2 -0.8 -4.9 -3.3" stroke={color.accentInk} strokeWidth={2.6 + EDGE * 2} strokeLinecap="round" fill="none" />
          <Path d="M-2.4 3 C-6.4 3.4 -7.2 -0.8 -4.9 -3.3" stroke={color.accent} strokeWidth={2.6} strokeDasharray="1.5 0.8" fill="none" />
          <Ellipse cx={0.2} cy={1.8} rx={3.4} ry={2.7} fill={color.accent} stroke={color.accentInk} strokeWidth={EDGE} />
          <Path d="M-2.2 3.2 C-1.2 4.4 1.6 4.4 2.6 3.2 L2.2 4.4 L-1.8 4.4 Z" fill={color.accentInk} />
          {/* Ears, then the head over them. */}
          <Path d="M1.2 -3.4 L1.4 -6.2 L3.2 -4.6 Z" fill={color.accent} stroke={color.accentInk} strokeWidth={EDGE} strokeLinejoin="round" />
          <Path d="M4.8 -4.6 L6.6 -6.2 L6.8 -3.4 Z" fill={color.accent} stroke={color.accentInk} strokeWidth={EDGE} strokeLinejoin="round" />
          <Path d="M1.7 -4.2 L1.8 -5.4 L2.6 -4.7 Z" fill={color.onPrimary} />
          <Path d="M5.4 -4.7 L6.2 -5.4 L6.3 -4.2 Z" fill={color.onPrimary} />
          <Circle cx={4} cy={-2.2} r={2.8} fill={color.accent} stroke={color.accentInk} strokeWidth={EDGE} />
          {/* The white mask: cheeks, muzzle and the marks over the eyes. */}
          <Ellipse cx={2.4} cy={-1.1} rx={1.1} ry={0.9} fill={color.onPrimary} />
          <Ellipse cx={5.6} cy={-1.1} rx={1.1} ry={0.9} fill={color.onPrimary} />
          <Ellipse cx={4} cy={-0.9} rx={1} ry={0.8} fill={color.onPrimary} />
          <Ellipse cx={3} cy={-3.4} rx={0.5} ry={0.3} fill={color.onPrimary} />
          <Ellipse cx={5} cy={-3.4} rx={0.5} ry={0.3} fill={color.onPrimary} />
          <Circle cx={3.1} cy={-2.5} r={0.42} fill={color.ink} />
          <Circle cx={4.9} cy={-2.5} r={0.42} fill={color.ink} />
          <Ellipse cx={4} cy={-1.3} rx={0.45} ry={0.32} fill={color.ink} />
        </G>
      );
    case 'palm':
      // A little fir (the id is still 'palm' for saved rounds): a short trunk and three tiers.
      return (
        <G>
          <Ellipse cx={0} cy={6} rx={2.6} ry={0.7} fill={color.sandEdge} />
          <Path d="M0 6 L0 3.4" stroke={color.ink2} strokeWidth={1.2} strokeLinecap="round" />
          <Path d="M0 -6.6 L-2.6 -2.4 L-1.4 -2.4 L-3.8 1 L-2.2 1 L-4.8 4 L4.8 4 L2.2 1 L3.8 1 L1.4 -2.4 L2.6 -2.4 Z" fill={color.sage} stroke={color.primaryInk} strokeWidth={EDGE} strokeLinejoin="round" />
        </G>
      );
    case 'star':
      // An eight-pointed star, two squares turned against each other.
      return (
        <G>
          {/* Both squares outlined first, then both filled on top: only the star's outer edge shows. */}
          <Rect x={-3.6} y={-3.6} width={7.2} height={7.2} fill={color.primaryInk} stroke={color.primaryInk} strokeWidth={EDGE * 2} />
          <Rect x={-3.6} y={-3.6} width={7.2} height={7.2} fill={color.primaryInk} stroke={color.primaryInk} strokeWidth={EDGE * 2} transform="rotate(45)" />
          <Rect x={-3.6} y={-3.6} width={7.2} height={7.2} fill={color.primaryGlow} />
          <Rect x={-3.6} y={-3.6} width={7.2} height={7.2} fill={color.primaryGlow} transform="rotate(45)" />
          <Circle r={1.5} fill={color.primaryInk} />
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
      // A small forest lantern with a warm window.
      return (
        <G>
          <Circle cy={-6} r={1} stroke={color.primaryInk} strokeWidth={EDGE} fill="none" />
          <Path d="M-2.6 -3.6 L0 -5.2 L2.6 -3.6 Z" fill={color.primaryInk} />
          <Path d="M-2.4 -3.4 L2.4 -3.4 L3 3.6 L-3 3.6 Z" fill={color.primary} stroke={color.primaryInk} strokeWidth={EDGE} strokeLinejoin="round" />
          <Path d="M-1.2 -2 L1.2 -2 L1.6 2.4 L-1.6 2.4 Z" fill={color.primaryGlow} />
          <Rect x={-3.4} y={3.6} width={6.8} height={1.4} rx={0.5} fill={color.primaryInk} />
        </G>
      );
    case 'jar':
      // A clay jar with two handles.
      return (
        <G>
          <Path d="M-1.6 -5 L1.6 -5 L1.4 -3.4 C4 -2.4 4.6 1 3 4 C2 5.6 -2 5.6 -3 4 C-4.6 1 -4 -2.4 -1.4 -3.4 Z" fill={color.accent} stroke={color.accentInk} strokeWidth={EDGE} strokeLinejoin="round" />
          <Path d="M-1.4 -3.4 C-3.4 -3.6 -3.6 -1 -2.6 -0.6 M1.4 -3.4 C3.4 -3.6 3.6 -1 2.6 -0.6" stroke={color.accentInk} strokeWidth={0.7} fill="none" />
          <Path d="M-3.4 0.6 C-1 1.4 1 1.4 3.4 0.6" stroke={color.accentSoft} strokeWidth={0.5} fill="none" />
          <Rect x={-2} y={-5.6} width={4} height={0.9} rx={0.4} fill={color.accentInk} />
        </G>
      );
    case 'shell':
      // A scallop shell with fine ridges.
      return (
        <G>
          <Path d="M0 4 L-5 -1 C-4 -4.6 4 -4.6 5 -1 Z" fill={color.accent} stroke={color.accentInk} strokeWidth={EDGE} strokeLinejoin="round" />
          <Path d="M0 4 L-2.6 -3.6 M0 4 L0 -4.2 M0 4 L2.6 -3.6" stroke={color.accentInk} strokeWidth={0.5} />
          <Path d="M-1.4 4 L1.4 4 L0.8 5 L-0.8 5 Z" fill={color.accentInk} />
        </G>
      );
    case 'moon':
      // A thin crescent moon.
      return <Path d="M1.5 -5.6 A5.8 5.8 0 1 0 1.5 5.6 A8 8 0 0 1 1.5 -5.6 Z" fill={color.primaryGlow} stroke={color.primaryInk} strokeWidth={EDGE} />;
    default:
      return <Circle r={3} fill={color.primaryGlow} stroke={color.primaryInk} strokeWidth={EDGE} />;
  }
}
