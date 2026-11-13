import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

const KEY = 'fuel-session-v1';

/** Session token: the device keychain on iOS and Android, ordinary browser storage on the web (where there is no keychain). */
export async function loadToken(): Promise<string | null> {
  try {
    if (Platform.OS === 'web') return await AsyncStorage.getItem(KEY);
    const SecureStore = await import('expo-secure-store');
    return await SecureStore.getItemAsync(KEY);
  } catch {
    return null;
  }
}

export async function saveToken(token: string | null): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (token) await AsyncStorage.setItem(KEY, token);
      else await AsyncStorage.removeItem(KEY);
      return;
    }
    const SecureStore = await import('expo-secure-store');
    if (token) await SecureStore.setItemAsync(KEY, token);
    else await SecureStore.deleteItemAsync(KEY);
  } catch {
    /* a failure to remember the sign-in just means signing in again next time */
  }
}
