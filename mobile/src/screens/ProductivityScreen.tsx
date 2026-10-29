import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, useColorScheme } from 'react-native';
import { CheckSquare, Sparkles, Plus, CheckCircle2, StickyNote, Search, X, NotebookPen, AlarmClock } from 'lucide-react-native';
import { useDatabaseTables } from '../context/DatabaseContext';
import type { TableName } from '../database/db';
import { Task, Habit, Note, Reminder, Routine } from '../types';
import { TaskItem } from '../components/productivity/TaskItem';
import { TaskQuickAdd } from '../components/productivity/TaskQuickAdd';
import { HabitCard } from '../components/productivity/HabitCard';
import { NoteItem } from '../components/productivity/NoteItem';
import { FocusEntryButton } from '../components/productivity/FocusEntryButton';
import { noteRepository } from '../database/repositories/noteRepo';
import { audioService } from '../services/audioService';
import { snackbar } from '../services/snackbar';
import { Button, buttonIconColor, buttonTextColor } from '../components/ui/Button';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { RemindersView } from '../components/productivity/RemindersView';
import { FadeSwap } from '../components/ui/FadeSwap';
import { cn } from '../utils/cn';
import { getTodayDateString } from '../utils/date';
import { HeaderActions } from '../components/ui/HeaderActions';
import { ink } from '../utils/theme';
import { compareKeys } from '../utils/compare';

/** Every table this component reads, directly or through the services it calls. */
const TABLES: TableName[] = ['tasks', 'habits', 'notes'];

interface ProductivityScreenProps {
  onSelectTask: (task: Task) => void;
  onOpenNewTask: () => void;
  onOpenNewHabit: () => void;
  onEditHabit: (habit: Habit) => void;
  onOpenNewNote: () => void;
  onSelectNote: (note: Note) => void;
  onStartFocus: (task: Task | null) => void;
  onOpenNewReminder: () => void;
  onSelectReminder: (reminder: Reminder) => void;
  onRunRoutine: (routine: Routine) => void;
  initialSubTab?: 'TASKS' | 'HABITS' | 'NOTES' | 'REMINDERS';
}

/**
 * These lists render straight into the screen's ScrollView, so they can't use a FlatList
 * (nesting a VirtualizedList inside a ScrollView of the same orientation breaks both).
 * Capping the mounted rows with a "show more" step is the same trade the ledger makes.
 */
const LIST_PAGE_SIZE = 30;

const taskFilters = [
  { key: 'ALL' as const, label: 'All Tasks' },
  { key: 'TODAY' as const, label: 'Due Today' },
  { key: 'HIGH' as const, label: 'Priority' },
  { key: 'COMPLETED' as const, label: 'Completed' },
];

const ProductivityScreenImpl: React.FC<ProductivityScreenProps> = ({
  onSelectTask,
  onOpenNewTask,
  onOpenNewHabit,
  onEditHabit,
  onOpenNewNote,
  onSelectNote,
  onStartFocus,
  onOpenNewReminder,
  onSelectReminder,
  onRunRoutine,
  initialSubTab,
}) => {
  const db = useDatabaseTables(TABLES);
  const isDark = useColorScheme() === 'dark';
  const [activeTab, setActiveTab] = useState<'TASKS' | 'HABITS' | 'NOTES' | 'REMINDERS'>(initialSubTab || 'TASKS');
  const [taskFilter, setTaskFilter] = useState<'ALL' | 'TODAY' | 'HIGH' | 'COMPLETED'>('ALL');
  const [noteSearchQuery, setNoteSearchQuery] = useState('');
  const [taskLimit, setTaskLimit] = useState(LIST_PAGE_SIZE);
  const [noteLimit, setNoteLimit] = useState(LIST_PAGE_SIZE);

  // A change of filter or query starts the page count over.
  useEffect(() => setTaskLimit(LIST_PAGE_SIZE), [taskFilter]);
  useEffect(() => setNoteLimit(LIST_PAGE_SIZE), [noteSearchQuery]);


  // Memoised so the filtered list below is only recomputed when tasks actually change.
  const tasks = useMemo(() => Object.values(db.tasks), [db.tasks]);
  const habits = useMemo(() => Object.values(db.habits), [db.habits]);

  const notes = useMemo(() => {
    return noteRepository.getAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db.notes]);

  const filteredNotes = useMemo(() => {
    const q = noteSearchQuery.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter(
      (n) => n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q)
    );
  }, [notes, noteSearchQuery]);

  // Undo rather than a confirmation: deleting a note is common and fully reversible.
  const handleDeleteNote = useCallback((note: Note) => {
    noteRepository.delete(note.id);
    audioService.triggerHaptic('light');
    snackbar.showUndo('Note deleted', () => noteRepository.restore(note));
  }, []);
  const handleTogglePin = useCallback((note: Note) => noteRepository.togglePin(note.id), []);

  const filteredTasks = useMemo(() => {
    return tasks
      .filter((t) => {
        if (taskFilter === 'COMPLETED') return t.status === 'COMPLETED';
        if (t.status === 'COMPLETED' && taskFilter !== 'ALL') return false;

        if (taskFilter === 'TODAY') {
          // Local date, like everywhere else. toISOString() is UTC, which in India read
          // as yesterday until 5:30 am and disagreed with Home's "due today".
          return t.dueDate === getTodayDateString();
        }
        if (taskFilter === 'HIGH') {
          return t.priority === 'HIGH' || t.priority === 'URGENT';
        }
        return true;
      })
      .sort((a, b) => {
        if (a.status === 'COMPLETED' && b.status !== 'COMPLETED') return 1;
        if (a.status !== 'COMPLETED' && b.status === 'COMPLETED') return -1;
        return compareKeys(b.dueDate || '', a.dueDate || '');
      });
  }, [tasks, taskFilter]);


  const tabs = [
    { key: 'TASKS' as const, label: `Tasks (${tasks.filter((t) => t.status !== 'COMPLETED').length})`, icon: CheckSquare },
    { key: 'HABITS' as const, label: `Habits (${habits.length})`, icon: Sparkles },
    { key: 'NOTES' as const, label: `Notes (${notes.length})`, icon: StickyNote },
    { key: 'REMINDERS' as const, label: 'Reminders', icon: AlarmClock },
  ];

  const newAction = {
    TASKS: { label: 'New Task', onPress: onOpenNewTask },
    HABITS: { label: 'New Habit', onPress: onOpenNewHabit },
    NOTES: { label: 'New Note', onPress: onOpenNewNote },
    REMINDERS: { label: 'New Reminder', onPress: onOpenNewReminder },
  }[activeTab];

  return (
    <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 56, gap: 16 }}>
      {/* Header: title with Focus / search / lock on one row; what the "New" button
          creates follows the selected segment, so it sits with the subtitle below. */}
      <View className="gap-1 pt-1">
        <View className="flex-row items-center justify-between">
          <Text
            accessibilityRole="header"
            className="text-xl font-bold text-ink-900 dark:text-ink-100 tracking-tight flex-1 pr-2"
          >
            Planner
          </Text>
          <HeaderActions>
            {/* Always present: Focus is no longer a segment, and a session that is still
                running is otherwise invisible once the focus screen is closed. */}
            <View className="mr-1">
              <FocusEntryButton isDark={isDark} onPress={() => onStartFocus(null)} />
            </View>
          </HeaderActions>
        </View>

        <View className="flex-row items-center justify-between">
          <Text className="text-xs text-ink-600 dark:text-ink-500 flex-1 pr-2" numberOfLines={1}>
            Tasks, habits, notes & reminders
          </Text>
          <Button size="sm" onPress={newAction.onPress}>
            <Plus size={16} color={buttonIconColor('primary', isDark)} />
            <Text className={cn('text-xs font-medium ml-1', buttonTextColor.primary)}>{newAction.label}</Text>
          </Button>
        </View>
      </View>

      {/* Main Tab Navigation */}
      <SegmentedControl
        segments={tabs.map((t) => ({ key: t.key, label: t.label, icon: t.icon }))}
        value={activeTab}
        onChange={setActiveTab}
      />

      {/* Tab Contents */}
      <FadeSwap swapKey={activeTab}>
      {activeTab === 'TASKS' && (
        <View className="flex flex-col gap-3">
          <TaskQuickAdd />

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {taskFilters.map((f) => (
              <Pressable
                key={f.key}
                onPress={() => setTaskFilter(f.key)}
                accessibilityRole="button"
                accessibilityState={{ selected: taskFilter === f.key }}
                hitSlop={{ top: 6, bottom: 6 }}
                className={cn(
                  'px-3.5 py-2 rounded-xl',
                  taskFilter === f.key ? 'bg-ink-900 dark:bg-ink-100' : 'bg-ink-100 dark:bg-ink-800'
                )}
              >
                <Text
                  className={cn(
                    'text-xs font-semibold',
                    taskFilter === f.key ? 'text-white dark:text-ink-900' : 'text-ink-600 dark:text-ink-400'
                  )}
                >
                  {f.label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          <View className="flex flex-col gap-2">
            {filteredTasks.length === 0 ? (
              <View className="py-12 items-center justify-center bg-ink-50 dark:bg-ink-800/30 rounded-3xl border border-ink-200/60 dark:border-ink-800">
                <CheckCircle2 size={32} color={ink[500]} />
                <Text className="text-xs text-ink-600 dark:text-ink-500 mt-2">No tasks in this filter view.</Text>
              </View>
            ) : (
              filteredTasks.slice(0, taskLimit).map((t, i) => (
                <TaskItem key={t.id} task={t} index={i} onClick={onSelectTask} onStartFocus={onStartFocus} />
              ))
            )}

            {filteredTasks.length > taskLimit && (
              <Pressable
                onPress={() => setTaskLimit((c) => c + LIST_PAGE_SIZE)}
                className="py-3 items-center rounded-2xl border border-ink-200 dark:border-ink-800 active:bg-ink-100 dark:active:bg-ink-800/60"
              >
                <Text className="text-xs font-semibold text-ink-700 dark:text-ink-300">
                  Show more tasks
                </Text>
                <Text className="text-[11px] text-ink-600 dark:text-ink-400 mt-0.5">
                  {taskLimit} of {filteredTasks.length}
                </Text>
              </Pressable>
            )}
          </View>
        </View>
      )}

      {activeTab === 'HABITS' && (
        <View className="flex flex-col gap-3">
          <Text className="text-xs text-ink-600 dark:text-ink-500">
            Build consistency with daily habits. Tap once to mark complete for today.
          </Text>

          <View className="flex flex-col gap-2.5">
            {habits.length === 0 ? (
              <View className="py-12 items-center justify-center bg-ink-50 dark:bg-ink-800/30 rounded-3xl border border-ink-200/60 dark:border-ink-800">
                <Sparkles size={32} color={ink[500]} />
                <Text className="text-xs text-ink-600 dark:text-ink-500 mt-2">No habits created yet.</Text>
                <Button size="sm" className="mt-3" onPress={onOpenNewHabit}>
                  <Plus size={16} color={buttonIconColor('primary', isDark)} />
                  <Text className={cn('text-xs font-medium ml-1', buttonTextColor.primary)}>Add Your First Habit</Text>
                </Button>
              </View>
            ) : (
              habits.map((h, i) => <HabitCard key={h.id} habit={h} index={i} onEdit={onEditHabit} />)
            )}
          </View>
        </View>
      )}

      {activeTab === 'NOTES' && (
        <View className="flex flex-col gap-3">
          <View className="relative justify-center">
            <View className="absolute left-3 z-10">
              <Search size={16} color={ink[500]} />
            </View>
            <TextInput
              value={noteSearchQuery}
              onChangeText={setNoteSearchQuery}
              placeholder="Search notes..."
              placeholderTextColor={ink[500]}
              accessibilityLabel="Search notes"
              className="w-full pl-9 pr-10 py-2.5 text-sm bg-surface dark:bg-surface-dark border border-ink-200 dark:border-ink-800 rounded-xl text-ink-900 dark:text-ink-100"
            />
            {noteSearchQuery ? (
              <Pressable
                onPress={() => setNoteSearchQuery('')}
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                hitSlop={12}
                className="absolute right-1 p-1.5"
              >
                <X size={16} color={ink[500]} />
              </Pressable>
            ) : null}
          </View>

          <View className="flex flex-col gap-2">
            {filteredNotes.length === 0 ? (
              <View className="py-12 items-center justify-center bg-ink-50 dark:bg-ink-800/30 rounded-3xl border border-ink-200/60 dark:border-ink-800">
                <NotebookPen size={32} color={ink[500]} />
                <Text className="text-xs text-ink-600 dark:text-ink-500 mt-2">
                  {noteSearchQuery ? 'No notes match your search.' : 'No notes yet.'}
                </Text>
                {!noteSearchQuery && (
                  <Button size="sm" className="mt-3" onPress={onOpenNewNote}>
                    <Plus size={16} color={buttonIconColor('primary', isDark)} />
                    <Text className={cn('text-xs font-medium ml-1', buttonTextColor.primary)}>Write Your First Note</Text>
                  </Button>
                )}
              </View>
            ) : (
              filteredNotes.slice(0, noteLimit).map((n, i) => (
                <NoteItem
                  key={n.id}
                  note={n}
                  index={i}
                  onPress={onSelectNote}
                  onTogglePin={handleTogglePin}
                  onDelete={handleDeleteNote}
                />
              ))
            )}

            {filteredNotes.length > noteLimit && (
              <Pressable
                onPress={() => setNoteLimit((c) => c + LIST_PAGE_SIZE)}
                className="py-3 items-center rounded-2xl border border-ink-200 dark:border-ink-800 active:bg-ink-100 dark:active:bg-ink-800/60"
              >
                <Text className="text-xs font-semibold text-ink-700 dark:text-ink-300">
                  Show more notes
                </Text>
                <Text className="text-[11px] text-ink-600 dark:text-ink-400 mt-0.5">
                  {noteLimit} of {filteredNotes.length}
                </Text>
              </Pressable>
            )}
          </View>
        </View>
      )}

      {activeTab === 'REMINDERS' && (
        <RemindersView
          onOpenNewReminder={onOpenNewReminder}
          onSelectReminder={onSelectReminder}
          onRunRoutine={onRunRoutine}
        />
      )}
      </FadeSwap>
    </ScrollView>
  );
};

// Memoised: App re-renders whenever a sheet opens or closes, and that should not
// re-render every mounted tab behind it. App passes stable callbacks, so this holds.
export const ProductivityScreen = React.memo(ProductivityScreenImpl);
