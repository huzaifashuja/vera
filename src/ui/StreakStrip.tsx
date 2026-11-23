import { StyleSheet, View } from 'react-native';
import { Check, Snowflake } from 'lucide-react-native';

import { t } from '../i18n';
import type { StripDay } from '../streak/streakEngine';
import { color, leading, mark, space, text } from '../theme';
import { Label } from './Text';

function describe(day: StripDay): string {
  const s = t.today.stripStatus;
  if (day.status === 'today') return day.done ? s.todayDone : s.today;
  return s[day.status];
}

function weekday(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'narrow' });
}

function Mark({ day }: { day: StripDay }) {
  switch (day.status) {
    case 'done':
      return (
        <View style={[styles.mark, styles.done]}>
          <Check size={13} color={color.onPrimary} strokeWidth={2.5} />
        </View>
      );
    case 'freeze':
      return (
        <View style={[styles.mark, styles.freeze]}>
          <Snowflake size={13} color={color.onAccent} strokeWidth={2.5} />
        </View>
      );
    case 'repaired':
      return <View style={[styles.mark, styles.repaired]} />;
    case 'missed':
      return <View style={[styles.mark, styles.missed]} />;
    case 'today':
      return (
        <View style={[styles.mark, styles.ring]}>
          {day.done ? (
            <View style={styles.ringFill}>
              <Check size={11} color={color.onPrimary} strokeWidth={2.5} />
            </View>
          ) : null}
        </View>
      );
    case 'future':
      return <View style={[styles.mark, styles.future]} />;
    default:
      return <View style={styles.before} />;
  }
}

/**
 * The signature object: 14 days on a hairline. Done is forest, a freeze is coral, a repaired
 * day is a coral outline, today is ringed. Missed days stay visible and are never crossed out.
 */
export function StreakStrip({ days }: { days: StripDay[] }) {
  const summary = days.map((d) => `${d.day}, ${describe(d)}`).join('. ');
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${t.today.stripA11y}. ${summary}`} style={styles.wrap}>
      <View style={styles.line} />
      <View style={styles.row}>
        {days.map((d) => (
          <View key={d.day} style={styles.cell}>
            <Mark day={d} />
            <Label style={styles.initial} tone={d.status === 'today' ? 'ink' : 'muted'}>
              {weekday(d.day)}
            </Label>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingVertical: space.xs },
  line: {
    position: 'absolute',
    start: 0,
    end: 0,
    top: space.xs + mark / 2,
    height: StyleSheet.hairlineWidth,
    backgroundColor: color.rule,
  },
  row: { flexDirection: 'row' },
  cell: { flex: 1, alignItems: 'center', gap: space['2xs'] },
  mark: { width: mark, height: mark, borderRadius: mark / 2, alignItems: 'center', justifyContent: 'center' },
  done: { backgroundColor: color.primary },
  freeze: { backgroundColor: color.accent },
  repaired: { borderWidth: 2, borderColor: color.accentInk, backgroundColor: color.paper },
  missed: { borderWidth: 1.5, borderColor: color.muted, backgroundColor: color.paper },
  future: { borderWidth: 1, borderStyle: 'dashed', borderColor: color.muted, backgroundColor: color.paper },
  before: { width: 4, height: 4, borderRadius: 2, marginVertical: mark / 2 - 2, backgroundColor: color.rule },
  ring: { borderWidth: 2, borderColor: color.primaryInk, backgroundColor: color.paper },
  ringFill: {
    width: mark - 8,
    height: mark - 8,
    borderRadius: (mark - 8) / 2,
    backgroundColor: color.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: { fontSize: text.xs, lineHeight: leading.xs, textAlign: 'center' },
});
