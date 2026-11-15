import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { usePhoneSetup } from '../../auth/phoneSteps';
import type { BaselineAnswers } from '../../db/settings';
import { t } from '../../i18n';
import type { SetupParamList } from '../../navigation/types';
import { isReadinessComplete } from '../../plan/baseline';
import { useApp } from '../../state/AppState';
import { dayKey } from '../../streak/dayKey';
import { space } from '../../theme';
import { Heading, Label } from '../../ui';
import { Reveal } from '../../ui/Atmosphere';
import { SingleSelectList } from '../../ui/SingleSelectList';
import { SliderRow } from '../../ui/SliderRow';
import { SetupFrame } from './SetupFrame';

export default function ReadinessScreen({ navigation, route }: NativeStackScreenProps<SetupParamList, 'Readiness'>) {
  const { settings, update } = useApp();
  const { habits } = route.params;
  const [stage, setStage] = useState(settings.baseline?.stage);
  const [motivation, setMotivation] = useState(settings.baseline?.motivation);
  const [confidence, setConfidence] = useState(settings.baseline?.confidence);
  const complete = isReadinessComplete({ stage, motivation, confidence });
  const r = t.setup.readiness;
  const phone = usePhoneSetup();

  const saveAndContinue = async (readiness: Partial<BaselineAnswers>) => {
    await update('baseline', { capturedAt: dayKey(new Date()), ...habits, ...readiness });
    // The phone steps that still need the user (src/auth/phoneSteps.ts).
    await phone.next(null);
  };

  return (
    <SetupFrame
      step={3}
      title={r.title}
      body={r.body}
      primaryLabel={t.common.continue}
      primaryDisabled={!complete}
      onPrimary={() => void saveAndContinue({ stage, motivation, confidence })}
      secondaryLabel={t.common.back}
      onSecondary={() => navigation.goBack()}
    >
      <View style={styles.sections}>
        <Reveal index={2} style={styles.section}>
          <Heading level={3}>{r.stageTitle}</Heading>
          <SingleSelectList
            accessibilityLabel={r.stageTitle}
            options={r.stageOptions}
            value={stage}
            onChange={setStage}
          />
        </Reveal>
        <Reveal index={3} style={styles.section}>
          <Heading level={3}>{r.motivationTitle}</Heading>
          <SingleSelectList
            accessibilityLabel={r.motivationTitle}
            options={r.motivationOptions}
            value={motivation}
            onChange={setMotivation}
          />
        </Reveal>
        <Reveal index={4} style={styles.section}>
          <SliderRow
            label={r.confidenceQuestion}
            value={confidence}
            onChange={setConfidence}
            lowLabel={r.confidenceLow}
            highLabel={r.confidenceHigh}
          />
        </Reveal>
        {complete ? null : <Label>{r.needAll}</Label>}
      </View>
    </SetupFrame>
  );
}

const styles = StyleSheet.create({
  sections: { gap: space.lg },
  section: { gap: space.sm },
});
