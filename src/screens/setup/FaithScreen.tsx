import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';

import { usePhoneSetup } from '../../auth/phoneSteps';
import { clearVerseHistory } from '../../faith/today';
import { t } from '../../i18n';
import type { SetupParamList } from '../../navigation/types';
import { useApp } from '../../state/AppState';
import { SingleSelectList } from '../../ui/SingleSelectList';
import { Body } from '../../ui';
import { SetupFrame } from './SetupFrame';

type Choice = 'yes' | 'no';

/**
 * Optional step: a preference, not an identity. Off unless the user picks "Yes, show me".
 * Nothing is inferred. The answer is saved to the account (a portable setting, src/sync/profileMap.ts)
 * only so another phone knows whether to show verses; the verses shown stay on this phone.
 */
export default function FaithScreen({ navigation }: NativeStackScreenProps<SetupParamList, 'Faith'>) {
  const { settings, update } = useApp();
  const [choice, setChoice] = useState<Choice>(settings.faithVerse ? 'yes' : 'no');
  const f = t.faith.setup;
  const phone = usePhoneSetup();

  const saveAndContinue = async () => {
    const on = choice === 'yes';
    await update('faithVerse', on);
    if (!on) await clearVerseHistory();
    await phone.next('Faith');
  };

  return (
    <SetupFrame
      step={4}
      title={f.title}
      body={f.body}
      primaryLabel={t.common.continue}
      onPrimary={() => void saveAndContinue()}
      secondaryLabel={t.common.back}
      onSecondary={navigation.canGoBack() ? () => navigation.goBack() : undefined}
    >
      <SingleSelectList
        accessibilityLabel={f.title}
        options={[
          { value: 'yes', label: f.yes },
          { value: 'no', label: f.no },
        ]}
        value={choice}
        onChange={setChoice}
      />
      <Body tone="ink2">{f.privacy}</Body>
    </SetupFrame>
  );
}
