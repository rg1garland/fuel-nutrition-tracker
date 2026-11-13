import Constants from 'expo-constants';

/** Where the Fuel server lives. Set EXPO_PUBLIC_API_URL when building; the default suits local development. */
export const API_URL: string = process.env.EXPO_PUBLIC_API_URL ?? (Constants.expoConfig?.extra as { apiUrl?: string } | undefined)?.apiUrl ?? 'http://localhost:8787';
