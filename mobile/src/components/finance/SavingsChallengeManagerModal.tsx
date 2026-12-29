import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, ScrollView, Alert } from 'react-native';
import { useDatabaseTables } from '../../context/DatabaseContext';
import type { TableName } from '../../database/db';
import { useTheme } from '../../context/ThemeContext';
import { savingsChallengeRepository } from '../../database/repositories/savingsChallengeRepo';
import { challengeStats, suggestNextNumber, challengeStreak, milestoneCrossed } from '../../services/savingsChallengeService';
import { syncChallengeReminder, cancelChallengeReminder } from '../../services/savingsReminderService';
import { snackbar } from '../../services/snackbar';
import { formatCurrency, toMajorUnits } from '../../utils/currency';
import { getTodayDateString } from '../../utils/date';
import { Modal } from '../ui/Modal';
import { Button, buttonIconColor, buttonTextColor } from '../ui/Button';
import { Input } from '../ui/Input';
import { DateField } from '../ui/DateField';
import { AnimatedBar } from '../ui/AnimatedBar';
import { audioService } from '../../services/audioService';
import { Scissors, Sliders, Plus, Trophy, Check, Trash2, Archive, Flame } from 'lucide-react-native';
import { accent, ink } from '../../utils/theme';

const UNIT_PRESETS = [1, 5, 10, 20];
const SALARY_PRESETS = [1, 5, 7, 10, 15, 25];

/** Every table this component reads, directly or through the services it calls. */
const TABLES: TableName[] = ['savingsChallenges', 'settings'];

interface SavingsChallengeManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/** A small pill toggle used across the settings form (amount / start / salary presets). */
const ChoiceChip: React.FC<{ label: string; selected: boolean; onPress: () => void }> = ({
  label,
  selected,
  onPress,
}) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    accessibilityState={{ selected }}
    className={
      selected
        ? 'px-3.5 py-2 rounded-full bg-ink-900 dark:bg-ink-100'
        : 'px-3.5 py-2 rounded-full bg-ink-100 dark:bg-ink-800 active:bg-ink-200 dark:active:bg-ink-700'
    }
  >
    <Text
      className={
        selected
          ? 'text-xs font-bold text-white dark:text-ink-900'
          : 'text-xs font-semibold text-ink-700 dark:text-ink-300'
      }
    >
      {label}
    </Text>
  </Pressable>
);

export const SavingsChallengeManagerModal: React.FC<SavingsChallengeManagerModalProps> = ({
  isOpen,
  onClose,
}) => {
  const db = useDatabaseTables(TABLES);
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';
  const challenge = savingsChallengeRepository.getActive();
  const currency = db.settings.currency || 'INR';

  const [isEditing, setIsEditing] = useState(false);

  // Settings-form fields
  const [name, setName] = useState('');
  const [totalStr, setTotalStr] = useState('365');
  const [unitStr, setUnitStr] = useState('1');
  const [salaryStr, setSalaryStr] = useState('');
  const [startDate, setStartDate] = useState(getTodayDateString());
  const [reminderOn, setReminderOn] = useState(false);
  const [reminderTime, setReminderTime] = useState('20:00');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const jan1 = `${new Date().getFullYear() + (new Date().getMonth() >= 6 ? 1 : 0)}-01-01`;

  // Auto-open the create form when there is no challenge yet.
  useEffect(() => {
    if (isOpen && !challenge) startCreate();
    if (!isOpen) setIsEditing(false);
    // Only react to open/close + whether a challenge exists.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, Boolean(challenge)]);

  function startCreate() {
    setName('');
    setTotalStr('365');
    setUnitStr('1');
    setSalaryStr('');
    setStartDate(getTodayDateString());
    setReminderOn(false);
    setReminderTime('20:00');
    setError('');
    setIsEditing(true);
  }

  function startEdit() {
    if (!challenge) return;
    setName(challenge.name);
    setTotalStr(String(challenge.totalNumbers));
    setUnitStr(String(toMajorUnits(challenge.unitMinor)));
    setSalaryStr(challenge.salaryDay ? String(challenge.salaryDay) : '');
    setStartDate(challenge.startDate || getTodayDateString());
    setReminderOn(Boolean(challenge.reminderTime));
    setReminderTime(challenge.reminderTime || '20:00');
    setError('');
    setIsEditing(true);
  }

  const handleSave = async () => {
    const total = Math.round(Number(totalStr));
    const unit = Number(unitStr);
    const salary = salaryStr.trim() ? Math.round(Number(salaryStr)) : undefined;
    const wantedTime = reminderOn ? reminderTime : undefined;

    if (!total || total < 1 || total > 1000) {
      setError('Enter how many numbers (1–1000)');
      return;
    }
    if (!unit || unit <= 0) {
      setError('Enter the amount per number');
      return;
    }
    if (salary != null && (isNaN(salary) || salary < 1 || salary > 31)) {
      setError('Salary day must be 1–31');
      return;
    }

    setSaving(true);
    try {
      const target = challenge
        ? savingsChallengeRepository.update(challenge.id, {
            name: name.trim() || challenge.name,
            totalNumbers: total,
            unitMinor: Math.max(1, Math.round(unit * 100)),
            salaryDay: salary,
            startDate,
            reminderTime: wantedTime,
          })
        : savingsChallengeRepository.create({
            name: name.trim() || undefined,
            totalNumbers: total,
            unitMajor: unit,
            salaryDay: salary,
            startDate,
          });

      // Schedule / cancel the daily reminder, then store its id on the challenge.
      const notifId = await syncChallengeReminder(
        target.id,
        wantedTime,
        challenge?.reminderNotificationId,
        target.name
      );
      savingsChallengeRepository.update(target.id, {
        reminderTime: wantedTime,
        reminderNotificationId: notifId,
      });

      audioService.playSuccessTone();
      setIsEditing(false);
    } catch (e: any) {
      setError(e?.message || 'Could not save challenge');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!challenge) return;
    Alert.alert(
      'Delete challenge?',
      'This permanently removes the challenge and every number you have cut.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void cancelChallengeReminder(challenge.reminderNotificationId);
            savingsChallengeRepository.delete(challenge.id);
            audioService.triggerHaptic('light');
            setIsEditing(false);
          },
        },
      ]
    );
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditing ? (challenge ? 'Challenge Settings' : 'New Savings Challenge') : 'Savings Challenge'}
      maxWidth="lg"
    >
      {isEditing ? (
        <View className="flex-col gap-4">
          <Input
            label="Name"
            placeholder="e.g., 365-Day Savings"
            value={name}
            onChangeText={setName}
          />
          <View className="flex-row gap-2">
            <View className="flex-1">
              <Input
                label="Numbers on the sheet"
                keyboardType="number-pad"
                value={totalStr}
                onChangeText={setTotalStr}
                placeholder="365"
              />
            </View>
            <View className="flex-1">
              <Input
                label="Amount per number (₹)"
                keyboardType="decimal-pad"
                value={unitStr}
                onChangeText={setUnitStr}
                placeholder="1"
              />
            </View>
          </View>

          {/* Amount presets — fewer keystrokes than typing. */}
          <View className="flex-row flex-wrap gap-2 -mt-1">
            {UNIT_PRESETS.map((v) => (
              <ChoiceChip
                key={v}
                label={`₹${v}`}
                selected={Number(unitStr) === v}
                onPress={() => setUnitStr(String(v))}
              />
            ))}
          </View>

          {/* Start date — most people begin on the 1st (or new year). */}
          <View className="flex-col gap-1.5">
            <Text className="text-xs font-semibold text-ink-700 dark:text-ink-300">Start date</Text>
            <View className="flex-row flex-wrap gap-2">
              <ChoiceChip
                label="Today"
                selected={startDate === getTodayDateString()}
                onPress={() => setStartDate(getTodayDateString())}
              />
              <ChoiceChip
                label={`1 Jan ${jan1.slice(0, 4)}`}
                selected={startDate === jan1}
                onPress={() => setStartDate(jan1)}
              />
            </View>
          </View>

          {/* Salary day quick-pick (optional). */}
          <View className="flex-col gap-1.5">
            <Text className="text-xs font-semibold text-ink-700 dark:text-ink-300">Salary day (optional)</Text>
            <View className="flex-row flex-wrap gap-2">
              <ChoiceChip label="None" selected={!salaryStr} onPress={() => setSalaryStr('')} />
              {SALARY_PRESETS.map((d) => (
                <ChoiceChip
                  key={d}
                  label={String(d)}
                  selected={salaryStr === String(d)}
                  onPress={() => setSalaryStr(String(d))}
                />
              ))}
              <ChoiceChip label="Last" selected={salaryStr === '31'} onPress={() => setSalaryStr('31')} />
            </View>
            <Text className="text-[11px] text-ink-600 dark:text-ink-400">
              Suggests big numbers just after payday, small ones at month-end.
            </Text>
          </View>

          {/* Daily reminder */}
          <View className="flex-col gap-2">
            <Pressable
              onPress={() => setReminderOn((v) => !v)}
              accessibilityRole="switch"
              accessibilityState={{ checked: reminderOn }}
              className="flex-row items-center justify-between p-3 rounded-2xl bg-ink-50 dark:bg-ink-800/50 border border-ink-200/70 dark:border-ink-800"
            >
              <View className="flex-row items-center gap-2 flex-1 pr-2">
                <Flame size={16} color={reminderOn ? accent.blue.base : ink[500]} />
                <View className="flex-1">
                  <Text className="text-sm font-semibold text-ink-900 dark:text-ink-100">Daily reminder</Text>
                  <Text className="text-[11px] text-ink-600 dark:text-ink-400">Nudge to cut today's number</Text>
                </View>
              </View>
              <View
                className="w-11 h-6 rounded-full p-0.5"
                style={{
                  backgroundColor: reminderOn ? accent.blue.base : isDark ? ink[700] : ink[200],
                  alignItems: reminderOn ? 'flex-end' : 'flex-start',
                }}
              >
                <View className="w-5 h-5 rounded-full bg-white" />
              </View>
            </Pressable>
            {reminderOn && (
              <DateField mode="time" label="Reminder time" value={reminderTime} onChange={setReminderTime} />
            )}
          </View>

          {error ? <Text className="text-xs text-rose-500 font-semibold">{error}</Text> : null}

          <View className="flex-row items-center justify-between gap-2 pt-2 border-t border-ink-100 dark:border-ink-800">
            <View className="flex-row gap-2">
              {challenge ? (
                <>
                  <Pressable
                    onPress={() => {
                      void cancelChallengeReminder(challenge.reminderNotificationId);
                      savingsChallengeRepository.setArchived(challenge.id, true);
                      audioService.triggerHaptic('light');
                      setIsEditing(false);
                    }}
                    className="p-2.5 rounded-xl bg-ink-100 dark:bg-ink-800 active:bg-ink-200 dark:active:bg-ink-700"
                    accessibilityLabel="Archive challenge"
                  >
                    <Archive size={16} color={ink[500]} />
                  </Pressable>
                  <Pressable
                    onPress={handleDelete}
                    className="p-2.5 rounded-xl bg-ink-100 dark:bg-ink-800 active:bg-ink-200 dark:active:bg-ink-700"
                    accessibilityLabel="Delete challenge"
                  >
                    <Trash2 size={16} color="#f43f5e" />
                  </Pressable>
                </>
              ) : null}
            </View>
            <View className="flex-row items-center gap-2">
              {challenge ? (
                <Button variant="ghost" onPress={() => setIsEditing(false)}>
                  <Text className={buttonTextColor.ghost}>Back</Text>
                </Button>
              ) : null}
              <Button variant="primary" onPress={handleSave} disabled={saving}>
                <Text className={buttonTextColor.primary}>
                  {saving ? 'Saving…' : challenge ? 'Save Changes' : 'Start Challenge'}
                </Text>
              </Button>
            </View>
          </View>
        </View>
      ) : challenge ? (
        <ChallengeBoard
          challengeId={challenge.id}
          currency={currency}
          isDark={isDark}
          onOpenSettings={startEdit}
        />
      ) : (
        <View className="py-10 items-center">
          <Scissors size={32} color={ink[500]} />
          <Text className="text-xs text-ink-600 dark:text-ink-400 mt-3 text-center px-6">
            Start a challenge to cut a number a day and watch your savings add up.
          </Text>
          <View className="mt-4">
            <Button variant="primary" onPress={startCreate}>
              <Plus size={16} color={buttonIconColor('primary', isDark)} />
              <Text className={buttonTextColor.primary}>Start Challenge</Text>
            </Button>
          </View>
        </View>
      )}
    </Modal>
  );
};

/** The live board — stats, today's pick, and the full grid of numbers to cut. */
const ChallengeBoard: React.FC<{
  challengeId: string;
  currency: string;
  isDark: boolean;
  onOpenSettings: () => void;
}> = ({ challengeId, currency, isDark, onOpenSettings }) => {
  // Re-read fresh each render so cuts reflect immediately.
  const challenge = savingsChallengeRepository.getById(challengeId);

  // Hooks run unconditionally (before any early return), reading the challenge optionally.
  const cutSet = useMemo(() => {
    const s = new Set<number>();
    for (const k of Object.keys(challenge?.cuts ?? {})) s.add(Number(k));
    return s;
  }, [challenge?.cuts]);

  const numbers = useMemo(
    () => Array.from({ length: challenge?.totalNumbers ?? 0 }, (_, i) => i + 1),
    [challenge?.totalNumbers]
  );

  // A stable tap handler (via a ref to the latest logic) so each memoised tile keeps its
  // reference across a cut — only the two tiles whose state changed re-render, not all 365.
  const toggleRef = useRef<(n: number) => void>(() => {});
  const onTile = useCallback((n: number) => toggleRef.current(n), []);

  if (!challenge) return null;

  const stats = challengeStats(challenge);
  const suggestion = suggestNextNumber(challenge);
  const streak = challengeStreak(challenge);
  const done = stats.remainingCount === 0;

  const toggle = (n: number) => {
    if (cutSet.has(n)) {
      savingsChallengeRepository.uncut(challenge.id, n);
      audioService.playSoftClick();
      return;
    }
    const before = stats.percent;
    const newSaved = stats.savedMinor + n * challenge.unitMinor;
    const after = stats.grandTotalMinor > 0 ? (newSaved / stats.grandTotalMinor) * 100 : 0;

    savingsChallengeRepository.cut(challenge.id, n);
    audioService.playSuccessTone();

    const milestone = milestoneCrossed(before, after);
    if (milestone != null) {
      audioService.triggerHaptic('success');
      snackbar.show(
        milestone >= 100
          ? '🏆 Challenge complete — every number cut!'
          : `🎉 ${milestone}% there · ${formatCurrency(newSaved, currency)} saved`
      );
    } else {
      audioService.triggerHaptic('light');
    }
  };
  toggleRef.current = toggle;

  const cutBg = accent.blue.base;
  const tileNeutral = isDark ? ink[800] : ink[100];
  const tileText = isDark ? ink[100] : ink[800];

  return (
    <View className="flex-col gap-4">
      {/* Stats */}
      <View className="flex-col gap-2">
        <View className="flex-row items-end justify-between">
          <View>
            <Text className="text-[11px] text-ink-600 dark:text-ink-400">Saved so far</Text>
            <Text className="text-2xl font-jakarta-extrabold text-ink-900 dark:text-ink-100">
              {formatCurrency(stats.savedMinor, currency)}
            </Text>
          </View>
          <View className="items-end">
            <Text className="font-mono text-[11px] text-ink-600 dark:text-ink-400">
              of {formatCurrency(stats.grandTotalMinor, currency)}
            </Text>
            <View className="flex-row items-center gap-2 mt-0.5">
              {streak > 0 && (
                <View className="flex-row items-center gap-0.5">
                  <Flame size={11} color={accent.orange.base} />
                  <Text className="text-[11px] font-bold text-ink-900 dark:text-ink-100">{streak}d</Text>
                </View>
              )}
              <Text className="text-[11px] text-ink-600 dark:text-ink-400">
                {stats.cutCount} / {stats.totalCount} cut
              </Text>
            </View>
          </View>
        </View>
        <AnimatedBar
          percent={stats.percent}
          trackClassName="h-1.5 bg-ink-200 dark:bg-ink-700 rounded-full"
          fillColor={cutBg}
        />
      </View>

      {/* Today's pick */}
      {done ? (
        <View className="flex-row items-center gap-2 p-3 rounded-2xl bg-ink-50 dark:bg-ink-800/50 border border-ink-200/70 dark:border-ink-800">
          <Trophy size={18} color={accent.orange.base} />
          <Text className="text-xs font-semibold text-ink-900 dark:text-ink-100">
            Every number cut — challenge complete!
          </Text>
        </View>
      ) : suggestion ? (
        <View className="flex-row items-center justify-between gap-2 p-3 rounded-2xl bg-ink-50 dark:bg-ink-800/50 border border-ink-200/70 dark:border-ink-800">
          <View className="flex-1 min-w-0 pr-1">
            <Text className="text-[11px] text-ink-600 dark:text-ink-400" numberOfLines={1}>
              Today's pick — {suggestion.reason}
            </Text>
            <Text className="text-sm font-bold text-ink-900 dark:text-ink-100">
              Cut #{suggestion.number} · {formatCurrency(suggestion.amountMinor, currency)}
            </Text>
          </View>
          <Button size="sm" variant="primary" onPress={() => toggle(suggestion.number)} className="shrink-0">
            <Scissors size={14} color={buttonIconColor('primary', isDark)} />
            <Text className={buttonTextColor.primary}>Cut</Text>
          </Button>
        </View>
      ) : null}

      {/* Header row for the grid */}
      <View className="flex-row items-center justify-between">
        <Text className="text-xs font-semibold text-ink-700 dark:text-ink-300">
          Tap a number to cut it
        </Text>
        <Pressable onPress={onOpenSettings} className="flex-row items-center gap-1 p-1.5 -mr-1.5 rounded-lg active:bg-ink-200/60 dark:active:bg-ink-700">
          <Sliders size={14} color={ink[500]} />
          <Text className="text-xs font-medium text-ink-600 dark:text-ink-400">Settings</Text>
        </Pressable>
      </View>

      {/* The sheet of numbers */}
      <ScrollView style={{ maxHeight: 340 }} showsVerticalScrollIndicator={false}>
        <View className="flex-row flex-wrap" style={{ gap: 6 }}>
          {numbers.map((n) => (
            <GridTile
              key={n}
              n={n}
              isCut={cutSet.has(n)}
              isSuggested={!cutSet.has(n) && suggestion?.number === n}
              cutBg={cutBg}
              tileNeutral={tileNeutral}
              tileText={tileText}
              onToggle={onTile}
            />
          ))}
        </View>
      </ScrollView>
    </View>
  );
};

/** One number cell. Memoised so a single cut re-renders only the tiles that changed,
 *  not all 365 — the tap handler (`onToggle`) is referentially stable from the board. */
const GridTile = React.memo(function GridTile({
  n,
  isCut,
  isSuggested,
  cutBg,
  tileNeutral,
  tileText,
  onToggle,
}: {
  n: number;
  isCut: boolean;
  isSuggested: boolean;
  cutBg: string;
  tileNeutral: string;
  tileText: string;
  onToggle: (n: number) => void;
}) {
  return (
    <Pressable
      onPress={() => onToggle(n)}
      accessibilityRole="button"
      accessibilityLabel={`Number ${n}${isCut ? ', cut' : ''}`}
      style={{
        width: 42,
        height: 38,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: isCut ? cutBg : tileNeutral,
        borderWidth: isSuggested ? 2 : 0,
        borderColor: isSuggested ? accent.blue.base : 'transparent',
      }}
    >
      {isCut ? (
        <Check size={16} color="#FFFFFF" />
      ) : (
        <Text style={{ fontSize: 12, fontWeight: '600', color: tileText }}>{n}</Text>
      )}
    </Pressable>
  );
});
