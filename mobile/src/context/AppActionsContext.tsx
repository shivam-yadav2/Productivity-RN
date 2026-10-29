import React, { createContext, useContext } from 'react';

/**
 * App-level actions any screen header can trigger without App.tsx threading a callback
 * through every screen's props. Search used to live in a global top bar; it now sits in
 * each screen's own header, so every screen needs a way to open it.
 */
interface AppActions {
  openSearch: () => void;
}

const AppActionsContext = createContext<AppActions | null>(null);

export const AppActionsProvider: React.FC<{ value: AppActions; children: React.ReactNode }> = ({
  value,
  children,
}) => <AppActionsContext.Provider value={value}>{children}</AppActionsContext.Provider>;

export function useAppActions(): AppActions {
  const ctx = useContext(AppActionsContext);
  if (!ctx) {
    throw new Error('useAppActions must be used within AppActionsProvider');
  }
  return ctx;
}
