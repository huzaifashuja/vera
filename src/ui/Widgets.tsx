import type { LucideIcon } from 'lucide-react-native';
import { ChevronRight } from 'lucide-react-native';
import { Children, isValidElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { color, font, hitTarget, leading, radius, space, text } from '../theme';
import { Card } from './Card';
import { IconBadge } from './IconBadge';
import { Body, Label } from './Text';
import { Text } from 'react-native';

/** Section title with an optional text action on the end. */
export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.header}>
      <Text accessibilityRole="header" style={styles.headerText}>
        {title}
      </Text>
      {action && onAction ? (
        <Pressable accessibilityRole="button" accessibilityLabel={action} onPress={onAction} hitSlop={12} style={styles.headerAction}>
          <Label tone="brass">{action}</Label>
        </Pressable>
      ) : null}
    </View>
  );
}

type StatProps = {
  icon: LucideIcon;
  fg: string;
  bg: string;
  label: string;
  value: string;
  unit?: string;
  caption?: string;
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
};

/** A square-ish widget: icon, big figure, label. Used in grids of two. */
export function StatTile({ icon, fg, bg, label, value, unit, caption, onPress, accessibilityLabel, style }: StatProps) {
  return (
    <Card
      onPress={onPress}
      accessibilityLabel={accessibilityLabel ?? `${label}: ${value} ${unit ?? ''}`.trim()}
      style={[styles.tile, style]}
    >
      <View style={styles.tileTop}>
        <IconBadge icon={icon} fg={fg} bg={bg} size={36} />
        {onPress ? <ChevronRight size={18} color={color.muted} /> : null}
      </View>
      <View style={styles.tileFigure}>
        <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
          {value}
        </Text>
        {unit ? <Text style={styles.tileUnit}>{unit}</Text> : null}
      </View>
      <Label tone="ink2" numberOfLines={1}>
        {label}
      </Label>
      {caption ? (
        <Label numberOfLines={1} style={styles.caption}>
          {caption}
        </Label>
      ) : null}
    </Card>
  );
}

/** Two columns of tiles. */
export function TileGrid({ children }: { children: ReactNode }) {
  const items = Children.toArray(children).filter(isValidElement);
  const rows: ReactNode[][] = [];
  for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2));
  return (
    <View style={styles.grid}>
      {rows.map((r, i) => (
        <View key={i} style={styles.gridRow}>
          {r.map((c, j) => (
            <View key={j} style={styles.gridCell}>
              {c}
            </View>
          ))}
          {r.length === 1 ? <View style={styles.gridCell} /> : null}
        </View>
      ))}
    </View>
  );
}

/** A card holding list items separated by inset dividers. */
export function ListGroup({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const items = Children.toArray(children).filter(isValidElement);
  return (
    <Card pad={0} style={style}>
      {items.map((c, i) => (
        <View key={i}>
          {i > 0 ? <View style={styles.divider} /> : null}
          {c}
        </View>
      ))}
    </Card>
  );
}

type ItemProps = {
  icon?: LucideIcon;
  fg?: string;
  bg?: string;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
  chevron?: boolean;
  accessibilityLabel?: string;
  tone?: 'ink' | 'warn';
};

/** One line in a ListGroup: badge, title and subtitle, then a value, switch or chevron. */
export function ListItem({ icon, fg = color.ink2, bg = color.paper2, title, subtitle, right, onPress, chevron, accessibilityLabel, tone = 'ink' }: ItemProps) {
  const body = (
    <>
      {icon ? <IconBadge icon={icon} fg={fg} bg={bg} size={38} /> : null}
      <View style={styles.itemText}>
        <Body tone={tone === 'warn' ? 'warn' : 'ink'} numberOfLines={2}>
          {title}
        </Body>
        {subtitle ? <Label numberOfLines={3}>{subtitle}</Label> : null}
      </View>
      {right}
      {chevron ? <ChevronRight size={20} color={color.muted} /> : null}
    </>
  );
  if (!onPress) return <View style={styles.item}>{body}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      onPress={onPress}
      android_ripple={{ color: color.hairline }}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}
    >
      {body}
    </Pressable>
  );
}

/** Small rounded label, for minutes, sources and states. */
export function Chip({ label, icon: Icon, fg = color.ink2, bg = color.paper2 }: { label: string; icon?: LucideIcon; fg?: string; bg?: string }) {
  return (
    <View style={[styles.chip, { backgroundColor: bg }]}>
      {Icon ? <Icon size={13} color={fg} strokeWidth={2.2} /> : null}
      <Text style={[styles.chipText, { color: fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.xs },
  headerText: { fontFamily: font.displayMedium, fontSize: text.md + 2, lineHeight: leading.md + 2, color: color.ink, letterSpacing: -0.3 },
  headerAction: { minHeight: hitTarget / 1.5, justifyContent: 'center' },

  tile: { gap: space['2xs'], minHeight: 140 },
  tileTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: space.xs },
  tileFigure: { flexDirection: 'row', alignItems: 'baseline', gap: space['2xs'] },
  tileValue: { fontFamily: font.display, fontSize: 36, lineHeight: 42, color: color.ink, fontVariant: ['tabular-nums'] },
  tileUnit: { fontFamily: font.bodyMedium, fontSize: text.sm, color: color.muted },
  caption: { fontSize: text.xs, lineHeight: leading.xs },

  grid: { gap: space.sm },
  gridRow: { flexDirection: 'row', gap: space.sm },
  gridCell: { flex: 1 },

  divider: { height: StyleSheet.hairlineWidth, backgroundColor: color.rule, marginStart: space.md + 38 + space.sm },
  item: {
    minHeight: hitTarget + space.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  itemText: { flex: 1, gap: 2 },
  pressed: { backgroundColor: color.surfaceSunk },

  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: space.xs + 2,
    paddingVertical: 4,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
  chipText: { fontFamily: font.bodyMedium, fontSize: text.xs, lineHeight: leading.xs },
});
