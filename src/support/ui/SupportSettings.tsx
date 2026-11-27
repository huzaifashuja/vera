import { Globe, LifeBuoy, UserRoundPlus, UsersRound } from 'lucide-react-native';
import { useMemo } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { support } from '../../i18n/support';
import { navigationRef } from '../../navigation/types';
import { color, space } from '../../theme';
import { ListGroup, ListItem, SectionHeader } from '../../ui';
import { deviceEmergency } from '../contact';
import { HELPLINE_URL } from '../rules';
import { useSosContact } from '../useSosContact';

/**
 * Settings > Support: someone you trust (add, edit, remove; phone only), and what to do if you
 * are in danger (112 where it works, otherwise your local emergency number, and the free helpline
 * directory). No number other than 112 is ever shown.
 */
export function SupportSettings() {
  const s = support.settings;
  const { contact } = useSosContact();
  const eu = useMemo(() => deviceEmergency().region === 'eu', []);

  return (
    <View style={styles.group}>
      <SectionHeader title={s.section} />
      <ListGroup>
        <ListItem
          icon={contact ? UsersRound : UserRoundPlus}
          fg={color.primaryInk}
          bg={color.primarySoft}
          title={s.contactRow}
          subtitle={contact ? s.contactSet(contact.name, contact.phone) : s.contactEmpty}
          onPress={() => navigationRef.navigate('SupportContact')}
          chevron
        />
        <ListItem
          icon={LifeBuoy}
          fg={color.accentInk}
          bg={color.accentSoft}
          title={s.dangerRow}
          subtitle={eu ? s.dangerEu : s.dangerOther}
        />
        <ListItem
          icon={Globe}
          fg={color.ink2}
          bg={color.paper2}
          title={support.card.helpline}
          subtitle={s.helplineHint}
          accessibilityHint={s.helplineHint}
          onPress={() => void Linking.openURL(HELPLINE_URL).catch(() => {})}
          chevron
        />
      </ListGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.sm },
});
