import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { space } from '../theme';
import { Button } from './Button';
import { MascotImage, type MascotPose } from './MascotImage';
import { Body, Heading } from './Text';

type EmptyProps = {
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
  mascot?: boolean;
  /** Suki's pose when `mascot` is on; happy by default. */
  pose?: MascotPose;
  children?: ReactNode;
};

/** What belongs here, why, and the one action that fills it. */
export function EmptyState({ title, body, actionLabel, onAction, mascot, pose = 'happy', children }: EmptyProps) {
  return (
    <View style={styles.wrap}>
      {mascot ? <MascotImage size={112} pose={pose} /> : null}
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

/** What broke and what to do about it, with a puzzled (never sad) Suki. */
export function ErrorState({ title, body, retryLabel, onRetry }: ErrorProps) {
  return (
    <View style={styles.wrap} accessibilityRole="alert">
      <MascotImage size={96} pose="confused" />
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
