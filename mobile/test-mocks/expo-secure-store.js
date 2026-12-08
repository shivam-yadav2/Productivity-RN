/** In-memory SecureStore; `canUseBiometricAuthentication` is true so that path is testable. */
const store = new Map();
module.exports = {
  canUseBiometricAuthentication: () => true,
  setItemAsync: async (k, v) => void store.set(k, v),
  getItemAsync: async (k) => (store.has(k) ? store.get(k) : null),
  deleteItemAsync: async (k) => void store.delete(k),
  __store: store,
};
