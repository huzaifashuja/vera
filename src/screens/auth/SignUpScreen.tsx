import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { routeAfterAuth } from '../../auth/afterAuth';
import { useAuth } from '../../auth/AuthProvider';
import { emailError, MIN_PASSWORD, passwordError } from '../../auth/validate';
import { t } from '../../i18n';
import type { AuthParamList } from '../../navigation/types';
import { useApp } from '../../state/AppState';
import { space } from '../../theme';
import { Body } from '../../ui';
import { TextField, type TextFieldHandle } from '../../ui/TextField';
import { SetupFrame } from '../setup/SetupFrame';
import { emailMessage, passwordMessage, problemMessage } from './authErrors';

export default function SignUpScreen({ navigation }: NativeStackScreenProps<AuthParamList, 'SignUp'>) {
  const { signUp, isGuest } = useAuth();
  const { reloadSettings, runCycle } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const passwordRef = useRef<TextFieldHandle>(null);
  const a = t.auth;

  const eErr = tried ? emailMessage(emailError(email)) : null;
  const pErr = tried ? passwordMessage(passwordError(password, true)) : null;

  const submit = async () => {
    setTried(true);
    setProblem(null);
    if (emailError(email) || passwordError(password, true) || busy) return;
    setBusy(true);
    const result = await signUp(email, password);
    if (!result.ok) {
      setBusy(false);
      setProblem(problemMessage(result.problem));
      return;
    }
    await routeAfterAuth('signUp', { reloadSettings, runCycle });
  };

  return (
    <SetupFrame
      title={isGuest ? a.upgradeTitle : a.signUpTitle}
      body={isGuest ? a.upgradeBody : a.signUpBody}
      primaryLabel={busy ? a.creating : a.createAccount}
      onPrimary={() => void submit()}
      primaryDisabled={busy}
      secondaryLabel={a.haveAccount}
      onSecondary={() => navigation.replace('LogIn')}
    >
      <View style={styles.form}>
        <TextField
          label={a.email}
          value={email}
          onChangeText={setEmail}
          error={eErr}
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          editable={!busy}
        />
        <TextField
          ref={passwordRef}
          label={a.password}
          value={password}
          onChangeText={setPassword}
          error={pErr}
          hint={a.passwordHint(MIN_PASSWORD)}
          password
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
          editable={!busy}
        />
        {problem ? (
          <Body tone="warn" accessibilityLiveRegion="polite">
            {problem}
          </Body>
        ) : null}
      </View>
    </SetupFrame>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.md },
});
