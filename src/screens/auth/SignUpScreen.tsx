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
  const { signUp, isGuest, resendConfirmation } = useAuth();
  const { reloadSettings, runCycle } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  /** Supabase sent a confirmation link: the form gives way to "Check your inbox". */
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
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
      // "Confirm email" is on: the account is finished from the link (App.tsx, AuthLinkHandler).
      if (result.problem === 'confirm_email') setSentTo(email.trim());
      else setProblem(problemMessage(result.problem));
      return;
    }
    await routeAfterAuth('signUp', { reloadSettings, runCycle });
  };

  const resend = async () => {
    if (!sentTo || busy) return;
    setBusy(true);
    setNotice(null);
    setProblem(null);
    const result = await resendConfirmation(sentTo);
    setBusy(false);
    if (result.ok) setNotice(a.resent);
    else setProblem(problemMessage(result.problem));
  };

  if (sentTo) {
    return (
      <SetupFrame
        title={a.checkInboxTitle}
        body={a.checkInboxBody(sentTo)}
        primaryLabel={busy ? a.resending : a.resend}
        onPrimary={() => void resend()}
        primaryDisabled={busy}
        secondaryLabel={a.changeEmail}
        onSecondary={() => {
          setSentTo(null);
          setNotice(null);
          setProblem(null);
        }}
      >
        {notice ? <Body accessibilityLiveRegion="polite">{notice}</Body> : null}
        {problem ? (
          <Body tone="warn" accessibilityLiveRegion="polite">
            {problem}
          </Body>
        ) : null}
      </SetupFrame>
    );
  }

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
