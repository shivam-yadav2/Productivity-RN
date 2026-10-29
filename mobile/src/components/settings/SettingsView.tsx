import React, { useState } from 'react';
import { View, Text, Switch, Alert, Pressable } from 'react-native';
import { LockableModule } from '../../types';
import { useDatabaseTables } from '../../context/DatabaseContext';
import type { TableName } from '../../database/db';
import { useTheme } from '../../context/ThemeContext';
import { useSecurity } from '../../context/SecurityContext';
import { settingsRepository } from '../../database/repositories/settingsRepo';
import { backupService } from '../../services/backupService';
import { moneyManagerImport } from '../../services/moneyManagerImport';
import { Card } from '../ui/Card';
import { Button, buttonTextColor } from '../ui/Button';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { Spinner } from '../ui/Spinner';
import { SegmentedControl } from '../ui/SegmentedControl';
import {
  Moon,
  Sun,
  Lock,
  Download,
  Upload,
  FileSpreadsheet,
  FileUp,
  Trash2,
  Volume2,
  Vibrate,
  AlertTriangle,
  Fingerprint,
} from 'lucide-react-native';
import { audioService } from '../../services/audioService';
import { cn } from '../../utils/cn';
import { ink } from '../../utils/theme';

/** Every table this component reads, directly or through the services it calls. */
const TABLES: TableName[] = ['accounts', 'settings'];

interface SettingsViewProps {
  onOpenAccountsManager: () => void;
  onOpenCategoriesManager: () => void;
}

const LOCKABLE_MODULES: { value: LockableModule; label: string }[] = [
  { value: 'MONEY', label: 'Money' },
  { value: 'PRODUCTIVITY', label: 'Planner' },
  { value: 'DOCUMENTS', label: 'Documents' },
];

const AUTO_LOCK_OPTIONS = [
  { label: 'Immediately', value: '0' },
  { label: 'After 1 minute', value: '1' },
  { label: 'After 5 minutes', value: '5' },
  { label: 'After 15 minutes', value: '15' },
  { label: 'After 1 hour', value: '60' },
];

const CURRENCY_OPTIONS = [
  { label: 'INR (₹ Indian Rupee)', value: 'INR' },
  { label: 'USD ($ US Dollar)', value: 'USD' },
  { label: 'EUR (€ Euro)', value: 'EUR' },
  { label: 'GBP (£ British Pound)', value: 'GBP' },
  { label: 'AED (د.إ UAE Dirham)', value: 'AED' },
  { label: 'CAD ($ Canadian Dollar)', value: 'CAD' },
  { label: 'AUD ($ Australian Dollar)', value: 'AUD' },
  { label: 'JPY (¥ Japanese Yen)', value: 'JPY' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  onOpenAccountsManager,
  onOpenCategoriesManager,
}) => {
  const db = useDatabaseTables(TABLES);
  const { theme, setTheme } = useTheme();
  const { hasPin, setPin, removePin, isBiometricsAvailable } = useSecurity();

  const [newPinInput, setNewPinInput] = useState('');
  const [showPinSetup, setShowPinSetup] = useState(false);
  const [pinError, setPinError] = useState('');
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [isImportingMM, setIsImportingMM] = useState(false);

  const accountOptions = Object.values(db.accounts).map((acc) => ({ label: acc.name, value: acc.id }));

  const handleUpdateSetting = (key: any, value: any) => {
    settingsRepository.update({ [key]: value });
    audioService.triggerHaptic('light');
  };

  const handleSetPinSubmit = () => {
    if (newPinInput.length !== 4 || !/^\d{4}$/.test(newPinInput)) {
      setPinError('PIN must be exactly 4 digits');
      return;
    }
    setPin(newPinInput);
    setShowPinSetup(false);
    setNewPinInput('');
    setPinError('');
    audioService.playSuccessTone();
  };

  const handleRemovePin = () => {
    removePin();
    audioService.triggerHaptic('medium');
  };

  const handleExportJSON = async () => {
    await backupService.exportJSON();
    audioService.triggerHaptic('medium');
  };

  const handleExportCSV = async () => {
    await backupService.exportTransactionsCSV();
    audioService.triggerHaptic('medium');
  };

  const handleImport = async () => {
    const result = await backupService.pickAndImportBackup();
    if (result.success) {
      audioService.playSuccessTone();
    }
    Alert.alert(result.success ? 'Success' : 'Import Failed', result.message);
  };

  const handleImportMoneyManager = async () => {
    setIsImportingMM(true);
    try {
      const result = await moneyManagerImport.pickAndImportMoneyManager();
      if (result.success) audioService.playSuccessTone();
      Alert.alert(result.success ? 'Import Complete' : 'Import Failed', result.message);
    } finally {
      setIsImportingMM(false);
    }
  };

  const toggleModuleLock = (module: LockableModule) => {
    const current = db.settings.lockedModules ?? [];
    const next = current.includes(module)
      ? current.filter((m) => m !== module)
      : [...current, module];
    settingsRepository.update({ lockedModules: next });
    audioService.triggerHaptic('light');
  };

  const handleFactoryReset = async () => {
    await backupService.resetDatabase();
    setShowResetConfirm(false);
    audioService.triggerHaptic('medium');
  };

  return (
    <View className="flex-col gap-5 pb-8">
      {/* Visual & Audio Preferences */}
      <Card>
        <Text className="text-xs font-bold uppercase tracking-wider text-ink-600 dark:text-ink-500 mb-3">
          Appearance & Feedback
        </Text>

        {/* System first and by default: the HIG's advice is to follow the phone's own
            appearance setting, so people are not managing light/dark in two places. */}
        <View className="py-1.5 pb-3 border-b border-ink-100 dark:border-ink-800 gap-2">
          <View className="flex-row items-center gap-2">
            {theme === 'dark' ? <Moon size={16} color="#818cf8" /> : <Sun size={16} color="#f59e0b" />}
            <Text className="text-xs font-semibold text-ink-800 dark:text-ink-200">Appearance</Text>
          </View>
          <SegmentedControl
            size="sm"
            segments={[
              { key: 'system', label: 'System' },
              { key: 'light', label: 'Light' },
              { key: 'dark', label: 'Dark' },
            ]}
            value={theme}
            onChange={setTheme}
            accessibilityLabel="Appearance"
          />
        </View>

        <View className="flex-row items-center justify-between py-1.5 border-b border-ink-100 dark:border-ink-800">
          <View className="flex-row items-center gap-2">
            <Volume2 size={16} color={ink[500]} />
            <Text className="text-xs font-semibold text-ink-800 dark:text-ink-200">Sound Effects</Text>
          </View>
          <Switch
            accessibilityLabel="Sound effects"
            value={db.settings.soundEnabled}
            onValueChange={(v) => handleUpdateSetting('soundEnabled', v)}
          />
        </View>

        <View className="flex-row items-center justify-between py-1.5">
          <View className="flex-row items-center gap-2">
            <Vibrate size={16} color={ink[500]} />
            <Text className="text-xs font-semibold text-ink-800 dark:text-ink-200">Haptic Feedback</Text>
          </View>
          <Switch
            accessibilityLabel="Haptic feedback"
            value={db.settings.hapticEnabled !== false}
            onValueChange={(v) => handleUpdateSetting('hapticEnabled', v)}
          />
        </View>
      </Card>

      {/* Currency & Financial Configuration */}
      <Card>
        <Text className="text-xs font-bold uppercase tracking-wider text-ink-600 dark:text-ink-500 mb-3">
          Finance Configuration
        </Text>

        <View className="pb-3 border-b border-ink-100 dark:border-ink-800">
          <Select
            label="Primary Currency"
            value={db.settings.currency || 'INR'}
            onChange={(v) => handleUpdateSetting('currency', v)}
            options={CURRENCY_OPTIONS}
          />
        </View>

        <View className="py-3 border-b border-ink-100 dark:border-ink-800">
          <Select
            label="Default Account"
            value={db.settings.defaultAccountId || ''}
            onChange={(v) => handleUpdateSetting('defaultAccountId', v)}
            options={accountOptions}
          />
        </View>

        <View className="flex-row gap-2 pt-1">
          <View className="flex-1">
            <Button variant="outline" size="sm" onPress={onOpenAccountsManager}>
              <Text className={cn('text-xs font-semibold', buttonTextColor.outline)}>Manage Accounts</Text>
            </Button>
          </View>
          <View className="flex-1">
            <Button variant="outline" size="sm" onPress={onOpenCategoriesManager}>
              <Text className={cn('text-xs font-semibold', buttonTextColor.outline)}>Manage Categories</Text>
            </Button>
          </View>
        </View>
      </Card>

      {/* Security & App Lock */}
      <Card>
        <Text className="text-xs font-bold uppercase tracking-wider text-ink-600 dark:text-ink-500 mb-3">
          Security & Privacy
        </Text>

        <View className="flex-row items-center justify-between py-1.5 border-b border-ink-100 dark:border-ink-800">
          <View className="flex-row items-center gap-2 flex-1 pr-2">
            <Lock size={16} color={ink[500]} />
            <View>
              <Text className="text-xs font-semibold text-ink-800 dark:text-ink-200">App PIN Lock</Text>
              <Text className="text-[11px] text-ink-600 dark:text-ink-400">
                {hasPin ? 'PIN protection active' : 'No PIN configured'}
              </Text>
            </View>
          </View>

          {hasPin ? (
            <Button variant="ghost" size="sm" onPress={handleRemovePin}>
              <Text className="text-xs text-rose-600 font-semibold">Remove PIN</Text>
            </Button>
          ) : (
            <Button size="sm" onPress={() => setShowPinSetup(!showPinSetup)}>
              <Text className={cn('text-xs font-semibold', buttonTextColor.primary)}>Set PIN</Text>
            </Button>
          )}
        </View>

        {hasPin && (
          <View className="py-3 border-b border-ink-100 dark:border-ink-800">
            <Text className="text-xs font-semibold text-ink-700 dark:text-ink-300 mb-2">
              Lock individual tabs
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {LOCKABLE_MODULES.map((m) => {
                const locked = (db.settings.lockedModules ?? []).includes(m.value);
                return (
                  <Pressable
                    key={m.value}
                    onPress={() => toggleModuleLock(m.value)}
                    className={cn(
                      'px-3 py-2 rounded-xl border',
                      locked
                        ? 'bg-ink-900 dark:bg-ink-100 border-ink-900 dark:border-ink-100'
                        : 'bg-surface dark:bg-surface-dark border-ink-200 dark:border-ink-700'
                    )}
                  >
                    <Text
                      className={cn(
                        'text-xs font-semibold',
                        locked ? 'text-white dark:text-ink-900' : 'text-ink-700 dark:text-ink-300'
                      )}
                    >
                      {m.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text className="text-[11px] text-ink-600 dark:text-ink-400 mt-1.5">
              Asks for your PIN when opening that tab. Re-locks when you close the app.
            </Text>
          </View>
        )}

        {hasPin && (
          <View className="py-3 border-b border-ink-100 dark:border-ink-800">
            <Select
              label="Auto-lock after"
              value={String(db.settings.autoLockMinutes ?? 5)}
              onChange={(v) => handleUpdateSetting('autoLockMinutes', Number(v))}
              options={AUTO_LOCK_OPTIONS}
            />
            <Text className="text-[11px] text-ink-600 dark:text-ink-400 mt-1.5">
              Locks when you return to the app after being away this long.
            </Text>
          </View>
        )}

        {showPinSetup && (
          <View className="p-3 mt-3 bg-ink-50 dark:bg-ink-800/60 rounded-xl border border-ink-200 dark:border-ink-700 flex-col gap-2">
            <Text className="text-xs font-medium text-ink-700 dark:text-ink-300">Enter a 4-digit PIN:</Text>
            <View className="flex-row items-center gap-2">
              <View className="w-24">
                <Input
                  keyboardType="number-pad"
                  secureTextEntry
                  maxLength={4}
                  value={newPinInput}
                  onChangeText={(v) => {
                    setNewPinInput(v.replace(/[^0-9]/g, ''));
                    setPinError('');
                  }}
                  placeholder="••••"
                  className="text-center tracking-widest font-mono"
                  autoFocus
                />
              </View>
              <Button size="sm" onPress={handleSetPinSubmit}>
                <Text className={cn('text-xs font-semibold', buttonTextColor.primary)}>Save</Text>
              </Button>
              <Button variant="ghost" size="sm" onPress={() => setShowPinSetup(false)}>
                <Text className={cn('text-xs font-semibold', buttonTextColor.ghost)}>Cancel</Text>
              </Button>
            </View>
            {pinError ? <Text className="text-xs text-rose-500 font-medium">{pinError}</Text> : null}
          </View>
        )}

        <View className="flex-row items-center justify-between py-1.5 mt-1">
          <View className="flex-row items-center gap-2 flex-1 pr-2">
            <Fingerprint size={16} color={ink[500]} />
            <View>
              <Text className="text-xs font-semibold text-ink-800 dark:text-ink-200">Biometric Unlock</Text>
              <Text className="text-[11px] text-ink-600 dark:text-ink-400">
                {isBiometricsAvailable ? 'Fingerprint / Face ID available' : 'No biometric hardware enrolled'}
              </Text>
            </View>
          </View>
          <Switch
            accessibilityLabel="Biometric unlock"
            value={Boolean(db.settings.biometricsEnabled)}
            onValueChange={(v) => handleUpdateSetting('biometricsEnabled', v)}
            disabled={!isBiometricsAvailable}
          />
        </View>
      </Card>

      {/* Backup, Export & Restore */}
      <Card>
        <Text className="text-xs font-bold uppercase tracking-wider text-ink-600 dark:text-ink-500 mb-3">
          Data Ownership & Backup
        </Text>

        <Text className="text-xs text-ink-600 dark:text-ink-400 mb-3">
          Your data never leaves your device. Export regular backups to retain full offline ownership.
        </Text>

        <View className="flex-row items-start gap-2 p-2.5 mb-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900">
          <AlertTriangle size={13} color="#d97706" />
          <Text className="text-[11px] text-amber-800 dark:text-amber-300 flex-1">
            Backups cover everything except your saved documents — those are real files on
            this device, not data, so they aren't inside the JSON. Copy them off separately
            before switching phones.
          </Text>
        </View>

        <View className="flex-row gap-2">
          <View className="flex-1">
            <Button variant="outline" size="sm" onPress={handleExportJSON}>
              <Download size={16} color="#2563eb" />
              <Text className={cn('text-xs font-semibold ml-1', buttonTextColor.outline)}>Export JSON</Text>
            </Button>
          </View>
          <View className="flex-1">
            <Button variant="outline" size="sm" onPress={handleExportCSV}>
              <FileSpreadsheet size={16} color="#059669" />
              <Text className={cn('text-xs font-semibold ml-1', buttonTextColor.outline)}>Export CSV</Text>
            </Button>
          </View>
        </View>

        <View className="pt-3 mt-3 border-t border-ink-100 dark:border-ink-800 flex-row items-center justify-between">
          <View className="flex-col flex-1 pr-2">
            <Text className="text-xs font-semibold text-ink-800 dark:text-ink-200">Restore Database</Text>
            <Text className="text-[11px] text-ink-600 dark:text-ink-400">Import a previously exported JSON backup</Text>
          </View>

          <Button variant="secondary" size="sm" onPress={handleImport}>
            <Upload size={14} color={ink[700]} />
            <Text className={cn('text-xs font-semibold ml-1', buttonTextColor.secondary)}>Select File</Text>
          </Button>
        </View>

        <View className="pt-3 mt-3 border-t border-ink-100 dark:border-ink-800 flex-row items-center justify-between">
          <View className="flex-col flex-1 pr-2">
            <Text className="text-xs font-semibold text-ink-800 dark:text-ink-200">
              Import from Money Manager
            </Text>
            <Text className="text-[11px] text-ink-600 dark:text-ink-400">
              Its Excel/CSV export. Missing accounts and categories are created automatically, and
              re-importing the same file will not duplicate rows.
            </Text>
          </View>

          <Button
            variant="secondary"
            size="sm"
            onPress={handleImportMoneyManager}
            disabled={isImportingMM}
          >
            {isImportingMM ? <Spinner size={14} color={ink[700]} /> : <FileUp size={14} color={ink[700]} />}
            <Text className={cn('text-xs font-semibold ml-1', buttonTextColor.secondary)}>
              {isImportingMM ? 'Importing…' : 'Import'}
            </Text>
          </Button>
        </View>
      </Card>

      {/* Danger Zone */}
      <Card className="border-rose-200 dark:border-rose-950 bg-rose-50/30 dark:bg-rose-950/10">
        <Text className="text-xs font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400 mb-3">
          Danger Zone
        </Text>

        {showResetConfirm ? (
          <View className="flex-col gap-2 p-3 bg-surface dark:bg-surface-dark rounded-xl border border-rose-300 dark:border-rose-800">
            <View className="flex-row items-center gap-2">
              <AlertTriangle size={16} color="#be123c" />
              <Text className="text-rose-700 dark:text-rose-400 text-xs font-bold flex-1">
                Are you sure you want to reset all data?
              </Text>
            </View>
            <Text className="text-[11px] text-ink-600 dark:text-ink-400">
              This permanently erases every transaction, task, habit, budget and recurring rule on
              this device. Accounts and categories return to their defaults. This cannot be undone —
              export a backup first if you need one.
            </Text>
            <View className="flex-row items-center gap-2 justify-end mt-1">
              <Button size="sm" variant="ghost" onPress={() => setShowResetConfirm(false)}>
                <Text className={cn('text-xs font-semibold', buttonTextColor.ghost)}>Cancel</Text>
              </Button>
              <Button size="sm" variant="danger" onPress={handleFactoryReset}>
                <Text className={cn('text-xs font-semibold', buttonTextColor.danger)}>Confirm Reset</Text>
              </Button>
            </View>
          </View>
        ) : (
          <View className="flex-row items-center justify-between">
            <View className="flex-col flex-1 pr-2">
              <Text className="text-xs font-semibold text-ink-800 dark:text-ink-200">
                Factory Reset Database
              </Text>
              <Text className="text-[11px] text-ink-600 dark:text-ink-500">Erase all records and start from a clean slate</Text>
            </View>
            <Button size="sm" variant="danger" onPress={() => setShowResetConfirm(true)}>
              <Trash2 size={14} color="#ffffff" />
              <Text className={cn('text-xs font-semibold ml-1', buttonTextColor.danger)}>Reset Data</Text>
            </Button>
          </View>
        )}
      </Card>
    </View>
  );
};
