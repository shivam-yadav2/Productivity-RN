/**
 * A single app-wide snackbar: a short message at the bottom of the screen, optionally with
 * one action — almost always "Undo".
 *
 * It exists so everyday deletes can be reversed instead of confirmed. The HIG's advice is
 * to avoid an alert for a common action that can be undone; a confirmation on every
 * delete is friction for the 99% of deletes that were intended, and no help for the one
 * that was not once "Delete" has been tapped by habit. Also used for brief confirmations
 * that used to be informational alerts.
 *
 * A plain module store rather than React state, so services and modals can show one
 * without a provider being threaded to them. `SnackbarHost` renders it.
 */
export interface SnackbarMessage {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

type Listener = (message: SnackbarMessage | null) => void;

let current: SnackbarMessage | null = null;
let nextId = 1;
const listeners = new Set<Listener>();

function emit() {
  listeners.forEach((l) => l(current));
}

export const snackbar = {
  show(message: string, action?: { label: string; onPress: () => void }): void {
    current = { id: nextId++, message, actionLabel: action?.label, onAction: action?.onPress };
    emit();
  },

  /** Shows "<message> · Undo"; `undo` runs at most once. */
  showUndo(message: string, undo: () => void): void {
    snackbar.show(message, { label: 'Undo', onPress: undo });
  },

  /** Hides the given message, unless a newer one has replaced it already. */
  dismiss(id?: number): void {
    if (!current || (id !== undefined && current.id !== id)) return;
    current = null;
    emit();
  },

  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    listener(current);
    return () => {
      listeners.delete(listener);
    };
  },
};
