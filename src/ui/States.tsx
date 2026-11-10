import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { TriangleAlert } from 'lucide-react-native';

import { color, space } from '../theme';
import { Button } from './Button';
import { MascotImage } from './MascotImage';
import { Body, Heading } from './Text';

type EmptyProps = {
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
  mascot?: boolean;
  children?: ReactNode;
};

/** What belongs here, why, and the one action that fills it. */
export function EmptyState({ title, body, actionLabel, onAction, mascot, children }: EmptyProps) {
  return (
    <View style={styles.wrap}>
      {mascot ? <MascotImage size={112} /> : null}
      <Heading level={3}>{title}</Heading>
      <Body tone="ink2" style={styles.center}>
        {body}
      </Body>
      {children}
      {actionLabel && onAction ? <Button label={actionLabel} onPress={onAction} /> : null}
    </View>
  );
}

type ErrorProps = { title: string; body: string; retryLabel: string; onRetry: () => void };

/** What broke and what to do about it. */
export function ErrorState({ title, body, retryLabel, onRetry }: ErrorProps) {
  return (
    <View style={styles.wrap} accessibilityRole="alert">
      <TriangleAlert size={28} color={color.warnInk} />
      <Heading level={3}>{title}</Heading>
      <Body tone="ink2" style={styles.center}>
        {body}
      </Body>
      <Button variant="secondary" label={retryLabel} onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.sm, paddingVertical: space.lg, paddingHorizontal: space.md },
  center: { textAlign: 'center' },
});
