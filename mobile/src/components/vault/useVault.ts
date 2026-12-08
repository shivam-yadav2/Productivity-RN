import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as ScreenCapture from 'expo-screen-capture';
import { vaultStore } from '../../services/vault/vaultStore';

let initStarted = false;

/** Subscribes a component to the vault and starts loading it on first use. */
export function useVault() {
  useSyncExternalStore(vaultStore.subscribe, vaultStore.getVersion);
  useEffect(() => {
    if (initStarted) return;
    initStarted = true;
    vaultStore.init().catch(() => {
      initStarted = false;
    });
  }, []);
  return vaultStore;
}

/**
 * While the vault is open: lock the moment the app leaves the foreground, lock after a
 * stretch with no touches, and keep the contents out of screenshots and the recent-apps
 * thumbnail.
 */
export function useVaultGuards(unlocked: boolean, idleSeconds = 120) {
  useEffect(() => {
    if (!unlocked) return;
    ScreenCapture.preventScreenCaptureAsync('vault').catch(() => {});
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') vaultStore.lock();
    });
    return () => {
      sub.remove();
      ScreenCapture.allowScreenCaptureAsync('vault').catch(() => {});
    };
  }, [unlocked]);

  useEffect(() => {
    if (!unlocked) return;
    const timer = setInterval(() => {
      if (Date.now() - lastTouch > idleSeconds * 1000) vaultStore.lock();
    }, 5000);
    lastTouch = Date.now();
    return () => clearInterval(timer);
  }, [unlocked, idleSeconds]);
}

let lastTouch = Date.now();
/** Call from the vault's root onTouchStart so activity keeps it open. */
export const markVaultActivity = () => {
  lastTouch = Date.now();
};

const CLIPBOARD_CLEAR_MS = 30_000;
let clearTimer: ReturnType<typeof setTimeout> | null = null;

/** Copies a secret, then empties the clipboard after 30s if nothing else replaced it. */
export async function copySecret(value: string): Promise<void> {
  await Clipboard.setStringAsync(value);
  if (clearTimer) clearTimeout(clearTimer);
  clearTimer = setTimeout(async () => {
    try {
      if ((await Clipboard.getStringAsync()) === value) await Clipboard.setStringAsync('');
    } catch {
      // Reading the clipboard can be refused while backgrounded; nothing more to do.
    }
  }, CLIPBOARD_CLEAR_MS);
}
