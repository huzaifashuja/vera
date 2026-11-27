import { StackActions } from '@react-navigation/native';

import { navigationRef, type RootParamList } from '../../navigation/types';

/**
 * Opens Lumi's chat from anywhere. When the chat is already in the stack (a break started from
 * Lumi, say), it goes back to that chat with the new params instead of stacking a second one.
 * [prompt] is sent once on open; [focus] raises the keyboard.
 */
export function openLumi(params: NonNullable<RootParamList['Lumi']> = {}) {
  if (!navigationRef.isReady()) return;
  const routes = navigationRef.getRootState()?.routes ?? [];
  if (routes.some((r) => r.name === 'Lumi')) navigationRef.dispatch(StackActions.popTo('Lumi', params));
  else navigationRef.navigate('Lumi', params);
}
