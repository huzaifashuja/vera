import { StyleSheet, Text, View } from 'react-native';
import { Activity, Apple, Check, CigaretteOff, Moon, Smartphone } from 'lucide-react-native';

import { BEHAVIORS, type Behavior } from '../db/settings';
import { t } from '../i18n';
import { color, font, goalTint, leading, space, text } from '../theme';
import { Card } from './Card';
import { IconBadge } from './IconBadge';

export const GOAL_ICONS: Record<Behavior, typeof Activity> = {
  movement: Activity,
  sleep: Moon,
  nutrition: Apple,
  smoking: CigaretteOff,
  screen_time: Smartphone,
};

type Props = { value: Behavior[]; onChange: (next: Behavior[]) => void };

/** Multi-select grid of behaviour tiles. Used in setup and in Settings. */
export function GoalPicker({ value, onChange }: Props) {
  const rows: Behavior[][] = [];
  for (let i = 0; i < BEHAVIORS.length; i += 2) rows.push(BEHAVIORS.slice(i, i + 2));
  return (
    <View style={styles.grid}>
      {rows.map((r, i) => (
        <View key={i} style={styles.row}>
          {r.map((b) => (
            <View key={b} style={styles.cell}>
              <GoalTile
                behavior={b}
                selected={value.includes(b)}
                onToggle={() => onChange(value.includes(b) ? value.filter((x) => x !== b) : [...value, b])}
              />
            </View>
          ))}
          {r.length === 1 ? <View style={styles.cell} /> : null}
        </View>
      ))}
    </View>
  );
}

function GoalTile({ behavior, selected, onToggle }: { behavior: Behavior; selected: boolean; onToggle: () => void }) {
  const Icon = GOAL_ICONS[behavior];
  const copy = t.behaviors[behavior];
  const tint = goalTint[behavior];
  return (
    <Card
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityLabel={`${copy.label}. ${copy.hint}`}
      accessibilityState={{ checked: selected }}
      style={[styles.tile, selected ? styles.tileOn : styles.tileOff]}
      pad={space.sm + 2}
    >
      <View style={styles.top}>
        <IconBadge icon={Icon} fg={tint.fg} bg={selected ? color.surface : tint.bg} size={40} />
        {selected ? (
          <View style={styles.check}>
            <Check size={14} color={color.onPrimary} strokeWidth={3} />
          </View>
        ) : null}
      </View>
      <Text style={styles.label} numberOfLines={1}>
        {copy.label}
      </Text>
      <Text style={styles.hint} numberOfLines={3}>
        {copy.hint}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  grid: { gap: space.sm },
  row: { flexDirection: 'row', gap: space.sm },
  cell: { flex: 1 },
  tile: { minHeight: 132, gap: space['2xs'], borderWidth: 2 },
  tileOff: { borderColor: 'transparent' },
  tileOn: { backgroundColor: color.primarySoft, borderColor: color.primary },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: space.xs },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: color.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontFamily: font.displayMedium, fontSize: text.body, lineHeight: leading.body - 3, color: color.ink },
  hint: { fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.muted },
});
