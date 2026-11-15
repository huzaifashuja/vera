import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';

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
 * Nothing is inferred and the choice never leaves the phone (it is not a portable setting).
 */
export default function FaithScreen({ navigation }: NativeStackScreenProps<SetupParamList, 'Faith'>) {
  const { settings, update } = useApp();
  const [choice, setChoice] = useState<Choice>(settings.faithVerse ? 'yes' : 'no');
  const f = t.faith.setup;

  const saveAndContinue = async () => {
    const on = choice === 'yes';
    await update('faithVerse', on);
    if (!on) await clearVerseHistory();
    navigation.navigate('Permissions');
  };

  return (
    <SetupFrame
      step={4}
      title={f.title}
      body={f.body}
      primaryLabel={t.common.continue}
      onPrimary={() => void saveAndContinue()}
      secondaryLabel={t.common.back}
      onSecondary={() => navigation.goBack()}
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
