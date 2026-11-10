import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { Camera, Music2, Play } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';

import AccessibilityReader, { type ContentApp } from '../../../modules/accessibility-reader';
import { t } from '../../i18n';
import { resetTo, type SetupParamList } from '../../navigation/types';
import { useApp } from '../../state/AppState';
import { color, font, leading, space, text } from '../../theme';
import { Label } from '../../ui';
import { Card } from '../../ui/Card';
import { IconBadge } from '../../ui/IconBadge';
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
    await update('onboardingDone', true);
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
      secondaryLabel={t.common.back}
      onSecondary={() => navigation.goBack()}
    >
      <View style={styles.list}>
        {APPS.map((app) => (
          <Card key={app}>
            <View style={styles.line}>
              <IconBadge icon={APP_ICON[app]} fg={color.brassInk} bg={color.brassSoft} size={44} />
              <View style={styles.textCol}>
                <Text style={styles.name}>{t.apps[app]}</Text>
                <Label>{t.setup.apps.hints[app]}</Label>
              </View>
              <Switch
                accessibilityLabel={t.capture.readApp(t.apps[app])}
                accessibilityState={{ checked: enabled[app] }}
                value={enabled[app]}
                onValueChange={(v) => void toggle(app, v)}
                trackColor={{ false: color.paper3, true: color.brass }}
                thumbColor={color.surface}
              />
            </View>
          </Card>
        ))}
      </View>
    </SetupFrame>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48 },
  textCol: { flex: 1, gap: space['3xs'] },
  name: { fontFamily: font.displayMedium, fontSize: text.body, lineHeight: leading.body - 3, color: color.ink },
});
