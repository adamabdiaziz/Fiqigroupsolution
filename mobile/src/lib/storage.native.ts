/**
 * Storage on the phone: sessions and small preferences.
 *
 * Normally this is expo-sqlite's localStorage, as the Expo Supabase guide
 * recommends. Some clients (an Expo Go that doesn't match the SDK, or a
 * development build made before expo-sqlite was added) don't contain the
 * SQLite native module. Loading it there crashes the whole app at startup,
 * so it is only loaded when the module is really present. Otherwise the app
 * keeps everything in memory: it works fully, it just forgets the sign-in
 * and saved items when it is closed.
 */
import { requireOptionalNativeModule } from 'expo';

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    clear: () => m.clear(),
    getItem: (k) => (m.has(k) ? m.get(k)! : null),
    key: (i) => Array.from(m.keys())[i] ?? null,
    removeItem: (k) => { m.delete(k); },
    setItem: (k, v) => { m.set(k, String(v)); },
  };
}

function pick(): Storage {
  if (requireOptionalNativeModule('ExpoSQLite')) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only when the native module exists
      require('expo-sqlite/localStorage/install');
      if (globalThis.localStorage) return globalThis.localStorage;
    } catch { /* fall through to memory */ }
  }
  console.warn('[fiqi] expo-sqlite is not in this app client; using in-memory storage (sign-in is not kept after closing).');
  return memoryStorage();
}

export const authStorage = pick();
