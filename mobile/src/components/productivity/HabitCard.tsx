import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, TextInput, useColorScheme } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { Habit } from '../../types';
import { habitRepository } from '../../database/repositories/habitRepo';
import { useDatabaseTable } from '../../context/DatabaseContext';
import { getTodayDateString, getPastDaysList, formatShortDay, formatDateDisplay } from '../../utils/date';
import { IconHelper } from '../ui/IconHelper';
import { PressableScale } from '../ui/PressableScale';
import { rowMotion } from '../ui/listMotion';
import { spring, useReducedMotion } from '../../utils/motion';
import { Flame, Check, Edit2, MessageSquarePlus } from 'lucide-react-native';
import { audioService } from '../../services/audioService';
import { cn } from '../../utils/cn';
import { ink } from '../../utils/theme';

interface HabitCardProps {
  habit: Habit;
  onEdit: (habit: Habit) => void;
  index?: number;
}

const popIn = ZoomIn.springify().damping(spring.pop.damping).stiffness(spring.pop.stiffness);

export const HabitCard: React.FC<HabitCardProps> = React.memo(({ habit, onEdit, index = 0 }) => {
  const isDark = useColorScheme() === 'dark';
  const reduced = useReducedMotion();
  const todayStr = getTodayDateString();

  /**
   * Subscribing to the log table is what makes this card correct, not just fast.
   *
   * It reads its streak straight from the repository but is `React.memo`'d on props that
   * do NOT change when a habit is ticked (toggling writes `habitLogs`, while the `habit`
   * object stays identical). Until now it re-rendered only because `onEdit` arrives as a
   * fresh closure each time — accidental, and it would have gone stale the moment that
   * callback was memoised. Reading the table here ties the refresh to the actual data.
   */
  const habitLogs = useDatabaseTable('habitLogs');

  // getStats walks every habit log and rebuilds a date Set each call. Unmemoised that ran
  // once per card per render, so N habits meant N full scans of the log table.
  const stats = useMemo(
    () => habitRepository.getStats(habit.id),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [habit.id, habitLogs]
  );

  const isCompletedToday = useMemo(
    () => habitRepository.isCompletedToday(habit.id, todayStr),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [habit.id, todayStr, habitLogs]
  );

  const past7Days = useMemo(() => getPastDaysList(7), [todayStr]);

  const todayLog = useMemo(
    () => habitRepository.getLog(habit.id, todayStr),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [habit.id, todayStr, habitLogs]
  );

  const [isEditingNote, setIsEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');

  const openNoteEditor = () => {
    setNoteDraft(todayLog?.notes ?? '');
    setIsEditingNote(true);
  };

  const saveNote = () => {
    habitRepository.setLogNote(habit.id, noteDraft, todayStr);
    setIsEditingNote(false);
    audioService.triggerHaptic('light');
  };

  const handleToggleToday = () => {
    const isNowDone = habitRepository.toggleToday(habit.id, todayStr);
    if (isNowDone) {
      audioService.playSuccessTone();
      audioService.triggerHaptic('success');
    } else {
      audioService.triggerHaptic('light');
    }
  };

  const handleToggleSpecificDay = (dateStr: string) => {
    habitRepository.toggleToday(habit.id, dateStr);
    audioService.triggerHaptic('light');
  };

  return (
    <Animated.View
      {...rowMotion(index, reduced)}
    >
    <View className="p-4 rounded-lg bg-surface dark:bg-surface-dark border border-ink-200 dark:border-ink-800 flex flex-col gap-3">
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-3 min-w-0 flex-1">
          <View
            className="w-9 h-9 rounded-md items-center justify-center shrink-0"
            style={{ backgroundColor: habit.color }}
          >
            <IconHelper name={habit.icon} size={18} color="#fff" />
          </View>

          <View className="flex flex-col min-w-0 flex-1">
            <Text numberOfLines={1} className="text-xs font-bold text-ink-900 dark:text-ink-100">
              {habit.name}
            </Text>
            <View className="flex-row items-center gap-1.5">
              <Flame size={14} color="#f59e0b" fill="#f59e0b" />
              <Text className="text-[11px] font-semibold text-ink-900 dark:text-ink-200">
                {stats.currentStreak} day streak
              </Text>
              <Text className="text-[11px] text-ink-600 dark:text-ink-400">• Best: {stats.bestStreak}d</Text>
            </View>
          </View>
        </View>

        <View className="flex-row items-center gap-2">
          <Pressable
            onPress={() => onEdit(habit)}
            className="w-9 h-9 items-center justify-center rounded-full active:bg-ink-100 dark:active:bg-ink-800"
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`Edit ${habit.name}`}
          >
            <Edit2 size={15} color={ink[500]} />
          </Pressable>

          <PressableScale
            onPress={handleToggleToday}
            activeScale={0.9}
            hitSlop={6}
            className={cn(
              'w-9 h-9 rounded-md items-center justify-center shrink-0 border',
              isCompletedToday
                ? 'bg-ink-900 dark:bg-ink-100 border-transparent'
                : 'bg-ink-50 dark:bg-ink-800 border-ink-200 dark:border-ink-700'
            )}
            accessibilityRole="checkbox"
            accessibilityLabel={`${habit.name}, done today`}
            accessibilityState={{ checked: isCompletedToday }}
          >
            {isCompletedToday ? (
              <Animated.View key="done" entering={reduced ? undefined : popIn}>
                <Check size={16} color={isDark ? ink[900] : '#fff'} strokeWidth={3} />
              </Animated.View>
            ) : (
              <Check size={16} color={ink[500]} strokeWidth={3} />
            )}
          </PressableScale>
        </View>
      </View>

      <View className="flex-row items-center justify-between pt-2.5 border-t border-ink-100 dark:border-ink-800">
        {past7Days.map((dateStr) => {
          const isDone = stats.loggedDates.has(dateStr);
          const isCurrentDay = dateStr === todayStr;
          return (
            <Pressable
              key={dateStr}
              onPress={() => handleToggleSpecificDay(dateStr)}
              className="flex flex-col items-center gap-1"
              hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
              accessibilityRole="checkbox"
              accessibilityLabel={`${habit.name}, ${formatDateDisplay(dateStr)}`}
              accessibilityState={{ checked: isDone }}
            >
              <Text
                className={cn(
                  'text-[11px] font-medium',
                  isCurrentDay ? 'text-ink-900 dark:text-white font-bold' : 'text-ink-600 dark:text-ink-400'
                )}
              >
                {formatShortDay(dateStr)}
              </Text>
              <View
                className={cn(
                  'w-7 h-7 rounded-md items-center justify-center border',
                  isDone
                    ? 'bg-ink-900 dark:bg-ink-100 border-transparent'
                    : 'bg-ink-50 dark:bg-ink-800 border-ink-200 dark:border-ink-700'
                )}
              >
                {isDone ? (
                  <Animated.View key="done" entering={reduced ? undefined : popIn}>
                    <Check size={14} color={isDark ? ink[900] : '#fff'} strokeWidth={3} />
                  </Animated.View>
                ) : (
                  <Text className="text-[11px] text-transparent">•</Text>
                )}
              </View>
            </Pressable>
          );
        })}
      </View>

      {/* A note explains a day you showed up for, so it is only offered once today is
          logged — there is no log to attach it to otherwise. */}
      {isCompletedToday && (
        isEditingNote ? (
          <View className="flex-col gap-2 pt-2.5 border-t border-ink-100 dark:border-ink-800">
            <TextInput
              value={noteDraft}
              onChangeText={setNoteDraft}
              placeholder="How did it go today?"
              placeholderTextColor={ink[500]}
              multiline
              autoFocus
              className="px-3 py-2 rounded-xl text-xs bg-ink-50 dark:bg-ink-800/60 border border-ink-200 dark:border-ink-700 text-ink-900 dark:text-ink-100"
            />
            <View className="flex-row justify-end gap-2">
              <Pressable
                onPress={() => setIsEditingNote(false)}
                className="px-3 py-1.5 rounded-lg active:bg-ink-100 dark:active:bg-ink-800"
              >
                <Text className="text-xs font-semibold text-ink-600 dark:text-ink-500">Cancel</Text>
              </Pressable>
              <Pressable
                onPress={saveNote}
                className="px-3 py-1.5 rounded-lg bg-ink-900 dark:bg-ink-100 active:opacity-90"
              >
                <Text className="text-xs font-bold text-white dark:text-ink-900">Save</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <Pressable
            onPress={openNoteEditor}
            className="flex-row items-center gap-1.5 pt-2.5 border-t border-ink-100 dark:border-ink-800"
          >
            <MessageSquarePlus size={13} color={ink[500]} />
            <Text
              numberOfLines={2}
              className={cn(
                'flex-1 text-[11px]',
                todayLog?.notes ? 'text-ink-600 dark:text-ink-400 italic' : 'text-ink-600 dark:text-ink-400'
              )}
            >
              {todayLog?.notes || 'Add a note for today'}
            </Text>
          </Pressable>
        )
      )}
    </View>
    </Animated.View>
  );
});

HabitCard.displayName = 'HabitCard';
