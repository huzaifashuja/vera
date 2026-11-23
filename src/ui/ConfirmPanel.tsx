import { TriangleAlert } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { color, space } from '../theme';
import { Button } from './Button';
import { Card } from './Card';
import { IconBadge } from './IconBadge';
import { Body } from './Text';

type Props = {
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  busy?: boolean;
};

/**
 * The second step of an irreversible action, shown in place of the row that opened it.
 * Cancel comes first and is the quiet choice; the red button is the only way through.
 * Place it on the page background, never inside another card.
 */
export function ConfirmPanel({ body, confirmLabel, cancelLabel, onConfirm, onCancel, busy }: Props) {
  return (
    <Card tone="accent" flat>
      <View style={styles.top} accessibilityLiveRegion="polite">
        <IconBadge icon={TriangleAlert} fg={color.warnInk} bg={color.surface} size={40} />
        <Body style={styles.body}>{body}</Body>
      </View>
      <View style={styles.buttons}>
        <Button variant="secondary" label={cancelLabel} onPress={onCancel} disabled={busy} style={styles.button} />
        <Button variant="danger" label={confirmLabel} onPress={onConfirm} loading={busy} style={styles.button} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  body: { flex: 1 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: space.md },
  button: { flexGrow: 1 },
});
