import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '../../i18n';
import { color, font, hitTarget, leading, shadow, space, text, tracking } from '../../theme';
import { Body, Button, Label } from '../../ui';
import { HillBackdrop, Reveal } from '../../ui/Atmosphere';
import { StepDots } from '../../ui/StepDots';

type Props = {
  title: string;
  body?: string;
  children?: ReactNode;
  primaryLabel: string;
  onPrimary: () => void;
  primaryDisabled?: boolean;
  /** Shows a spinner on the primary button while its work runs. */
  primaryLoading?: boolean;
  secondaryLabel?: string;
  onSecondary?: () => void;
  /** Shown as a link beside the step dots, for steps that are optional and still need Back. */
  skipLabel?: string;
  onSkip?: () => void;
  /** 1-based position among the setup steps after Welcome. */
  step?: number;
  totalSteps?: number;
};

/** Shared layout for setup steps: scrolling content over a dune wash, actions pinned to the bottom. */
export function SetupFrame({
  title,
  body,
  children,
  primaryLabel,
  onPrimary,
  primaryDisabled,
  primaryLoading,
  secondaryLabel,
  onSecondary,
  skipLabel,
  onSkip,
  step,
  totalSteps = 7,
}: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.root}>
      <HillBackdrop height={320} />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + space.lg }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Reveal index={0} style={styles.head}>
          <View style={styles.progress}>
            {step ? (
              <StepDots step={step} total={totalSteps} accessibilityLabel={t.setup.stepOf(step, totalSteps)} />
            ) : null}
            {skipLabel && onSkip ? (
              <Pressable accessibilityRole="button" accessibilityLabel={skipLabel} onPress={onSkip} style={styles.skip}>
                <Label tone="primary">{skipLabel}</Label>
              </Pressable>
            ) : null}
          </View>
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          {body ? <Body tone="ink2">{body}</Body> : null}
        </Reveal>
        <Reveal index={1} style={styles.body}>
          {children}
        </Reveal>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>
        <Button
          label={primaryLabel}
          onPress={onPrimary}
          disabled={primaryDisabled}
          loading={primaryLoading}
          style={styles.primary}
        />
        {secondaryLabel && onSecondary ? (
          <Button variant="secondary" label={secondaryLabel} onPress={onSecondary} style={styles.secondary} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.paper },
  content: { paddingHorizontal: space.md, paddingBottom: space.lg, gap: space.lg },
  head: { gap: space.sm },
  progress: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  skip: { minHeight: hitTarget, minWidth: hitTarget, justifyContent: 'center' },
  title: {
    fontFamily: font.display,
    fontSize: text.title,
    lineHeight: leading.title,
    letterSpacing: tracking.title,
    color: color.ink,
  },
  body: { gap: space.sm },
  footer: {
    paddingHorizontal: space.md,
    paddingTop: space.sm,
    gap: space.xs,
    backgroundColor: color.paper,
    ...shadow.card,
    shadowOffset: { width: 0, height: -6 },
  },
  primary: { minHeight: hitTarget + space.xs },
  secondary: { borderWidth: 0, backgroundColor: 'transparent' },
});
