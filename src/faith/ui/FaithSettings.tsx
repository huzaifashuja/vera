import { BookOpen, Info } from 'lucide-react-native';
import { Linking, StyleSheet } from 'react-native';

import { t } from '../../i18n';
import { useApp } from '../../state/AppState';
import { color, space } from '../../theme';
import { Label } from '../../ui';
import { ListGroup, ListItem, SectionHeader } from '../../ui/Widgets';
import { clearVerseHistory } from '../today';

/** Tanzil's terms ask for a link to tanzil.net with the text. */
const TANZIL_URL = 'https://tanzil.net';

/** Settings: the daily verse switch and the attribution line. */
export function FaithSettings() {
  const { settings, update } = useApp();
  const s = t.faith.settings;
  const setOn = async (on: boolean) => {
    await update('faithVerse', on);
    if (!on) await clearVerseHistory();
  };
  return (
    <>
      <SectionHeader title={s.section} />
      <ListGroup>
        <ListItem
          icon={BookOpen}
          fg={color.primaryInk}
          bg={color.primarySoft}
          title={s.toggle}
          subtitle={s.toggleHint}
          toggle={{ value: settings.faithVerse, onValueChange: (v) => void setOn(v) }}
        />
        <ListItem
          icon={Info}
          fg={color.primaryInk}
          bg={color.primarySoft}
          title={s.about}
          accessibilityLabel={`${s.about}. ${s.aboutBody}`}
          accessibilityHint={s.aboutA11yHint}
          onPress={() => void Linking.openURL(TANZIL_URL).catch(() => {})}
          chevron
        />
      </ListGroup>
      <Label style={styles.footnote}>{s.aboutBody}</Label>
    </>
  );
}

const styles = StyleSheet.create({
  footnote: { paddingHorizontal: space.md },
});
