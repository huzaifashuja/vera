import { I18nManager } from 'react-native';

import { en, type Strings } from './en';

/**
 * Strings for the current language. Only English ships now. To add Arabic, create ar.ts
 * with the same shape as en.ts and pick it here from the device locale.
 */
export const t: Strings = en;

/** RTL is allowed (layouts use start/end) but never forced. */
I18nManager.allowRTL(true);
export const isRTL = I18nManager.isRTL;
