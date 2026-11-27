import { useNavigation } from '@react-navigation/native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { support } from '../../i18n/support';
import { loadSosContact, removeSosContact, saveSosContact } from '../../support/contact';
import type { SosContact } from '../../support/rules';
import { ContactFields, useContactForm } from '../../support/ui/ContactForm';
import { color, hitTarget, space } from '../../theme';
import { Body, Button, ConfirmPanel, PageHeader, Screen } from '../../ui';

/**
 * Settings > Support > Someone you trust (also opened from Lumi's support card): add, edit or
 * remove the contact Lumi offers in a crisis. Saved on this phone only (src/support/contact.ts).
 */
export default function SupportContactScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const e = support.editor;
  const form = useContactForm(null);
  const [saved, setSaved] = useState<SosContact | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadSosContact().then((c) => {
      setSaved(c);
      if (c) form.reset(c);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = () => {
    if (navigation.canGoBack()) navigation.goBack();
  };

  const save = async () => {
    const contact = form.submit();
    if (!contact || saving) return;
    setSaving(true);
    setError(null);
    try {
      await saveSosContact(contact);
      close();
    } catch {
      setError(support.form.saveFailed);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setSaving(true);
    try {
      await removeSosContact();
      close();
    } catch {
      setError(support.form.saveFailed);
    } finally {
      setSaving(false);
      setConfirming(false);
    }
  };

  return (
    <View style={styles.root}>
      <Screen contentStyle={styles.content}>
        <PageHeader title={e.title} subtitle={e.body} back={{ label: e.back, onPress: close }} />
        <ContactFields form={form} onDone={() => void save()} />
        {error ? <Body tone="warn">{error}</Body> : null}
        <Body tone="ink2">{support.setup.privacy}</Body>
        {saved && !confirming ? (
          <Button variant="secondary" label={e.remove} onPress={() => setConfirming(true)} style={styles.cta} />
        ) : null}
        {confirming ? (
          <ConfirmPanel
            body={e.removeConfirm}
            confirmLabel={e.removeYes}
            cancelLabel={e.cancel}
            onConfirm={() => void remove()}
            onCancel={() => setConfirming(false)}
            busy={saving}
          />
        ) : null}
      </Screen>
      <View style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>
        <Button label={e.save} onPress={() => void save()} loading={saving && !confirming} style={styles.cta} />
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
