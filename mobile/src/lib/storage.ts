import * as SecureStore from 'expo-secure-store';

// The Keychain on iOS and the Keystore on Android. The token never leaves this phone, not even in a backup.
const OPTIONS = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

export function readStored<Value>(key: string): Value | null {
  try {
    return JSON.parse(SecureStore.getItem(key, OPTIONS) ?? 'null') as Value | null;
  } catch {
    // After restoring a phone from a backup the old value cannot be decrypted.
    return null;
  }
}

export function store(key: string, value: unknown) {
  if (value === null) void SecureStore.deleteItemAsync(key, OPTIONS).catch(() => {});
  else SecureStore.setItem(key, JSON.stringify(value), OPTIONS);
}
