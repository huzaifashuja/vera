import { Eye, EyeOff } from 'lucide-react-native';
import { forwardRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { t } from '../i18n';
import { color, font, hitTarget, leading, radius, space, text } from '../theme';
import { Label } from './Text';

/** What a ref to a TextField points at (for focusing the next field). */
export type TextFieldHandle = ComponentRef<typeof TextInput>;

type Props = Omit<TextInputProps, 'style' | 'secureTextEntry'> & {
  label: string;
  hint?: string;
  /** Shown under the field in the warning colour, and read out by screen readers. */
  error?: string | null;
  /** A password field: hidden text with a show/hide button. */
  password?: boolean;
};

/** A labelled text field on a card surface, 48dp tall, with an optional show/hide password button. */
export const TextField = forwardRef<TextFieldHandle, Props>(function TextField(
  { label, hint, error, password, ...input },
  ref,
) {
  const [shown, setShown] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.root}>
      <Label tone="ink2">{label}</Label>
      <View style={[styles.box, focused && styles.boxFocused, !!error && styles.boxError]}>
        <TextInput
          ref={ref}
          {...input}
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          secureTextEntry={password && !shown}
          autoCapitalize={input.autoCapitalize ?? 'none'}
          autoCorrect={input.autoCorrect ?? false}
          placeholderTextColor={color.muted}
          selectionColor={color.primary}
          onFocus={(e) => {
            setFocused(true);
            input.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            input.onBlur?.(e);
          }}
          style={styles.input}
        />
        {password ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={shown ? t.auth.hidePassword : t.auth.showPassword}
            onPress={() => setShown((v) => !v)}
            hitSlop={4}
            style={styles.eye}
          >
            {shown ? <EyeOff size={20} color={color.muted} /> : <Eye size={20} color={color.muted} />}
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Label tone="warn" accessibilityLiveRegion="polite">
          {error}
        </Label>
      ) : hint ? (
        <Label>{hint}</Label>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  root: { gap: space['2xs'] },
  box: {
    minHeight: hitTarget,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: color.surface,
    borderRadius: radius.chip,
    borderWidth: 1.5,
    borderColor: color.paper3,
    paddingStart: space.sm,
  },
  boxFocused: { borderColor: color.primary },
  boxError: { borderColor: color.warnInk },
  input: {
    flex: 1,
    minHeight: hitTarget,
    fontFamily: font.body,
    fontSize: text.body,
    lineHeight: leading.body,
    color: color.ink,
    paddingVertical: space.xs,
  },
  eye: { width: hitTarget, height: hitTarget, alignItems: 'center', justifyContent: 'center' },
});
