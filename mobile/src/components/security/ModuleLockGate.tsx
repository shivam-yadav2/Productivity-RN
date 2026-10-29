import React, { useState } from 'react';
import { View, Text, Pressable, useColorScheme } from 'react-native';
import { Lock, Fingerprint } from 'lucide-react-native';
import { LockableModule } from '../../types';
import { useDatabaseTables } from '../../context/DatabaseContext';
import type { TableName } from '../../database/db';
import { useSecurity } from '../../context/SecurityContext';
import { Input } from '../ui/Input';
import { audioService } from '../../services/audioService';
import { ink, accent } from '../../utils/theme';

/** Every table this component reads, directly or through the services it calls. */
const TABLES: TableName[] = ['settings'];

interface ModuleLockGateProps {
  module: LockableModule;
  label: string;
  children: React.ReactNode;
}

/**
 * An extra unlock in front of one tab.
 *
 * The app-wide PIN protects the app from someone picking up the phone; this protects one
 * module from someone you have already handed the unlocked phone to. Unlocking lasts for
 * the session only — it deliberately re-locks on relaunch, since a lock that silently
 * stops applying is worse than no lock.
 */
export const ModuleLockGate: React.FC<ModuleLockGateProps> = ({ module, label, children }) => {
  const db = useDatabaseTables(TABLES);
  const { hasPin, unlockWithPin, unlockWithBiometric, isBiometricsAvailable } = useSecurity();
  const isDark = useColorScheme() === 'dark';

  const [unlocked, setUnlocked] = useState(false);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const isLockedModule = (db.settings.lockedModules ?? []).includes(module);

  // Without a PIN there is nothing to verify against, so the setting cannot apply.
  if (!isLockedModule || !hasPin || unlocked) {
    return <>{children}</>;
  }

  const handlePinSubmit = async () => {
    const ok = await unlockWithPin(pin);
    if (ok) {
      setUnlocked(true);
      setPin('');
      setError('');
    } else {
      setError('Wrong PIN');
      setPin('');
    }
  };

  const handleBiometric = async () => {
    const ok = await unlockWithBiometric();
    if (ok) {
      setUnlocked(true);
      audioService.triggerHaptic('success');
    }
  };

  return (
    <View className="flex-1 items-center justify-center px-8">
      <View
        className="w-16 h-16 rounded-3xl items-center justify-center mb-5"
        style={{ backgroundColor: isDark ? accent.purple.deep : accent.purple.bg }}
      >
        <Lock size={26} color={isDark ? '#FFFFFF' : accent.purple.deep} />
      </View>

      <Text className="font-jakarta-extrabold text-lg text-ink-900 dark:text-ink-50">
        {label} is locked
      </Text>
      <Text className="text-xs text-ink-600 dark:text-ink-500 text-center mt-1.5 mb-6">
        Enter your PIN to open it. Stays unlocked until you close the app.
      </Text>

      <View className="w-32">
        <Input
          keyboardType="number-pad"
          secureTextEntry
          maxLength={4}
          value={pin}
          onChangeText={(v) => {
            setPin(v.replace(/[^0-9]/g, ''));
            setError('');
          }}
          onSubmitEditing={handlePinSubmit}
          placeholder="••••"
          className="text-center tracking-widest font-mono text-lg"
        />
      </View>

      {error ? <Text className="text-xs text-rose-500 font-semibold mt-2">{error}</Text> : null}

      <Pressable
        onPress={handlePinSubmit}
        disabled={pin.length !== 4}
        className="mt-4 px-6 py-3 rounded-2xl bg-ink-900 dark:bg-ink-100 active:opacity-90"
        style={{ opacity: pin.length === 4 ? 1 : 0.4 }}
      >
        <Text className="text-sm font-bold text-white dark:text-ink-900">Unlock</Text>
      </Pressable>

      {isBiometricsAvailable && (
        <Pressable
          onPress={handleBiometric}
          className="flex-row items-center gap-2 mt-4 px-4 py-2 rounded-xl active:bg-ink-100 dark:active:bg-ink-800"
        >
          <Fingerprint size={16} color={ink[500]} />
          <Text className="text-xs font-semibold text-ink-600 dark:text-ink-500">Use biometrics</Text>
        </Pressable>
      )}
    </View>
  );
};
