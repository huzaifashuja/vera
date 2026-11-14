import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { Switch } from 'react-native';
import { Camera, Music2, Play } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';

import AccessibilityReader, { type ContentApp } from '../../../modules/accessibility-reader';
import { t } from '../../i18n';
import { resetTo, type SetupParamList } from '../../navigation/types';
import { useApp } from '../../state/AppState';
import { color } from '../../theme';
import { ListGroup, ListItem } from '../../ui/Widgets';
import { SetupFrame } from './SetupFrame';

const APPS: ContentApp[] = ['instagram', 'youtube', 'tiktok'];

const APP_ICON: Record<ContentApp, LucideIcon> = { instagram: Camera, youtube: Play, tiktok: Music2 };

export default function AppsScreen({ navigation }: NativeStackScreenProps<SetupParamList, 'Apps'>) {
  const { update, runCycle } = useApp();
  const [enabled, setEnabled] = useState<Record<ContentApp, boolean>>({ instagram: true, youtube: true, tiktok: true });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    AccessibilityReader.getAppSettings()
      .then((s) => setEnabled(s.apps))
      .catch(() => {});
  }, []);

  const toggle = async (app: ContentApp, value: boolean) => {
    setEnabled((prev) => ({ ...prev, [app]: value }));
    try {
      await AccessibilityReader.setAppEnabled(app, value);
    } catch {
      setEnabled((prev) => ({ ...prev, [app]: !value }));
    }
  };

  const finish = async () => {
    setBusy(true);
    try {
      await update('onboardingDone', true);
    } catch {
      // Let the person try again rather than leave the button spinning.
      setBusy(false);
      return;
    }
    resetTo('Tabs');
    void runCycle();
  };

  return (
    <SetupFrame
      step={6}
      title={t.setup.apps.title}
      body={t.setup.apps.body}
      primaryLabel={t.setup.apps.finish}
      onPrimary={finish}
      primaryDisabled={busy}
      primaryLoading={busy}
      secondaryLabel={t.common.back}
      onSecondary={() => navigation.goBack()}
    >
      {/* One grouped list: three rows of the same kind read faster than three separate cards. */}
      <ListGroup>
        {APPS.map((app) => (
          <ListItem
            key={app}
            icon={APP_ICON[app]}
            fg={color.brassInk}
            bg={color.brassSoft}
            title={t.apps[app]}
            subtitle={t.setup.apps.hints[app]}
            right={
              <Switch
                accessibilityLabel={t.capture.readApp(t.apps[app])}
                accessibilityState={{ checked: enabled[app] }}
                value={enabled[app]}
                onValueChange={(v) => void toggle(app, v)}
                trackColor={{ false: color.paper3, true: color.brass }}
                thumbColor={color.surface}
              />
            }
          />
        ))}
      </ListGroup>
    </SetupFrame>
  );
}
