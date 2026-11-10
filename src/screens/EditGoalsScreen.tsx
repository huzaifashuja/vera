import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Behavior } from '../db/settings';
import { t } from '../i18n';
import { useApp } from '../state/AppState';
import { color, font, space } from '../theme';
import { Body, Button, Screen } from '../ui';
import { GoalPicker } from '../ui/GoalPicker';

/**
 * Opened from Today. Goals shape the daily plan, so they live next to it rather than in Settings.
 * Changes apply from the next plan; today's actions stay as they are.
 */
export default function EditGoalsScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { settings, update, bumpData } = useApp();
  const [goals, setGoals] = useState<Behavior[]>(settings.goals as Behavior[]);
  const g = t.editGoals;

  const save = async () => {
    await update('goals', goals);
    bumpData();
    navigation.goBack();
  };

  return (
    <View style={styles.root}>
      <Screen contentStyle={styles.content}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>
            {g.title}
          </Text>
          <Body tone="ink2">{g.body}</Body>
        </View>
        <GoalPicker value={goals} onChange={setGoals} />
      </Screen>
      <View style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>
        <Button label={g.save} onPress={() => void save()} disabled={goals.length === 0} style={styles.cta} />
        <Button variant="secondary" label={g.cancel} onPress={() => navigation.goBack()} style={styles.cta} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.paper },
  content: { gap: space.lg },
  header: { gap: space.xs },
  title: { fontFamily: font.display, fontSize: 38, lineHeight: 44, color: color.ink, letterSpacing: -0.8 },
  footer: { paddingHorizontal: space.md, paddingTop: space.sm, gap: space.xs, backgroundColor: color.paper },
  cta: { minHeight: 52 },
});
