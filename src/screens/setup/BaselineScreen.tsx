import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BEHAVIORS, type Behavior } from '../../db/settings';
import { t } from '../../i18n';
import type { SetupParamList } from '../../navigation/types';
import { habitsForGoals, isHabitsComplete, type HabitAnswers, type HabitField } from '../../plan/baseline';
import { useApp } from '../../state/AppState';
import { color, font, goalTint, leading, space, text } from '../../theme';
import { Label } from '../../ui';
import { Reveal } from '../../ui/Atmosphere';
import { GOAL_ICONS } from '../../ui/GoalPicker';
import { IconBadge } from '../../ui/IconBadge';
import { SegmentedPicker } from '../../ui/SegmentedPicker';
import { SliderRow } from '../../ui/SliderRow';
import { SetupFrame } from './SetupFrame';

export default function BaselineScreen({ navigation }: NativeStackScreenProps<SetupParamList, 'Baseline'>) {
  const { settings, update } = useApp();
  const goals = BEHAVIORS.filter((b) => settings.goals.includes(b));
  const [answers, setAnswers] = useState<HabitAnswers>(() => habitsForGoals(settings.baseline ?? {}, goals));
  const complete = isHabitsComplete(answers, goals);
  const b = t.setup.baseline;

  const set =
    <K extends HabitField>(field: K) =>
    (value: NonNullable<HabitAnswers[K]>) =>
      setAnswers((prev) => ({ ...prev, [field]: value }));

  const questions: Record<Behavior, ReactNode> = {
    screen_time: (
      <>
        <SegmentedPicker
          label={b.screenTimeHours}
          options={b.screenTimeOptions}
          value={answers.screenTimeHours}
          onChange={set('screenTimeHours')}
        />
        <SliderRow
          label={b.scrollControl}
          value={answers.scrollControl}
          onChange={set('scrollControl')}
          lowLabel={b.scrollControlLow}
          highLabel={b.scrollControlHigh}
        />
      </>
    ),
    movement: (
      <SegmentedPicker
        label={b.dailySteps}
        options={b.stepsOptions}
        value={answers.dailySteps}
        onChange={set('dailySteps')}
      />
    ),
    sleep: (
      <>
        <SegmentedPicker
          label={b.sleepHours}
          options={b.sleepOptions}
          value={answers.sleepHours}
          onChange={set('sleepHours')}
        />
        <SegmentedPicker
          label={b.bedtime}
          options={b.bedtimeOptions}
          value={answers.bedtime}
          onChange={set('bedtime')}
        />
        <SegmentedPicker
          label={b.sleepQuality}
          options={b.sleepQualityOptions}
          value={answers.sleepQuality}
          onChange={set('sleepQuality')}
        />
      </>
    ),
    smoking: (
      <SegmentedPicker
        label={b.cigarettes}
        options={b.cigaretteOptions}
        value={answers.cigarettesPerDay}
        onChange={set('cigarettesPerDay')}
      />
    ),
    nutrition: (
      <SegmentedPicker
        label={b.fruitVeg}
        options={b.fruitVegOptions}
        value={answers.fruitVegServings}
        onChange={set('fruitVegServings')}
      />
    ),
  };

  return (
    <SetupFrame
      step={2}
      title={b.title}
      body={b.body}
      primaryLabel={t.common.continue}
      primaryDisabled={!complete}
      onPrimary={() => navigation.navigate('Readiness', { habits: habitsForGoals(answers, goals) })}
      secondaryLabel={t.common.back}
      onSecondary={() => navigation.goBack()}
      skipLabel={t.common.skipForNow}
      onSkip={async () => {
        await update('baseline', null);
        navigation.navigate('Permissions');
      }}
    >
      <View style={styles.groups}>
        {goals.map((goal, i) => (
          <Reveal key={goal} index={i + 2} style={styles.group}>
            <GoalHeading goal={goal} />
            {questions[goal]}
          </Reveal>
        ))}
        {complete ? null : <Label>{b.needAll}</Label>}
      </View>
    </SetupFrame>
  );
}

function GoalHeading({ goal }: { goal: Behavior }) {
  const tint = goalTint[goal];
  return (
    <View style={styles.heading}>
      <IconBadge icon={GOAL_ICONS[goal]} fg={tint.fg} bg={tint.bg} size={36} />
      <Text accessibilityRole="header" style={styles.headingText}>
        {t.behaviors[goal].label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  groups: { gap: space.lg },
  group: { gap: space.md },
  heading: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  headingText: {
    flex: 1,
    fontFamily: font.displayMedium,
    fontSize: text.md + 2,
    lineHeight: leading.md + 2,
    color: color.ink,
  },
});
