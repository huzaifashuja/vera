import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';

import { usePhoneSetup } from '../../auth/phoneSteps';
import { t } from '../../i18n';
import { support } from '../../i18n/support';
import type { SetupParamList } from '../../navigation/types';
import { loadSosContact, markSosAnswered, saveSosContact } from '../../support/contact';
import { ContactFields, useContactForm } from '../../support/ui/ContactForm';
import { Body } from '../../ui';
import { SetupFrame } from './SetupFrame';

/**
 * Optional step: someone the user trusts, whom Lumi offers to call or text if the user says they
 * are in a really dark place. Saved on this phone only (src/support/contact.ts), never synced and
 * never sent to any model. "Not now" skips it; it can be added later in Settings > Support.
 */
export default function SupportScreen({ navigation }: NativeStackScreenProps<SetupParamList, 'Support'>) {
  const f = support.setup;
  const phone = usePhoneSetup();
  const form = useContactForm(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A contact this phone already had for the account (restored after logging back in).
  useEffect(() => {
    void loadSosContact().then((c) => {
      if (c) form.reset(c);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    const contact = form.submit();
    if (!contact || saving) return;
    setSaving(true);
    setError(null);
    try {
      await saveSosContact(contact);
      await phone.next('Support');
    } catch {
      setError(support.form.saveFailed);
    } finally {
      setSaving(false);
    }
  };

  const skip = async () => {
    try {
      await markSosAnswered();
    } catch {
      // The step may show again next time; nothing else depends on it.
    }
    await phone.next('Support');
  };

  return (
    <SetupFrame
      step={5}
      title={f.title}
      body={f.body}
      primaryLabel={f.save}
      onPrimary={() => void save()}
      primaryLoading={saving || phone.busy}
      secondaryLabel={f.notNow}
      onSecondary={() => void skip()}
      skipLabel={navigation.canGoBack() ? t.common.back : undefined}
      onSkip={() => navigation.goBack()}
    >
      <ContactFields form={form} onDone={() => void save()} />
      {error ? <Body tone="warn">{error}</Body> : null}
      <Body tone="ink2">{f.privacy}</Body>
      <Body tone="ink2">{f.later}</Body>
    </SetupFrame>
  );
}
