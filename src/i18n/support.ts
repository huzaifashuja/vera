/**
 * Strings for "someone you trust" and the crisis support card (src/support,
 * src/screens/lumi/SupportCard.tsx). Same rules as en.ts: sentence case, no exclamation marks, no
 * emoji, no em dashes, no joined-dot strings. Kind and plain; never alarming. The only phone
 * number ever named is 112, and only where it works (src/support/rules.ts).
 */
export const support = {
  setup: {
    title: 'Someone you trust',
    body:
      'If you ever tell Lumi you are in a really dark place, Lumi will offer to call or text this person for you. It could be a friend, a family member or anyone you would want to hear from.',
    privacy: 'Their name and number stay only on this phone. They are never sent to your account, to Lumi’s AI or to anyone else.',
    save: 'Save',
    notNow: 'Not now',
    later: 'You can add or change this any time in Settings, under Support.',
  },

  form: {
    name: 'Their name',
    namePlaceholder: 'For example, Sam',
    phone: 'Phone number',
    phonePlaceholder: 'Their mobile number',
    phoneHint: 'Digits and spaces, with + and the country code if you like.',
    nameMissing: 'Please add a name.',
    nameLong: 'Please use a shorter name.',
    phoneMissing: 'Please add a phone number.',
    phoneChars: 'Please use only digits, spaces and a + at the start.',
    phoneShort: 'This number looks too short.',
    phoneLong: 'This number looks too long.',
    saveFailed: 'This could not be saved just now. Please try again.',
  },

  settings: {
    section: 'Support',
    contactRow: 'Someone you trust',
    contactEmpty: 'Add someone Lumi can offer to call or text if you are in a dark place',
    contactSet: (name: string, phone: string) => `${name}, ${phone}`,
    dangerRow: 'If you are in danger',
    dangerEu: 'Call 112 for emergency services. You can also find a free crisis line where you live.',
    dangerOther: 'Call your local emergency number. You can also find a free crisis line where you live.',
    helplineHint: 'Opens findahelpline.com, a free directory of crisis lines by country',
  },

  editor: {
    title: 'Someone you trust',
    body: 'If you ever tell Lumi you are in a really dark place, Lumi will offer to call or text this person. Their details stay only on this phone.',
    back: 'Settings',
    save: 'Save',
    remove: 'Remove this person',
    removeConfirm: 'Remove them? Lumi will then only offer emergency services and crisis lines.',
    removeYes: 'Remove',
    cancel: 'Cancel',
  },

  card: {
    title: 'People who can help right now',
    call: (name: string) => `Call ${name}`,
    text: (name: string) => `Text ${name}`,
    emergency: (num: string) => `Call emergency services (${num})`,
    emergencyHint: 'Opens your phone app to call',
    localEmergency: 'In an emergency, call your local emergency number.',
    helpline: 'Find a crisis line near you',
    helplineHint: 'Opens findahelpline.com in your browser',
    add: 'Add someone you trust',
    addHint: 'Opens Settings to save a name and number on this phone',
    privacy: 'This stays on your phone.',
    openFailed: 'Your phone could not open that. Please dial the number yourself.',
  },
} as const;
