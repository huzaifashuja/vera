import { Switch } from 'react-native';

import { color } from '../theme';

/** The app's switch, for ListItem right slots. */
export function Toggle({
  value,
  onValueChange,
  accessibilityLabel,
  disabled,
}: {
  value: boolean;
  onValueChange: (v: boolean) => void;
  accessibilityLabel: string;
  disabled?: boolean;
}) {
  return (
    <Switch
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      disabled={disabled}
      value={value}
      onValueChange={onValueChange}
      trackColor={{ false: color.paper3, true: color.primary }}
      // Off: an oud thumb on a light track (6:1 on a card), so the off state reads without colour.
      thumbColor={value ? color.surface : color.muted}
    />
  );
}
