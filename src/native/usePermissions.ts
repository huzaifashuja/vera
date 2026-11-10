import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, PermissionsAndroid, Platform } from 'react-native';

import AccessibilityReader from '../../modules/accessibility-reader';
import { getAvailability, getGrantedTypes, type HealthAvailability } from '../health';
import type { HealthOptIn } from '../db/settings';

export type PermissionSnapshot = {
  accessibility: boolean;
  usage: boolean;
  notifications: boolean;
  battery: boolean;
  healthAvailability: HealthAvailability;
  healthGranted: HealthOptIn;
};

const NONE: HealthOptIn = { steps: false, sleep: false, exercise: false, restingHr: false };

const initial: PermissionSnapshot = {
  accessibility: false,
  usage: false,
  notifications: false,
  battery: false,
  healthAvailability: 'unavailable',
  healthGranted: NONE,
};

async function safe<T>(task: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await task();
  } catch {
    return fallback;
  }
}

export async function checkNotifications(): Promise<boolean> {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return true;
  return safe(() => PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS), false);
}

export async function requestNotifications(): Promise<boolean> {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return true;
  const res = await safe(
    () => PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS),
    'denied' as const
  );
  return res === PermissionsAndroid.RESULTS.GRANTED;
}

/**
 * Current state of every permission Sukoon uses. Re-checks when the app returns to the
 * foreground, because the user grants most of them in system settings.
 */
export function usePermissions() {
  const [snap, setSnap] = useState<PermissionSnapshot>(initial);
  const [loaded, setLoaded] = useState(false);
  const alive = useRef(true);

  const refresh = useCallback(async () => {
    const [accessibility, usage, notifications, battery, healthAvailability, healthGranted] = await Promise.all([
      safe(() => AccessibilityReader.isServiceEnabled(), false),
      safe(() => AccessibilityReader.hasUsageAccess(), false),
      checkNotifications(),
      safe(() => AccessibilityReader.isIgnoringBatteryOptimizations(), false),
      getAvailability(),
      getGrantedTypes(),
    ]);
    if (!alive.current) return;
    setSnap({ accessibility, usage, notifications, battery, healthAvailability, healthGranted });
    setLoaded(true);
  }, []);

  useEffect(() => {
    alive.current = true;
    void refresh();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void refresh();
    });
    return () => {
      alive.current = false;
      sub.remove();
    };
  }, [refresh]);

  return { ...snap, loaded, refresh };
}
