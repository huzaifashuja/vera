import { DefaultTheme, NavigationContainer, type Theme } from '@react-navigation/native';
import { Amiri_400Regular } from '@expo-google-fonts/amiri';
import { Figtree_400Regular, Figtree_500Medium } from '@expo-google-fonts/figtree';
import { Fraunces_200ExtraLight, Fraunces_300Light, Fraunces_700Bold } from '@expo-google-fonts/fraunces';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import NetInfo from '@react-native-community/netinfo';

import AccessibilityReader from './modules/accessibility-reader';
import { routeAfterAuth } from './src/auth/afterAuth';
import { AuthProvider, useAuth } from './src/auth/AuthProvider';
import { isAuthCallback } from './src/auth/callback';
import { config } from './src/config';
import { initDb } from './src/db';
import { getSupabase } from './src/sync/client';
import { startModelAuthBridge } from './src/native/modelAuth';
import { loadSettings, type Settings } from './src/db/settings';
import { RootNavigator } from './src/navigation/RootNavigator';
import { navigationRef, resetTo } from './src/navigation/types';
import { AppStateProvider, useApp } from './src/state/AppState';
import { color, font } from './src/theme';
import { ErrorBoundary } from './src/ui/ErrorBoundary';

/**
 * sukoon:// links. The brainrot box and Suki's notifications open sukoon://breaks?trigger=box
 * (or notification) to land on the break hub. Every other screen keeps its normal navigation.
 */
const linking = {
  prefixes: ['sukoon://'],
  // Confirmation-email links are handled by AuthLinkHandler, not by a screen.
  filter: (url: string) => !isAuthCallback(url),
  config: { screens: { Breaks: 'breaks', Break: 'break/:id', Verse: 'verse/:key' } },
};

void SplashScreen.preventAutoHideAsync().catch(() => {});

const navTheme: Theme = {
  ...DefaultTheme,
  dark: false,
  colors: {
    primary: color.brassInk,
    background: color.paper,
    card: color.paper,
    text: color.ink,
    border: color.rule,
    notification: color.rose,
  },
  fonts: {
    regular: { fontFamily: font.body, fontWeight: '400' },
    medium: { fontFamily: font.bodyMedium, fontWeight: '500' },
    bold: { fontFamily: font.bodyMedium, fontWeight: '500' },
    heavy: { fontFamily: font.bodyMedium, fontWeight: '500' },
  },
};

/** Runs the sync cycle (health, plan, streak, notifications) on launch and on every foreground. */
function Lifecycle() {
  const { runCycle } = useApp();
  const last = useRef(0);

  useEffect(() => {
    const go = () => {
      const now = Date.now();
      if (now - last.current < 15000) return;
      last.current = now;
      void runCycle();
    };
    go();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') go();
    });
    // Back online after a Wi-Fi drop: sync again so the plan and totals catch up.
    let wasOnline: boolean | null = null;
    const unsubNet = NetInfo.addEventListener((state) => {
      const online = !!state.isConnected && state.isInternetReachable !== false;
      if (wasOnline === false && online && AppState.currentState === 'active') go();
      wasOnline = online;
    });
    return () => {
      sub.remove();
      unsubNet();
    };
  }, [runCycle]);
  return null;
}

const { brainrot: _planSetsThis, ...thresholdsWithoutBrainrot } = config.nudgeThresholds;

/**
 * Waits for the sign-in state, then picks the first screen:
 * no cloud keys (development): Today after setup, else Welcome without accounts;
 * signed out: Welcome; signed in: Today after setup, else setup.
 */
/**
 * Finishes sign-up when the confirmation email's link opens the app (sukoon://auth/callback),
 * whether the app was closed (initial URL) or already open. On success the user goes on as after
 * Create account; an expired link sends them back to Welcome to try again.
 */
function AuthLinkHandler() {
  const { completeFromLink } = useAuth();
  const { reloadSettings, runCycle } = useApp();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    const handle = async (url: string | null | undefined) => {
      if (!url || !isAuthCallback(url) || handled.current === url) return;
      handled.current = url;
      const result = await completeFromLink(url);
      if (result.ok) {
        await routeAfterAuth('signUp', { reloadSettings, runCycle });
        return;
      }
      // A bad or expired link: someone signed out goes back to Welcome to try again; a guest
      // stays where they are and can send a new link from Settings.
      const session = await getSupabase()?.auth.getSession().catch(() => null);
      if (!session?.data.session) resetTo('Auth');
    };
    void Linking.getInitialURL().then(handle);
    const sub = Linking.addEventListener('url', ({ url }) => void handle(url));
    return () => sub.remove();
  }, [completeFromLink, reloadSettings, runCycle]);
  return null;
}

function Shell({ onboardingDone }: { onboardingDone: boolean }) {
  const { status } = useAuth();
  const resolved = status !== 'loading';

  useEffect(() => {
    if (resolved) void SplashScreen.hideAsync().catch(() => {});
  }, [resolved]);

  if (!resolved) return null;
  const initial = !config.cloudConfigured
    ? onboardingDone
      ? 'Tabs'
      : 'Auth'
    : status === 'signedOut'
      ? 'Auth'
      : onboardingDone
        ? 'Tabs'
        : 'Setup';
  return (
    <NavigationContainer ref={navigationRef} theme={navTheme} linking={linking}>
      <RootNavigator initial={initial} />
      <AuthLinkHandler />
    </NavigationContainer>
  );
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    [font.display]: Fraunces_300Light,
    [font.hero]: Fraunces_200ExtraLight,
    [font.displayMedium]: Fraunces_700Bold,
    [font.body]: Figtree_400Regular,
    [font.bodyMedium]: Figtree_500Medium,
    // Quran verses (opt-in, src/faith). OFL, from @expo-google-fonts/amiri.
    [font.arabic]: Amiri_400Regular,
  });
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    let stopModelAuth = () => {};
    (async () => {
      // Classifier settings for the native service, from .env (see .env.example).
      AccessibilityReader.setConfig({
        // Download links come from the model-url edge function; modelUrl is the dev server only.
        modelUrl: config.modelUrl,
        cloudUrl: config.supabaseUrl,
        cloudAnonKey: config.supabaseAnonKey,
        smolvlmLmSha256: config.smolvlmLmSha256,
        smolvlmMmprojSha256: config.smolvlmMmprojSha256,
        smolvlmThreads: config.smolvlmThreads,
        smolvlmQuestions: config.smolvlmQuestions,
        smolvlmBrainrotThreshold: config.smolvlmBrainrotThreshold,
        smolvlmAiThreshold: config.smolvlmAiThreshold,
        watchMinSeconds: config.watchMinSeconds,
        modelMinSeconds: config.modelMinSeconds,
        modelQueueMax: config.modelQueueMax,
        modelFrames: config.modelFrames,
        nudgesEnabled: config.nudgesEnabled,
        nudgeMaxPerDay: config.nudgeMaxPerDay,
        nudgeCooldownMin: config.nudgeCooldownMin,
        // The brainrot limit is left out here: AppState pushes the plan's limit (or this default).
        nudgeThresholds: thresholdsWithoutBrainrot,
      })
        .catch(() => {})
        // After the cloud keys are in, so a waiting model download can resume with the token.
        .then(() => {
          stopModelAuth = startModelAuthBridge();
        });
      try {
        await initDb();
        setSettings(await loadSettings());
      } catch {
        // Without a database the app still opens in setup with defaults.
        const { DEFAULT_SETTINGS } = await import('./src/db/settings');
        setSettings(DEFAULT_SETTINGS);
      }
    })();
    return () => stopModelAuth();
  }, []);

  const ready = (fontsLoaded || !!fontError) && settings != null;

  if (!ready || !settings) return null;

  return (
    // Error boundary: a render error shows a calm retry screen instead of a blank app.
    // Gesture handler root: the break games drag pieces and press-and-hold (src/breaks/games).
    <ErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <AuthProvider>
            <AppStateProvider initial={settings}>
              <StatusBar style="dark" />
              <Shell onboardingDone={settings.onboardingDone} />
              <Lifecycle />
            </AppStateProvider>
          </AuthProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}
