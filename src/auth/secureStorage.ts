import 'react-native-get-random-values';

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as aesjs from 'aes-js';
import * as SecureStore from 'expo-secure-store';

/**
 * Where supabase-js keeps the login session, encrypted. The Android Keystore (expo-secure-store)
 * only holds small values, so each value is encrypted with a random AES key: the key lives in
 * secure storage, the encrypted session in AsyncStorage. This is the pattern Supabase documents
 * for React Native.
 *
 * Sessions saved by older builds are plain text in AsyncStorage. They are still read once, so an
 * old anonymous account can be turned into a real one, and are encrypted on the next save.
 */
async function encrypt(key: string, value: string): Promise<string> {
  const aesKey = crypto.getRandomValues(new Uint8Array(256 / 8));
  const cipher = new aesjs.ModeOfOperation.ctr(aesKey, new aesjs.Counter(1));
  const encrypted = cipher.encrypt(aesjs.utils.utf8.toBytes(value));
  await SecureStore.setItemAsync(key, aesjs.utils.hex.fromBytes(aesKey));
  return aesjs.utils.hex.fromBytes(encrypted);
}

async function decrypt(key: string, value: string): Promise<string | null> {
  const aesKeyHex = await SecureStore.getItemAsync(key);
  if (!aesKeyHex) return value.startsWith('{') ? value : null; // an older, unencrypted session
  const cipher = new aesjs.ModeOfOperation.ctr(aesjs.utils.hex.toBytes(aesKeyHex), new aesjs.Counter(1));
  return aesjs.utils.utf8.fromBytes(cipher.decrypt(aesjs.utils.hex.toBytes(value)));
}

export const secureSessionStorage = {
  async getItem(key: string): Promise<string | null> {
    const stored = await AsyncStorage.getItem(key);
    if (!stored) return null;
    try {
      return await decrypt(key, stored);
    } catch {
      return null;
    }
  },
  async setItem(key: string, value: string): Promise<void> {
    await AsyncStorage.setItem(key, await encrypt(key, value));
  },
  async removeItem(key: string): Promise<void> {
    await AsyncStorage.removeItem(key);
    await SecureStore.deleteItemAsync(key);
  },
};
