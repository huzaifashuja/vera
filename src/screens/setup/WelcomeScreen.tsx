import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Footprints, Lock, Sparkles } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { routeAfterAuth } from '../../auth/afterAuth';
import { useAuth } from '../../auth/AuthProvider';
import { t } from '../../i18n';
import { useApp } from '../../state/AppState';
import { problemMessage } from '../auth/authErrors';
import { config } from '../../config';
import { resetTo, type AuthParamList } from '../../navigation/types';
import { color, font, hitTarget, leading, radius, shadow, space, text } from '../../theme';
import { Body, Button } from '../../ui';
import { LogoLockup } from '../../ui/Logo';
import { MascotTip } from '../../ui/MascotTip';
import { Aurora, Reveal } from '../../ui/Atmosphere';
import { IconBadge } from '../../ui/IconBadge';

const FEATURE_ICONS = [Footprints, Sparkles, Lock];

export default function WelcomeScreen({ navigation }: NativeStackScreenProps<AuthParamList, 'Welcome'>) {
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const [box, setBox] = useState({ w: 0, h: 0 });
  const w = t.setup.welcome;
  const { continueAsGuest } = useAuth();
  const { reloadSettings, runCycle } = useApp();
  const [guestBusy, setGuestBusy] = useState(false);
  const [guestError, setGuestError] = useState<string | null>(null);
  const startAsGuest = async () => {
    if (guestBusy) return;
    setGuestBusy(true);
    setGuestError(null);
    const result = await continueAsGuest();
    if (!result.ok) {
      setGuestError(problemMessage(result.problem));
      setGuestBusy(false);
      return;
    }
    await routeAfterAuth('signUp', { reloadSettings, runCycle });
  };
  return (
    <View style={styles.root}>
      {/* Scrolls on short screens or large text; the button below always stays visible. */}
      <ScrollView contentContainerStyle={styles.scroll} bounces={false}>
        <View
          style={[styles.hero, { paddingTop: insets.top + space.lg, minHeight: Math.round(height * 0.48) }]}
          onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        >
          {box.w > 0 ? <Aurora id="welcome" surface="paper" width={box.w} height={box.h} /> : null}
          <Reveal index={0}>
            <Text accessibilityRole="header" style={styles.srOnly}>
              {w.appName}
            </Text>
            <LogoLockup width={Math.min(220, Math.round(width * 0.55))} />
          </Reveal>
          <Reveal index={1} style={styles.heroText}>
            <Text style={styles.promise}>{w.promise}</Text>
          </Reveal>
        </View>

        <View style={styles.lower}>
          <Reveal index={2}>
            <MascotTip message={w.mascotHello} detail={w.mascotDetail} size={64} pose="happy" />
          </Reveal>
          <View style={styles.features}>
            {w.features.map((f, i) => (
              <Reveal key={f} index={i + 3} style={styles.feature}>
                <IconBadge
                  icon={FEATURE_ICONS[i % FEATURE_ICONS.length]}
                  fg={color.primaryInk}
                  bg={color.primarySoft}
                  size={40}
                />
                <Body tone="ink2" style={styles.featureText}>
                  {f}
                </Body>
              </Reveal>
            ))}
          </View>
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>
        {/* Arrives with the hero, not after the list, so it can be tapped straight away. */}
        <Reveal index={2} style={styles.ctas}>
          {config.cloudConfigured ? (
            <>
              <Button label={t.auth.createAccount} onPress={() => navigation.navigate('SignUp')} style={styles.cta} />
              <Button variant="secondary" label={t.auth.haveAccount} onPress={() => navigation.navigate('LogIn')} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t.auth.continueAsGuest}
                accessibilityHint={t.auth.guestHint}
                accessibilityState={{ busy: guestBusy }}
                onPress={() => void startAsGuest()}
                disabled={guestBusy}
                style={({ pressed }) => [styles.guest, pressed && styles.guestPressed]}
              >
                <Text style={styles.guestText}>{guestBusy ? t.auth.guestStarting : t.auth.continueAsGuest}</Text>
              </Pressable>
              {guestError ? (
                <Body tone="warn" accessibilityLiveRegion="polite">
                  {guestError}
                </Body>
              ) : null}
            </>
          ) : (
            // Without cloud keys (development builds) there are no accounts: straight to setup.
            <Button label={w.cta} onPress={() => resetTo('Setup')} style={styles.cta} />
          )}
        </Reveal>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: color.paper },
  scroll: { flexGrow: 1 },
  footer: { paddingHorizontal: space.md, paddingTop: space.sm, backgroundColor: color.paper },
  hero: {
    backgroundColor: color.primarySoft,
    borderBottomLeftRadius: radius.card + 12,
    borderBottomRightRadius: radius.card + 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.lg,
    overflow: 'hidden',
    paddingHorizontal: space.lg,
  },
  heroText: { alignItems: 'center', gap: space['2xs'] },
  srOnly: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  promise: {
    fontFamily: font.body,
    fontSize: text.body,
    lineHeight: leading.body,
    color: color.ink2,
    textAlign: 'center',
  },
  lower: { paddingHorizontal: space.md, paddingTop: space.lg, paddingBottom: space.md, gap: space.lg },
  features: { gap: space.sm },
  feature: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  featureText: { flex: 1 },
  cta: { minHeight: hitTarget + space.xs },
  ctas: { gap: space.xs },
  guest: { minHeight: hitTarget, alignItems: 'center', justifyContent: 'center' },
  guestPressed: { opacity: 0.6 },
  guestText: { fontFamily: font.bodyMedium, fontSize: text.body, lineHeight: leading.body, color: color.primaryInk, textDecorationLine: 'underline' },
});
