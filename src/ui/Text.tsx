import type { ReactNode } from 'react';
import { StyleSheet, Text as RNText, type StyleProp, type TextProps, type TextStyle } from 'react-native';

import { color, font, leading, text } from '../theme';

export type Tone = 'ink' | 'ink2' | 'muted' | 'primary' | 'warn' | 'onPrimary';

const toneColor: Record<Tone, string> = {
  ink: color.ink,
  ink2: color.ink2,
  muted: color.muted,
  primary: color.primaryInk,
  warn: color.warnInk,
  onPrimary: color.onPrimary,
};

type Props = Omit<TextProps, 'style'> & {
  children?: ReactNode;
  tone?: Tone;
  style?: StyleProp<TextStyle>;
};

/** Screen title or section head. Instrument Sans. */
export function Heading({ level = 1, tone = 'ink', style, ...rest }: Props & { level?: 1 | 2 | 3 }) {
  return (
    <RNText
      accessibilityRole="header"
      {...rest}
      style={[styles.heading, levels[level], { color: toneColor[tone] }, style]}
    />
  );
}

/** Running text. Figtree 17. */
export function Body({ tone = 'ink', style, ...rest }: Props) {
  return <RNText {...rest} style={[styles.body, { color: toneColor[tone] }, style]} />;
}

/** Small supporting text and field names. Figtree medium, sentence case, untracked. */
export function Label({ tone = 'muted', style, ...rest }: Props) {
  return <RNText {...rest} style={[styles.label, { color: toneColor[tone] }, style]} />;
}

/** A number that carries meaning. Instrument Sans with tabular figures. */
export function Figure({ tone = 'ink', size = 'xl', style, ...rest }: Props & { size?: 'md' | 'lg' | 'xl' | 'display' }) {
  return (
    <RNText
      {...rest}
      style={[styles.figure, { fontSize: text[size], lineHeight: leading[size] }, { color: toneColor[tone] }, style]}
    />
  );
}

const levels = StyleSheet.create({
  1: { fontSize: text.xl, lineHeight: leading.xl },
  2: { fontSize: text.lg, lineHeight: leading.lg },
  3: { fontSize: text.md, lineHeight: leading.md },
});

const styles = StyleSheet.create({
  heading: { fontFamily: font.displayMedium },
  body: { fontFamily: font.body, fontSize: text.body, lineHeight: leading.body },
  label: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm },
  figure: { fontFamily: font.displayMedium, fontVariant: ['tabular-nums'] },
});
