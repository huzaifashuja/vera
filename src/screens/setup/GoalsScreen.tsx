import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';

import type { Behavior } from '../../db/settings';
import { t } from '../../i18n';
import type { SetupParamList } from '../../navigation/types';
import { useApp } from '../../state/AppState';
import { GoalPicker } from '../../ui/GoalPicker';
import { Label } from '../../ui';
import { SetupFrame } from './SetupFrame';

export default function GoalsScreen({ navigation }: NativeStackScreenProps<SetupParamList, 'Goals'>) {
  const { settings, update } = useApp();
  const [goals, setGoals] = useState<Behavior[]>(settings.goals);

  useEffect(() => setGoals(settings.goals), [settings.goals]);

  return (
    <SetupFrame
      step={1}
      title={t.setup.goals.title}
      body={t.setup.goals.body}
      primaryLabel={t.common.continue}
      primaryDisabled={goals.length === 0}
      onPrimary={async () => {
        await update('goals', goals);
        navigation.navigate('Baseline');
      }}
      secondaryLabel={t.common.back}
      onSecondary={navigation.canGoBack() ? () => navigation.goBack() : undefined}
    >
      <GoalPicker value={goals} onChange={setGoals} />
      {goals.length === 0 ? <Label>{t.setup.goals.needOne}</Label> : null}
    </SetupFrame>
  );
}
