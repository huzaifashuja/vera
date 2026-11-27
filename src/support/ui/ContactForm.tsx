import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { support } from '../../i18n/support';
import { space } from '../../theme';
import { TextField, type TextFieldHandle } from '../../ui/TextField';
import { cleanContact, nameProblem, phoneProblem, type ContactProblem, type SosContact } from '../rules';

const s = support.form;

export function problemText(p: ContactProblem | null): string | null {
  switch (p) {
    case 'name_missing':
      return s.nameMissing;
    case 'name_long':
      return s.nameLong;
    case 'phone_missing':
      return s.phoneMissing;
    case 'phone_chars':
      return s.phoneChars;
    case 'phone_short':
      return s.phoneShort;
    case 'phone_long':
      return s.phoneLong;
    default:
      return null;
  }
}

/** The name and number fields, with light checks shown once the user tries to save. */
export function useContactForm(initial: SosContact | null) {
  const [name, setName] = useState(initial?.name ?? '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const [tried, setTried] = useState(false);
  const reset = (c: SosContact | null) => {
    setName(c?.name ?? '');
    setPhone(c?.phone ?? '');
    setTried(false);
  };
  /** The cleaned contact, or null (and the errors show) when a field is not valid. */
  const submit = (): SosContact | null => {
    setTried(true);
    return cleanContact(name, phone);
  };
  return {
    name,
    phone,
    setName,
    setPhone,
    reset,
    submit,
    nameError: tried ? problemText(nameProblem(name)) : null,
    phoneError: tried ? problemText(phoneProblem(phone)) : null,
  };
}

type Form = ReturnType<typeof useContactForm>;

export function ContactFields({ form, onDone }: { form: Form; onDone?: () => void }) {
  const phoneRef = useRef<TextFieldHandle>(null);
  return (
    <View style={styles.root}>
      <TextField
        label={s.name}
        placeholder={s.namePlaceholder}
        value={form.name}
        onChangeText={form.setName}
        error={form.nameError}
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        returnKeyType="next"
        maxLength={60}
        onSubmitEditing={() => phoneRef.current?.focus()}
      />
      <TextField
        ref={phoneRef}
        label={s.phone}
        placeholder={s.phonePlaceholder}
        hint={s.phoneHint}
        value={form.phone}
        onChangeText={form.setPhone}
        error={form.phoneError}
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        returnKeyType="done"
        maxLength={24}
        onSubmitEditing={onDone}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.md },
});
