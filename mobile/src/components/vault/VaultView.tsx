import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TextInput, Pressable, Alert, ActivityIndicator } from 'react-native';
import { Lock, ShieldCheck, Fingerprint, Plus, Search, Copy, Eye, EyeOff, RefreshCw, KeyRound, X } from 'lucide-react-native';
import { useTheme } from '../../context/ThemeContext';
import { Button, buttonIconColor, buttonTextColor } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { Card } from '../ui/Card';
import { snackbar } from '../../services/snackbar';
import { audioService } from '../../services/audioService';
import { generatePassword, passphraseStrength } from '../../services/vault/vaultCrypto';
import { MIN_PASSPHRASE_LENGTH, VaultEntry, vaultStore } from '../../services/vault/vaultStore';
import { cn } from '../../utils/cn';
import { ink, inkMuted } from '../../utils/theme';
import { copySecret, markVaultActivity, useVault, useVaultGuards } from './useVault';

/** Everything in the Vault segment of Documents: set-up, unlock, and the entries. */
export const VaultView: React.FC = () => {
  const vault = useVault();
  const status = vault.getStatus();
  useVaultGuards(status === 'unlocked');

  return (
    <View onTouchStart={markVaultActivity} className="gap-3">
      {status === 'loading' && <ActivityIndicator color={ink[500]} className="py-16" />}
      {status === 'uninitialized' && <SetupForm />}
      {status === 'locked' && <LockedForm />}
      {status === 'unlocked' && <Unlocked />}
    </View>
  );
};

// ---------------------------------------------------------------------------------------

const Header: React.FC<{ icon: React.ReactNode; title: string; body: string }> = ({ icon, title, body }) => (
  <View className="items-center gap-2 py-4">
    <View className="w-14 h-14 rounded-3xl bg-ink-900 dark:bg-ink-100 items-center justify-center">{icon}</View>
    <Text accessibilityRole="header" className="text-lg font-jakarta-extrabold text-ink-900 dark:text-ink-100 mt-1">
      {title}
    </Text>
    <Text className="text-xs text-ink-600 dark:text-ink-400 text-center px-4">{body}</Text>
  </View>
);

function useBusy() {
  const [progress, setProgress] = useState<number | null>(null);
  const run = async (task: (onProgress: (f: number) => void) => Promise<void>) => {
    setProgress(0);
    try {
      await task(setProgress);
    } finally {
      setProgress(null);
    }
  };
  return { busy: progress !== null, progress: progress ?? 0, run };
}

const SetupForm: React.FC = () => {
  const isDark = useTheme().resolvedTheme === 'dark';
  const [pass, setPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const { busy, progress, run } = useBusy();
  const strength = passphraseStrength(pass);

  const submit = () => {
    if (pass.length < MIN_PASSPHRASE_LENGTH) return setError(`Use at least ${MIN_PASSPHRASE_LENGTH} characters.`);
    if (pass !== confirm) return setError('The two passphrases do not match.');
    setError('');
    run((onProgress) => vaultStore.create(pass, onProgress)).catch((e) => setError(e.message));
  };

  return (
    <View className="gap-3">
      <Header
        icon={<ShieldCheck size={26} color={isDark ? ink[900] : '#FFFFFF'} />}
        title="Set up your vault"
        body="Passwords and logins, encrypted on this phone with a master passphrase. Nothing is ever sent anywhere."
      />
      <Card className="gap-3">
        <Input label="Master passphrase" value={pass} onChangeText={setPass} secureTextEntry autoCapitalize="none" autoCorrect={false} placeholder="A phrase only you know" />
        {pass.length > 0 && (
          <Text className={cn('text-xs font-semibold', strength.score >= 3 ? 'text-emerald-700 dark:text-emerald-400' : strength.score === 2 ? 'text-amber-700 dark:text-amber-400' : 'text-rose-600 dark:text-rose-400')}>
            {strength.label}
          </Text>
        )}
        <Input label="Confirm passphrase" value={confirm} onChangeText={setConfirm} secureTextEntry autoCapitalize="none" autoCorrect={false} error={error} />
        <Text className="text-xs text-ink-600 dark:text-ink-400">
          Tip: four or more unrelated words is both strong and memorable.
        </Text>
        <View className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3">
          <Text className="text-xs font-bold text-amber-800 dark:text-amber-200">There is no reset.</Text>
          <Text className="text-xs text-amber-800 dark:text-amber-300 mt-0.5">
            The passphrase is not stored anywhere. If you forget it, the vault cannot be opened — by you or anyone else.
          </Text>
        </View>
        <Button onPress={submit} disabled={busy} size="lg">
          {busy ? <ActivityIndicator color={buttonIconColor('primary', isDark)} /> : <Lock size={16} color={buttonIconColor('primary', isDark)} />}
          <Text className={cn('text-sm font-bold', buttonTextColor.primary)}>
            {busy ? `Securing… ${Math.round(progress * 100)}%` : 'Create vault'}
          </Text>
        </Button>
      </Card>
    </View>
  );
};

const LockedForm: React.FC = () => {
  const isDark = useTheme().resolvedTheme === 'dark';
  const [pass, setPass] = useState('');
  const [error, setError] = useState('');
  const { busy, progress, run } = useBusy();
  const bio = vaultStore.isBiometricsEnabled();

  useEffect(() => {
    // Offer the fingerprint straight away; the passphrase field is right there if it fails.
    if (bio) vaultStore.unlockWithBiometrics();
  }, [bio]);

  const submit = () =>
    run((onProgress) => vaultStore.unlock(pass, onProgress))
      .then(() => audioService.triggerHaptic('success'))
      .catch((e) => {
        setError(e.message);
        audioService.triggerHaptic('medium');
      });

  return (
    <View className="gap-3">
      <Header
        icon={<Lock size={26} color={isDark ? ink[900] : '#FFFFFF'} />}
        title="Vault locked"
        body="Enter your master passphrase to view your logins."
      />
      <Card className="gap-3">
        <Input label="Master passphrase" value={pass} onChangeText={(t) => { setPass(t); setError(''); }} secureTextEntry autoCapitalize="none" autoCorrect={false} onSubmitEditing={submit} error={error} />
        <Button onPress={submit} disabled={busy || pass.length === 0} size="lg">
          {busy && <ActivityIndicator color={buttonIconColor('primary', isDark)} />}
          <Text className={cn('text-sm font-bold', buttonTextColor.primary)}>
            {busy ? `Unlocking… ${Math.round(progress * 100)}%` : 'Unlock'}
          </Text>
        </Button>
        {bio && (
          <Button variant="secondary" onPress={() => vaultStore.unlockWithBiometrics()}>
            <Fingerprint size={16} color={inkMuted(isDark)} />
            <Text className={cn('text-xs font-semibold', buttonTextColor.secondary)}>Use fingerprint / face</Text>
          </Button>
        )}
      </Card>
    </View>
  );
};

// ---------------------------------------------------------------------------------------

const Unlocked: React.FC = () => {
  const isDark = useTheme().resolvedTheme === 'dark';
  const entries = vaultStore.getEntries();
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<VaultEntry | 'new' | null>(null);
  const [showSettings, setShowSettings] = useState(false);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...entries].sort((a, b) => a.title.localeCompare(b.title));
    return q ? sorted.filter((e) => `${e.title} ${e.username} ${e.url}`.toLowerCase().includes(q)) : sorted;
  }, [entries, query]);

  return (
    <View className="gap-3">
      <View className="flex-row items-center gap-2">
        <View className="flex-1 justify-center">
          <View className="absolute left-3 z-10"><Search size={16} color={ink[500]} /></View>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search vault…"
            placeholderTextColor={ink[500]}
            accessibilityLabel="Search vault"
            className="w-full pl-9 pr-3 py-2.5 text-sm bg-surface dark:bg-surface-dark border border-ink-200 dark:border-ink-800 rounded-xl text-ink-900 dark:text-ink-100"
          />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Vault settings" onPress={() => setShowSettings(true)} className="w-11 h-11 items-center justify-center rounded-xl bg-ink-100 dark:bg-ink-800">
          <KeyRound size={18} color={inkMuted(isDark)} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Lock vault now" onPress={() => vaultStore.lock()} className="w-11 h-11 items-center justify-center rounded-xl bg-ink-100 dark:bg-ink-800">
          <Lock size={18} color={inkMuted(isDark)} />
        </Pressable>
      </View>

      <Button onPress={() => setEditing('new')}>
        <Plus size={16} color={buttonIconColor('primary', isDark)} />
        <Text className={cn('text-sm font-bold', buttonTextColor.primary)}>Add login</Text>
      </Button>

      {shown.length === 0 ? (
        <View className="py-12 items-center bg-ink-50 dark:bg-ink-800/30 rounded-3xl border border-ink-200/60 dark:border-ink-800">
          <ShieldCheck size={32} color={ink[500]} />
          <Text className="text-xs text-ink-600 dark:text-ink-400 mt-2">
            {query ? 'No logins match your search.' : 'Nothing saved yet.'}
          </Text>
        </View>
      ) : (
        shown.map((entry) => (
          <Pressable
            key={entry.id}
            onPress={() => setEditing(entry)}
            accessibilityRole="button"
            accessibilityLabel={`${entry.title}${entry.username ? `, ${entry.username}` : ''}`}
            accessibilityHint="Opens this login"
            className="flex-row items-center gap-3 p-3.5 rounded-2xl bg-surface dark:bg-surface-dark border border-ink-200/80 dark:border-ink-800 active:bg-ink-50 dark:active:bg-ink-800"
          >
            <View className="w-10 h-10 rounded-xl bg-accentPurple-bg dark:bg-accentPurple-deep items-center justify-center">
              <Text className="font-jakarta-extrabold text-base text-accentPurple-deep dark:text-accentPurple-bg">
                {entry.title.trim().charAt(0).toUpperCase() || '?'}
              </Text>
            </View>
            <View className="flex-1 min-w-0">
              <Text numberOfLines={1} className="text-sm font-semibold text-ink-900 dark:text-ink-100">{entry.title}</Text>
              <Text numberOfLines={1} className="text-xs text-ink-600 dark:text-ink-400">{entry.username || entry.url || '••••••••'}</Text>
            </View>
            <Pressable
              onPress={() => { copySecret(entry.password); audioService.triggerHaptic('light'); snackbar.show('Password copied. Clears in 30s.'); }}
              accessibilityRole="button"
              accessibilityLabel={`Copy password for ${entry.title}`}
              hitSlop={6}
              className="w-11 h-11 items-center justify-center rounded-full active:bg-ink-100 dark:active:bg-ink-700"
            >
              <Copy size={18} color={inkMuted(isDark)} />
            </Pressable>
          </Pressable>
        ))
      )}

      <EntryModal entry={editing} onClose={() => setEditing(null)} />
      <SettingsModal isOpen={showSettings} onClose={() => setShowSettings(false)} />
    </View>
  );
};

const EntryModal: React.FC<{ entry: VaultEntry | 'new' | null; onClose: () => void }> = ({ entry, onClose }) => {
  const isDark = useTheme().resolvedTheme === 'dark';
  const existing = entry && entry !== 'new' ? entry : null;
  const [f, setF] = useState({ title: '', username: '', password: '', url: '', notes: '' });
  const [reveal, setReveal] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (entry === null) return;
    setF(existing ? { title: existing.title, username: existing.username, password: existing.password, url: existing.url, notes: existing.notes } : { title: '', username: '', password: '', url: '', notes: '' });
    setReveal(false);
    setError('');
  }, [entry, existing]);

  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }));

  const save = async () => {
    if (!f.title.trim()) return setError('Give it a name, e.g. the site or app.');
    try {
      if (existing) await vaultStore.updateEntry(existing.id, { ...f, title: f.title.trim() });
      else await vaultStore.addEntry({ ...f, title: f.title.trim() });
      audioService.playSuccessTone();
      onClose();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const remove = async () => {
    if (!existing) return;
    const removed = await vaultStore.removeEntry(existing.id);
    onClose();
    if (removed) snackbar.showUndo('Login deleted', () => vaultStore.restoreEntry(removed));
  };

  return (
    <Modal isOpen={entry !== null} onClose={onClose} title={existing ? 'Login' : 'New login'} maxWidth="sm">
      <View className="gap-3">
        <Input label="Name" value={f.title} onChangeText={set('title')} placeholder="e.g. Netflix" error={error} />
        <View>
          <Input label="Username or email" value={f.username} onChangeText={set('username')} autoCapitalize="none" autoCorrect={false} />
          {!!f.username && <CopyButton label="Copy username" value={f.username} />}
        </View>
        <View>
          <Input label="Password" value={f.password} onChangeText={set('password')} secureTextEntry={!reveal} autoCapitalize="none" autoCorrect={false} />
          <View className="flex-row items-center gap-1 mt-1">
            <MiniButton label={reveal ? 'Hide password' : 'Show password'} onPress={() => setReveal((r) => !r)} icon={reveal ? <EyeOff size={16} color={inkMuted(isDark)} /> : <Eye size={16} color={inkMuted(isDark)} />} text={reveal ? 'Hide' : 'Show'} />
            <MiniButton label="Generate a strong password" onPress={() => { set('password')(generatePassword({ length: 20, symbols: true })); setReveal(true); }} icon={<RefreshCw size={16} color={inkMuted(isDark)} />} text="Generate" />
            {!!f.password && <CopyButton label="Copy password" value={f.password} inline />}
          </View>
        </View>
        <Input label="Website" value={f.url} onChangeText={set('url')} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        <Input label="Notes" value={f.notes} onChangeText={set('notes')} multiline numberOfLines={3} style={{ minHeight: 70, textAlignVertical: 'top' }} />
        <View className="flex-row gap-2 mt-1">
          {existing && (
            <Button variant="outline" onPress={remove} className="px-4">
              <Text className={cn('text-sm font-semibold text-rose-600 dark:text-rose-400')}>Delete</Text>
            </Button>
          )}
          <Button onPress={save} style={{ flex: 1 }}>
            <Text className={cn('text-sm font-bold', buttonTextColor.primary)}>Save</Text>
          </Button>
        </View>
      </View>
    </Modal>
  );
};

const MiniButton: React.FC<{ label: string; text: string; icon: React.ReactNode; onPress: () => void }> = ({ label, text, icon, onPress }) => (
  <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} className="flex-row items-center gap-1.5 px-3 h-10 rounded-xl bg-ink-100 dark:bg-ink-800 active:opacity-80">
    {icon}
    <Text className="text-xs font-semibold text-ink-700 dark:text-ink-300">{text}</Text>
  </Pressable>
);

const CopyButton: React.FC<{ label: string; value: string; inline?: boolean }> = ({ label, value, inline }) => {
  const isDark = useTheme().resolvedTheme === 'dark';
  return (
    <View className={inline ? undefined : 'mt-1 flex-row'}>
      <MiniButton
        label={label}
        text="Copy"
        icon={<Copy size={16} color={inkMuted(isDark)} />}
        onPress={() => { copySecret(value); audioService.triggerHaptic('light'); snackbar.show('Copied. Clears in 30s.'); }}
      />
    </View>
  );
};

const SettingsModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const isDark = useTheme().resolvedTheme === 'dark';
  const bio = vaultStore.isBiometricsEnabled();
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [error, setError] = useState('');
  const { busy, progress, run } = useBusy();

  const toggleBio = async () => {
    if (bio) return vaultStore.disableBiometrics();
    const ok = await vaultStore.enableBiometrics();
    if (!ok) Alert.alert('Not available', 'Set up a fingerprint or face unlock in your phone settings first.');
  };

  const change = () =>
    run((onProgress) => vaultStore.changePassphrase(cur, next, onProgress))
      .then(() => { setCur(''); setNext(''); setError(''); snackbar.show('Passphrase changed.'); onClose(); })
      .catch((e) => setError(e.message));

  const destroy = () =>
    Alert.alert('Delete the vault?', 'Every saved login is erased permanently. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete vault', style: 'destructive', onPress: () => { onClose(); vaultStore.destroy(); } },
    ]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Vault settings" maxWidth="sm">
      <View className="gap-4">
        <Pressable onPress={toggleBio} accessibilityRole="switch" accessibilityState={{ checked: bio }} className="flex-row items-center justify-between py-1">
          <View className="flex-row items-center gap-2 flex-1 pr-2">
            <Fingerprint size={18} color={inkMuted(isDark)} />
            <View className="flex-1">
              <Text className="text-sm font-semibold text-ink-900 dark:text-ink-100">Unlock with fingerprint / face</Text>
              <Text className="text-xs text-ink-600 dark:text-ink-400">The key is held by the phone's secure hardware.</Text>
            </View>
          </View>
          <Text className="text-xs font-bold text-ink-700 dark:text-ink-300">{bio ? 'On' : 'Off'}</Text>
        </Pressable>

        <View className="gap-2 pt-3 border-t border-ink-100 dark:border-ink-800">
          <Text className="text-xs font-bold uppercase tracking-wider text-ink-600 dark:text-ink-400">Change passphrase</Text>
          <Input label="Current passphrase" value={cur} onChangeText={setCur} secureTextEntry autoCapitalize="none" />
          <Input label="New passphrase" value={next} onChangeText={setNext} secureTextEntry autoCapitalize="none" error={error} />
          <Button variant="secondary" onPress={change} disabled={busy || !cur || !next}>
            <Text className={cn('text-sm font-semibold', buttonTextColor.secondary)}>{busy ? `Re-encrypting… ${Math.round(progress * 100)}%` : 'Change passphrase'}</Text>
          </Button>
        </View>

        <Button variant="outline" onPress={destroy}>
          <X size={16} color="#e11d48" />
          <Text className="text-sm font-semibold text-rose-600 dark:text-rose-400">Delete vault…</Text>
        </Button>
        <Text className="text-xs text-ink-600 dark:text-ink-400">
          The vault locks when you leave the app or after two idle minutes, and is hidden from screenshots. It is not included in backups or exports.
        </Text>
      </View>
    </Modal>
  );
};
