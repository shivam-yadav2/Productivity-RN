import { FocusSettings } from './productivity';

export type AppTheme = 'light' | 'dark' | 'system';
export type SecurityType = 'NONE' | 'PIN' | 'BIOMETRIC';

export type LockableModule = 'MONEY' | 'PRODUCTIVITY' | 'DOCUMENTS';

export interface AppSettings {
  currency: string;
  theme: AppTheme;
  securityType: SecurityType;
  pinHash?: string;
  autoLockMinutes: number;
  /**
   * Tabs that require an extra unlock even when the app itself is open. Only meaningful
   * while a PIN exists — without one there is nothing to check against.
   */
  lockedModules?: LockableModule[];
  defaultAccountId?: string;
  soundEnabled: boolean;
  hapticEnabled: boolean;
  biometricsEnabled?: boolean;
  pomodoroFocusDuration?: number;
  pomodoroBreakDuration?: number;
  pomodoroLongBreakDuration?: number;
  hasCompletedOnboarding: boolean;
  focusSettings: FocusSettings;
  appVersion: string;
}

export interface BackupData {
  version: number;
  exportedAt: string;
  metadata: {
    appName: string;
    version: string;
    device: string;
  };
  data: {
    accounts: any[];
    categories: any[];
    transactions: any[];
    budgets: any[];
    recurringTransactions: any[];
    tasks: any[];
    habits: any[];
    habitLogs: any[];
    focusSessions: any[];
    savingsGoals: any[];
    savingsChallenges: any[];
    debts: any[];
    notes: any[];
    reminders: any[];
    widgetConfigs: any[];
    routines: any[];
    settings: AppSettings;
  };
}
