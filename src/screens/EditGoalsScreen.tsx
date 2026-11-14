import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Behavior } from '../db/settings';
import { t } from '../i18n';
import { useApp } from '../state/AppState';
import { color, hitTarget, space } from '../theme';
import { Button, Label, PageHeader, Screen } from '../ui';
import { GoalPicker } from '../ui/GoalPicker';

/**
 * Opened from Today. Goals shape the daily plan, so they live next to it rather than in Settings.
 * Changes apply from the next plan; today's actions stay as they are.
 * The back link leaves without saving, so the footer holds one action: Save.
 */
export default function EditGoalsScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { settings, update, bumpData } = useApp();
  const [goals, setGoals] = useState<Behavior[]>(settings.goals as Behavior[]);
  const [saving, setSaving] = useState(false);
  const g = t.editGoals;

  const save = async () => {
    setSaving(true);
    try {
      await update('goals', goals);
      bumpData();
      navigation.goBack();
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      <Screen contentStyle={styles.content}>
        <PageHeader
          title={g.title}
          subtitle={g.body}
          back={{ label: t.tabs.today, onPress: () => navigation.goBack() }}
        />
        <GoalPicker value={goals} onChange={setGoals} />
        {goals.length === 0 ? <Label>{t.setup.goals.needOne}</Label> : null}
      </Screen>
      <View style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>
        <Button
          label={g.save}
          onPress={() => void save()}
          disabled={goals.length === 0}
          loading={saving}
          style={styles.cta}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.paper },
  content: { gap: space.lg },
  footer: { paddingHorizontal: space.md, paddingTop: space.sm, backgroundColor: color.paper },
  cta: { minHeight: hitTarget + space.xs },
});
