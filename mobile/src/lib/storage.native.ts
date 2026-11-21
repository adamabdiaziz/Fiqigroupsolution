// Sessions on the phone: expo-sqlite's localStorage, as the Expo Supabase guide recommends.
import 'expo-sqlite/localStorage/install';

export const authStorage = globalThis.localStorage;
