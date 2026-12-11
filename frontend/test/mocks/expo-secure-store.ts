/**
 * In-memory Jest mock for expo-secure-store (the Keychain / Keystore is native). Values
 * persist within a test and are cleared before every test by test/setup.ts. Each function
 * is a jest.fn(), so tests can assert calls or make one call fail with
 * `mockRejectedValueOnce`.
 */
const store = new Map<string, string>();

export const AFTER_FIRST_UNLOCK = 0;
export const AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY = 1;
export const ALWAYS = 2;
export const WHEN_PASSCODE_SET_THIS_DEVICE_ONLY = 3;
export const ALWAYS_THIS_DEVICE_ONLY = 4;
export const WHEN_UNLOCKED = 5;
export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = 6;

export const getItemAsync = jest.fn();
export const setItemAsync = jest.fn();
export const deleteItemAsync = jest.fn();
export const getItem = jest.fn();
export const setItem = jest.fn();
export const isAvailableAsync = jest.fn();
export const canUseBiometricAuthentication = jest.fn();

/** Direct access to the stored values, e.g. to seed a token before rendering. */
export const secureStoreValues = store;

export function resetSecureStoreMock(): void {
  store.clear();
  getItemAsync.mockImplementation(
    async (key: string) => store.get(key) ?? null,
  );
  setItemAsync.mockImplementation(async (key: string, value: string) => {
    store.set(key, value);
  });
  deleteItemAsync.mockImplementation(async (key: string) => {
    store.delete(key);
  });
  getItem.mockImplementation((key: string) => store.get(key) ?? null);
  setItem.mockImplementation((key: string, value: string) => {
    store.set(key, value);
  });
  isAvailableAsync.mockResolvedValue(true);
  canUseBiometricAuthentication.mockReturnValue(false);
}
