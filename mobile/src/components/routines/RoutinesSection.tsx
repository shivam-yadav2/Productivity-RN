import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, TextInput, Alert, useColorScheme } from 'react-native';
import { Moon, Plus, X, Play } from 'lucide-react-native';
import { Routine, DEFAULT_NIGHT_STEPS } from '../../types';
import { useDatabaseTables } from '../../context/DatabaseContext';
import type { TableName } from '../../database/db';
import { routineRepository } from '../../database/repositories/routineRepo';
import { syncRoutineAlarm, clearRoutineAlarm } from '../../services/routineService';
import { DateField } from '../ui/DateField';
import { audioService } from '../../services/audioService';
import { ink, accent } from '../../utils/theme';
import { cn } from '../../utils/cn';

/** Every table this component reads, directly or through the services it calls. */
const TABLES: TableName[] = ['routines'];

interface RoutinesSectionProps {
  onRunRoutine: (routine: Routine) => void;
}

const WIND_DOWN_OPTIONS = [0, 15, 30, 45];

/** Create and manage routines — an alarm with a checklist and a wind-down. */
export const RoutinesSection: React.FC<RoutinesSectionProps> = ({ onRunRoutine }) => {
  const db = useDatabaseTables(TABLES);
  const isDark = useColorScheme() === 'dark';

  const [isCreating, setIsCreating] = useState(false);
  const [name, setName] = useState('Night routine');
  const [time, setTime] = useState('23:15');
  const [windDown, setWindDown] = useState(30);
  const [stepsText, setStepsText] = useState(DEFAULT_NIGHT_STEPS.join('\n'));
  const [busy, setBusy] = useState(false);

  const routines = useMemo(
    () => routineRepository.getAll(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db.routines]
  );

  const handleCreate = async () => {
    if (busy) return;
    const steps = stepsText.split('\n').map((s) => s.trim()).filter(Boolean);
    if (steps.length === 0) {
      Alert.alert('Add a step', 'A routine needs at least one thing to do.');
      return;
    }

    setBusy(true);
    try {
      const created = routineRepository.create({ name, time, steps, windDownMinutes: windDown });
      await syncRoutineAlarm(created);
      audioService.playSuccessTone();
      setIsCreating(false);
    } catch (e: any) {
      Alert.alert('Could not create routine', e?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggle = async (routine: Routine) => {
    const updated = routineRepository.update(routine.id, { isEnabled: !routine.isEnabled });
    await syncRoutineAlarm(updated);
    audioService.triggerHaptic('light');
  };

  const handleDelete = (routine: Routine) => {
    Alert.alert('Delete routine?', `"${routine.name}" will stop ringing.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await clearRoutineAlarm(routine);
          routineRepository.delete(routine.id);
          audioService.triggerHaptic('light');
        },
      },
    ]);
  };

  return (
    <View className="flex flex-col gap-2">
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-1.5">
          <Moon size={14} color={ink[500]} />
          <Text className="text-[11px] font-bold uppercase tracking-wider text-ink-600 dark:text-ink-500">
            Routines ({routines.length})
          </Text>
        </View>
        <Pressable
          onPress={() => setIsCreating((v) => !v)}
          className="flex-row items-center gap-1 px-2 py-1 rounded-lg active:bg-ink-100 dark:active:bg-ink-800"
        >
          <Plus size={13} color={ink[500]} />
          <Text className="text-xs font-semibold text-ink-600 dark:text-ink-500">New</Text>
        </Pressable>
      </View>

      {isCreating && (
        <View className="flex-col gap-3 p-3.5 rounded-2xl bg-ink-50 dark:bg-ink-800/50 border border-ink-200 dark:border-ink-700">
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Routine name"
            placeholderTextColor={ink[500]}
            className="px-3 py-2 rounded-xl text-sm bg-surface dark:bg-surface-dark border border-ink-200 dark:border-ink-700 text-ink-900 dark:text-ink-100"
          />

          <DateField mode="time" label="Rings at" value={time} onChange={setTime} />

          <View className="flex-col gap-1.5">
            <Text className="text-xs font-semibold text-ink-700 dark:text-ink-300">
              Steps (one per line)
            </Text>
            <TextInput
              value={stepsText}
              onChangeText={setStepsText}
              multiline
              placeholder={'Lay out clothes\nWater bottle'}
              placeholderTextColor={ink[500]}
              className="px-3 py-2 rounded-xl text-sm min-h-[96px] bg-surface dark:bg-surface-dark border border-ink-200 dark:border-ink-700 text-ink-900 dark:text-ink-100"
              style={{ textAlignVertical: 'top' }}
            />
          </View>

          <View className="flex-col gap-1.5">
            <Text className="text-xs font-semibold text-ink-700 dark:text-ink-300">
              Wind-down after the checklist
            </Text>
            <View className="flex-row gap-2">
              {WIND_DOWN_OPTIONS.map((m) => (
                <Pressable
                  key={m}
                  onPress={() => setWindDown(m)}
                  className={cn(
                    'px-3 py-2 rounded-xl border',
                    windDown === m
                      ? 'bg-ink-900 dark:bg-ink-100 border-ink-900 dark:border-ink-100'
                      : 'bg-surface dark:bg-surface-dark border-ink-200 dark:border-ink-700'
                  )}
                >
                  <Text
                    className={cn(
                      'text-xs font-semibold',
                      windDown === m
                        ? 'text-white dark:text-ink-900'
                        : 'text-ink-700 dark:text-ink-300'
                    )}
                  >
                    {m === 0 ? 'None' : `${m} min`}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <Pressable
            onPress={handleCreate}
            disabled={busy}
            className="py-2.5 rounded-xl items-center bg-ink-900 dark:bg-ink-100 active:opacity-90"
          >
            <Text className="text-xs font-bold text-white dark:text-ink-900">
              {busy ? 'Creating…' : 'Create routine'}
            </Text>
          </Pressable>
        </View>
      )}

      {routines.length === 0 && !isCreating ? (
        <Text className="text-[11px] text-ink-600 dark:text-ink-400">
          A routine rings like an alarm, then walks you through a checklist before bed.
        </Text>
      ) : (
        routines.map((routine) => (
          <View
            key={routine.id}
            className={cn(
              'flex-row items-center gap-3 p-3.5 rounded-3xl border',
              routine.isEnabled
                ? 'bg-surface dark:bg-surface-dark border-ink-200 dark:border-ink-800'
                : 'bg-ink-50 dark:bg-ink-900/40 border-ink-100 dark:border-ink-800/60'
            )}
          >
            <View
              className="w-10 h-10 rounded-2xl items-center justify-center"
              style={{
                backgroundColor: routine.isEnabled
                  ? isDark
                    ? accent.purple.deep
                    : accent.purple.bg
                  : isDark
                    ? ink[800]
                    : ink[100],
              }}
            >
              <Moon
                size={18}
                color={routine.isEnabled ? (isDark ? '#FFFFFF' : accent.purple.deep) : ink[400]}
              />
            </View>

            <View className="flex-1 min-w-0">
              <Text
                numberOfLines={1}
                className={cn(
                  'text-sm font-bold',
                  routine.isEnabled
                    ? 'text-ink-900 dark:text-ink-100'
                    : 'text-ink-600 dark:text-ink-500'
                )}
              >
                {routine.name}
              </Text>
              <Text className="text-[11px] text-ink-600 dark:text-ink-500 mt-0.5" numberOfLines={1}>
                {routine.time} · {routine.steps.length} steps
                {routine.windDownMinutes > 0 ? ` · ${routine.windDownMinutes}m wind-down` : ''}
              </Text>
            </View>

            <Pressable
              onPress={() => onRunRoutine(routine)}
              hitSlop={6}
              accessibilityLabel="Run now"
              className="p-1.5 rounded-lg active:bg-ink-100 dark:active:bg-ink-800"
            >
              <Play size={15} color={ink[500]} />
            </Pressable>

            <Pressable
              onPress={() => handleToggle(routine)}
              hitSlop={6}
              accessibilityRole="switch"
              accessibilityState={{ checked: routine.isEnabled }}
            >
              <View
                className={cn(
                  'w-11 h-6 rounded-full p-0.5',
                  routine.isEnabled
                    ? 'bg-ink-900 dark:bg-ink-100 items-end'
                    : 'bg-ink-200 dark:bg-ink-700 items-start'
                )}
              >
                <View className="w-5 h-5 rounded-full bg-white dark:bg-ink-900" />
              </View>
            </Pressable>

            <Pressable
              onPress={() => handleDelete(routine)}
              hitSlop={6}
              accessibilityLabel="Delete routine"
              className="p-1.5 rounded-lg active:bg-rose-50 dark:active:bg-rose-950/40"
            >
              <X size={15} color={ink[500]} />
            </Pressable>
          </View>
        ))
      )}
    </View>
  );
};
