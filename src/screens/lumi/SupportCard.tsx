import { Globe, MessageSquareText, Phone, PhoneCall, UserRoundPlus } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import type { ToolCard } from '../../agent/types';
import { support } from '../../i18n/support';
import { navigationRef } from '../../navigation/types';
import { HELPLINE_URL, isDialable, smsUrl, telUrl } from '../../support/rules';
import { useSosContact } from '../../support/useSosContact';
import { color, font, hitTarget, leading, space, text, tracking } from '../../theme';
import { Button, Card } from '../../ui';

/**
 * Lumi's crisis support card (ToolCard type 'support', docs/AGENT.md crisis route). Big buttons:
 * call or text the user's trusted contact (saved on this phone only), call emergency services
 * (112 where it works on mobiles, otherwise no number is dialled), and find a crisis line
 * (findahelpline.com). With no contact saved it offers "Add someone you trust".
 *
 * The chat renders it with:  case 'support': return <SupportCard card={card} />;
 */
export type SupportCardData = Extract<ToolCard, { type: 'support' }>;

const s = support.card;

export function SupportCard({ card }: { card: SupportCardData }) {
  // A contact added after this reply (from the card's own "Add" button) shows up at once.
  const live = useSosContact();
  const name = card.contactName ?? live.contact?.name ?? null;
  const phone = card.contactPhone ?? live.contact?.phone ?? null;
  const dial = isDialable(card.emergency);
  const [failed, setFailed] = useState(false);

  const open = (url: string) => {
    setFailed(false);
    Linking.openURL(url).catch(() => setFailed(true));
  };

  return (
    <Card style={styles.card}>
      <Text style={styles.title} accessibilityRole="header">
        {s.title}
      </Text>
      <View style={styles.buttons}>
        {name && phone ? (
          <>
            <Button
              label={s.call(name)}
              icon={<PhoneCall size={20} color={color.onPrimary} />}
              onPress={() => open(telUrl(phone))}
              accessibilityLabel={s.call(name)}
              style={styles.button}
            />
            <Button
              variant="secondary"
              label={s.text(name)}
              icon={<MessageSquareText size={20} color={color.primaryInk} />}
              onPress={() => open(smsUrl(phone))}
              accessibilityLabel={s.text(name)}
              style={styles.button}
            />
          </>
        ) : null}
        {dial ? (
          <Button
            variant={name && phone ? 'secondary' : 'primary'}
            label={s.emergency(card.emergency)}
            icon={<Phone size={20} color={name && phone ? color.primaryInk : color.onPrimary} />}
            onPress={() => open(telUrl(card.emergency))}
            accessibilityLabel={s.emergency(card.emergency)}
            style={styles.button}
          />
        ) : (
          <Text style={styles.body}>{s.localEmergency}</Text>
        )}
        <Button
          variant="secondary"
          label={s.helpline}
          icon={<Globe size={20} color={color.primaryInk} />}
          onPress={() => open(card.helplineUrl || HELPLINE_URL)}
          accessibilityLabel={`${s.helpline}. ${s.helplineHint}`}
          style={styles.button}
        />
        {!name || !phone ? (
          <Button
            variant="secondary"
            label={s.add}
            icon={<UserRoundPlus size={20} color={color.primaryInk} />}
            onPress={() => {
              if (navigationRef.isReady()) navigationRef.navigate('SupportContact');
            }}
            accessibilityLabel={`${s.add}. ${s.addHint}`}
            style={[styles.button, styles.add]}
          />
        ) : null}
      </View>
      {failed ? (
        <Text style={styles.warn} accessibilityLiveRegion="polite">
          {s.openFailed}
        </Text>
      ) : null}
      <Text style={styles.note}>{s.privacy}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm },
  title: { fontFamily: font.displayMedium, fontSize: text.body, lineHeight: leading.body, color: color.ink, letterSpacing: tracking.head },
  buttons: { gap: space.xs },
  button: { minHeight: hitTarget + space.xs },
  add: { borderWidth: 0, backgroundColor: 'transparent' },
  body: { fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.ink2 },
  warn: { fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.warnInk },
  note: { fontFamily: font.body, fontSize: text.sm, lineHeight: leading.sm, color: color.muted },
});
