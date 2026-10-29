import React, { useEffect, useMemo, useState } from 'react';
import { Modal, View, Text, Pressable, ScrollView, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, Moon, X } from 'lucide-react-native';
import { Routine } from '../../types';
import { useDatabaseTables } from '../../context/DatabaseContext';
import type { TableName } from '../../database/db';
import { routineRepository } from '../../database/repositories/routineRepo';
import { windDownSecondsRemaining } from '../../services/routineService';
import { audioService } from '../../services/audioService';
import { ink, accent } from '../../utils/theme';
import { cn } from '../../utils/cn';

/** Every table this component reads, directly or through the services it calls. */
const TABLES: TableName[] = ['routines'];

interface RoutineRunnerOverlayProps {
  routine: Routine | null;
  isOpen: boolean;
  onClose: () => void;
}

function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * The screen the night routine alarm leads to.
 *
 * Work the checklist, then a wind-down counts down to the moment the phone goes away.
 * Deliberately dark and near-empty: it appears at bedtime, and a bright busy screen is
 * the opposite of what the routine is for.
 */
export const RoutineRunnerOverlay: React.FC<RoutineRunnerOverlayProps> = ({
  routine,
  isOpen,
  onClose,
}) => {
  const db = useDatabaseTables(TABLES);
  const isDark = useColorScheme() === 'dark';
  const [remaining, setRemaining] = useState(0);

  // Read the live record so ticking a step re-renders from the table, not a stale prop.
  const live = useMemo(
    () => (routine ? db.routines[routine.id] ?? routine : null),
    [db.routines, routine]
  );

  const done = useMemo(
    () => (live ? routineRepository.getTodayProgress(live.id) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [live, db.routines]
  );

  const allDone = Boolean(live && live.steps.length > 0 && done.length >= live.steps.length);
  const windDownRunning = Boolean(live?.windDownEndsAtMs && remaining > 0);

  // Tick only while a countdown is actually running.
  useEffect(() => {
    if (!isOpen || !live?.windDownEndsAtMs) {
      setRemaining(0);
      return;
    }

    const sync = () => setRemaining(windDownSecondsRemaining(live));
    sync();
    const interval = setInterval(sync, 1000);
    return () => clearInterval(interval);
  }, [isOpen, live?.windDownEndsAtMs, live]);

  // Finishing the checklist starts the wind-down on its own — one less tap at bedtime.
  useEffect(() => {
    if (!live || !allDone || live.windDownEndsAtMs) return;
    if (live.windDownMinutes <= 0) return;
    routineRepository.beginWindDown(live.id);
    audioService.playSuccessTone();
  }, [live, allDone]);

  if (!live) return null;

  const handleToggle = (stepId: string) => {
    routineRepository.toggleStepDone(live.id, stepId);
    audioService.triggerHaptic('light');
  };

  const handleFinish = () => {
    routineRepository.endRun(live.id);
    onClose();
  };

  const windDownElapsed = allDone && live.windDownEndsAtMs != null && remaining === 0;

  return (
    <Modal visible={isOpen} animationType="fade" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: ink[950] }}>
        <View className="flex-row items-center justify-between px-4 py-3">
          <View className="flex-row items-center gap-2">
            <Moon size={16} color={accent.purple.bg} />
            <Text className="text-sm font-bold" style={{ color: ink[100] }}>
              {live.name}
            </Text>
          </View>
          <Pressable
            onPress={onClose}
            hitSlop={8}
            accessibilityLabel="Dismiss routine"
            className="p-2 rounded-xl"
          >
            <X size={18} color={ink[500]} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 8, flexGrow: 1 }}>
          {windDownElapsed ? (
            /* The countdown is done — this is the whole point of the routine. */
            <View className="flex-1 items-center justify-center gap-3">
              <Text className="text-5xl">🌙</Text>
              <Text className="font-jakarta-extrabold text-2xl text-center" style={{ color: ink[50] }}>
                Time to sleep
              </Text>
              <Text className="text-sm text-center" style={{ color: ink[500] }}>
                Put the phone down. Everything's done.
              </Text>
              <Pressable
                onPress={handleFinish}
                className="mt-6 px-8 py-4 rounded-3xl"
                style={{ backgroundColor: ink[100] }}
              >
                <Text className="text-base font-bold" style={{ color: ink[900] }}>
                  Goodnight
                </Text>
              </Pressable>
            </View>
          ) : windDownRunning ? (
            <View className="flex-1 items-center justify-center gap-2">
              <Text className="text-xs uppercase tracking-widest" style={{ color: ink[500] }}>
                Wind down
              </Text>
              <Text className="font-mono text-6xl font-bold" style={{ color: ink[50] }}>
                {formatCountdown(remaining)}
              </Text>
              <Text className="text-sm text-center mt-2" style={{ color: ink[500] }}>
                Checklist done. Phone goes away when this hits zero.
              </Text>
              <Pressable
                onPress={handleFinish}
                className="mt-8 px-6 py-3 rounded-2xl border"
                style={{ borderColor: ink[800] }}
              >
                <Text className="text-sm font-semibold" style={{ color: ink[400] }}>
                  Sleep now
                </Text>
              </Pressable>
            </View>
          ) : (
            <>
              <Text className="text-sm mb-5" style={{ color: ink[500] }}>
                {done.length} of {live.steps.length} done
                {live.windDownMinutes > 0
                  ? ` · ${live.windDownMinutes} min wind-down after`
                  : ''}
              </Text>

              <View className="flex-col gap-2.5">
                {live.steps.map((step) => {
                  const isDone = done.includes(step.id);
                  return (
                    <Pressable
                      key={step.id}
                      onPress={() => handleToggle(step.id)}
                      className="flex-row items-center gap-3 p-4 rounded-2xl border"
                      style={{
                        backgroundColor: isDone ? 'transparent' : ink[900],
                        borderColor: isDone ? ink[800] : 'transparent',
                      }}
                    >
                      <View
                        className={cn(
                          'w-7 h-7 rounded-xl items-center justify-center border-2'
                        )}
                        style={{
                          backgroundColor: isDone ? accent.purple.base : 'transparent',
                          borderColor: isDone ? accent.purple.base : ink[700],
                        }}
                      >
                        {isDone && <Check size={15} color="#FFFFFF" strokeWidth={3} />}
                      </View>
                      <Text
                        className="flex-1 text-base"
                        style={{
                          color: isDone ? ink[600] : ink[50],
                          textDecorationLine: isDone ? 'line-through' : 'none',
                        }}
                      >
                        {step.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {live.steps.length === 0 && (
                <Text className="text-sm" style={{ color: ink[500] }}>
                  This routine has no steps yet. Add some from Reminders.
                </Text>
              )}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};
