import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BREAKS, type BreakId } from '../../breaks/catalog';
import { loadBreakContext } from '../../breaks/context';
import { levelFor, suggestBreaks, type Suggestion } from '../../breaks/engine';
import { reasonText } from '../../breaks/ui/present';
import { BREAK_VISUAL } from '../../breaks/ui/visual';
import { t } from '../../i18n';
import { navigationRef } from '../../navigation/types';
import { useApp } from '../../state/AppState';
import { color, font, hitTarget, leading, radius, space, text } from '../../theme';
import { ListGroup, ListItem, SectionHeader } from '../../ui/Widgets';

type Ranked = { list: Suggestion[]; levels: Record<BreakId, number> };

/**
 * Lumi's breaks on Today, so the games are easy to find and not only behind a check-in: Lumi's pick
 * for this moment (ranked from the user's own data by src/breaks/engine.ts) with the reason and
 * level, then the other three as shortcuts.
 */
export function BreaksToday() {
  const { settings, dataVersion } = useApp();
  const [ranked, setRanked] = useState<Ranked | null>(null);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      loadBreakContext(settings)
        .then((ctx) => {
          if (!live) return;
          const list = suggestBreaks(ctx);
          const levels = {} as Record<BreakId, number>;
          for (const s of list) levels[s.id] = levelFor(s.id, ctx.history, ctx.hour);
          setRanked({ list, levels });
        })
        .catch(() => {
          if (live) setRanked(null);
        });
      return () => {
        live = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [settings.goals, settings.brainrotLimitMin, settings.reelDailyLimit, dataVersion]),
  );

  const open = (id: BreakId) => navigationRef.navigate('Break', { id, trigger: 'today' });
  // The games hub has its own tab now.
  const all = () => navigationRef.navigate('Tabs', { screen: 'BreaksTab' });
  const b = t.today.breaks;

  const pick = ranked?.list[0];
  const others = ranked?.list.slice(1) ?? [];

  return (
    <View style={styles.wrap}>
      <SectionHeader title={b.title} action={b.all} onAction={all} />
      <ListGroup>
        {pick && ranked ? (
          <ListItem
            icon={BREAK_VISUAL[pick.id].icon}
            fg={BREAK_VISUAL[pick.id].fg}
            bg={BREAK_VISUAL[pick.id].bg}
            title={t.breaks.names[pick.id].title}
            subtitle={b.pick(pick.reasons[0] ? reasonText(pick.reasons[0]) : null, BREAKS[pick.id].minutes, ranked.levels[pick.id])}
            onPress={() => open(pick.id)}
            chevron
          />
        ) : (
          <ListItem
            icon={BREAK_VISUAL.breathe.icon}
            fg={color.primaryInk}
            bg={color.primarySoft}
            title={t.today.breakRow}
            subtitle={t.today.breakRowHint}
            onPress={all}
            chevron
          />
        )}
      </ListGroup>
      {ranked && others.length ? (
        <View style={styles.row}>
          {others.map((s) => {
            const v = BREAK_VISUAL[s.id];
            const Icon = v.icon;
            const name = t.breaks.names[s.id].title;
            return (
              <Pressable
                key={s.id}
                accessibilityRole="button"
                accessibilityLabel={b.otherA11y(name, ranked.levels[s.id])}
                onPress={() => open(s.id)}
                style={({ pressed }) => [styles.pill, { backgroundColor: v.bg }, pressed && styles.pressed]}
              >
                <Icon size={18} color={v.fg} strokeWidth={2} />
                <Text style={[styles.pillText, { color: v.fg }]} numberOfLines={1}>
                  {name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  pill: {
    minHeight: hitTarget,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  pillText: { fontFamily: font.bodyMedium, fontSize: text.sm, lineHeight: leading.sm },
  pressed: { opacity: 0.7 },
});
