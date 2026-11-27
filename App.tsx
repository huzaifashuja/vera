import { DefaultTheme, NavigationContainer, type Theme } from '@react-navigation/native';
import { Amiri_400Regular } from '@expo-google-fonts/amiri';
import { Figtree_400Regular, Figtree_500Medium } from '@expo-google-fonts/figtree';
import { Fraunces_200ExtraLight, Fraunces_300Light, Fraunces_700Bold } from '@expo-google-fonts/fraunces';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import NetInfo from '@react-native-community/netinfo';

import AccessibilityReader from './modules/accessibility-reader';
import { AuthProvider, useAuth } from './src/auth/AuthProvider';
import { config } from './src/config';
import { initDb } from './src/db';
import { initFirebase } from './src/firebase/init';
import { loadRemoteConfig } from './src/firebase/remoteConfig';
import { loadSettings, type Settings } from './src/db/settings';
import { RootNavigator } from './src/navigation/RootNavigator';
import { navigationRef } from './src/navigation/types';
import { AppStateProvider, useApp } from './src/state/AppState';
import { color, font } from './src/theme';
import { ErrorBoundary } from './src/ui/ErrorBoundary';

/**
 * vera:// links. The brainrot box and Lumi's notifications open vera://breaks?trigger=box
 * (or notification) to land on the break hub; the check-in boxes' Talk to Lumi opens
 * vera://lumi?entry=checkin_brainrot (or checkin_lying). Every other screen keeps its normal navigation.
 */
const linking = {
  prefixes: ['vera://'],
  config: {
    screens: {
      Breaks: 'breaks',
      Break: 'break/:id',
      // vera://lumi?entry=today&prompt=How%20am%20I%20doing&focus=1 (the screen checks each param again).
      Lumi: { path: 'lumi', parse: { focus: (v: string) => v === '1' || v === 'true' } },
    },
  },
};

void SplashScreen.preventAutoHideAsync().catch(() => {});

const navTheme: Theme = {
  ...DefaultTheme,
  dark: false,
  colors: {
    primary: color.primaryInk,
    background: color.paper,
    card: color.paper,
    text: color.ink,
    border: color.rule,
    notification: color.accent,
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
    // App Check first: Firebase AI Logic refuses calls without it. Before auth mounts.
    initFirebase();
    (async () => {
      // Classifier settings for the native service, from .env (see .env.example).
      AccessibilityReader.setConfig({
        watchMinSeconds: config.watchMinSeconds,
        modelMinSeconds: config.modelMinSeconds,
        modelQueueMax: config.modelQueueMax,
        modelFrames: config.modelFrames,
        nanoPreview: config.nanoPreview,
        sortEveryVideos: config.sortEveryVideos,
        sortMaxPerDay: config.sortMaxPerDay,
        sortNoticeMin: config.sortNoticeMin,
        nudgesEnabled: config.nudgesEnabled,
        nudgeMaxPerDay: config.nudgeMaxPerDay,
        nudgeCooldownMin: config.nudgeCooldownMin,
        // The brainrot limit is left out here: AppState pushes the plan's limit (or this default).
        nudgeThresholds: thresholdsWithoutBrainrot,
      })
        .catch(() => {});
      // Console values (Remote Config) over the .env defaults, once fetched. Not awaited: the app
      // never waits on the network to open.
      void loadRemoteConfig().then((o) => {
        if (Object.keys(o).length === 0) return;
        const { geminiModel: _plan, nudgeThresholds, ...rest } = o;
        AccessibilityReader.setConfig({
          ...rest,
          ...(nudgeThresholds ? { nudgeThresholds: { ...thresholdsWithoutBrainrot, ...nudgeThresholds } } : {}),
        }).catch(() => {});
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
