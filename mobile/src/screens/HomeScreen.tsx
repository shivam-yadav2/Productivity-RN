import React, { useMemo } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import {
  ChevronRight,
  CheckCircle2,
  Sparkles,
  Bell,
  HelpCircle,
} from 'lucide-react-native';
import { useDatabaseTables } from '../context/DatabaseContext';
import type { TableName } from '../database/db';
import { useTheme } from '../context/ThemeContext';
import { getTodayDateString, getGreetingTime, formatDateDisplay } from '../utils/date';
import { formatCurrency } from '../utils/currency';
import { budgetService } from '../services/budgetService';
import { getSafeToSpend } from '../services/safeToSpendService';
import { analyticsService } from '../services/analyticsService';
import { ink, inkMuted } from '../utils/theme';
import { Logo } from '../components/ui/Logo';
import { HeaderActions, HeaderIconButton } from '../components/ui/HeaderActions';
import { QuickCaptureBar } from '../components/capture/QuickCaptureBar';
import { WeeklyReviewCard } from '../components/insights/WeeklyReviewCard';
import { BalanceHeroCard } from '../components/home/BalanceHeroCard';
import { TaskSummaryCard } from '../components/home/TaskSummaryCard';
import { HabitSummaryCard } from '../components/home/HabitSummaryCard';
import { QuickActionsCard } from '../components/home/QuickActionsCard';
import { SavingsChallengeHomeTile } from '../components/home/SavingsChallengeHomeTile';
import { TaskItem } from '../components/productivity/TaskItem';
import { HabitCard } from '../components/productivity/HabitCard';
import { habitRepository } from '../database/repositories/habitRepo';
import { recurringRepository } from '../database/repositories/recurringRepo';
import { TransactionItem } from '../components/finance/TransactionItem';
import { Task, Transaction, Habit } from '../types';
import { compareKeys } from '../utils/compare';

/** Every table this component reads, directly or through the services it calls. */
const TABLES: TableName[] = ['accounts', 'budgets', 'categories', 'habitLogs', 'habits', 'recurringTransactions', 'settings', 'tasks', 'transactions'];

interface HomeScreenProps {
  onNavigateToMoney: () => void;
  onNavigateToProductivity: () => void;
  onOpenAddExpense: () => void;
  onOpenAddIncome: () => void;
  onOpenTransfer: () => void;
  onSelectTransaction: (tx: Transaction) => void;
  onSelectTask: (task: Task) => void;
  /** Starts a focus session, on a task or (null) on nothing in particular. */
  onStartFocus: (task: Task | null) => void;
  onEditHabit: (habit: Habit) => void;
  onOpenGuide: () => void;
  onOpenSavingsChallenge: () => void;
}

const HomeScreenImpl: React.FC<HomeScreenProps> = ({
  onNavigateToMoney,
  onNavigateToProductivity,
  onOpenAddExpense,
  onOpenAddIncome,
  onOpenTransfer,
  onSelectTransaction,
  onSelectTask,
  onStartFocus,
  onEditHabit,
  onOpenGuide,
  onOpenSavingsChallenge,
}) => {
  const db = useDatabaseTables(TABLES);
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';
  const todayStr = getTodayDateString();
  const currency = db.settings.currency || 'INR';

  // Everything below is derived from the database, and this screen re-renders on any
  // write anywhere in the app. Uncached, each render walked every transaction several
  // times over (analytics, budget status, and a full sort just to show three rows), which
  // is work the Home tab does not need to repeat because a note was edited. Each memo is
  // keyed on the narrowest table it actually reads, so the dirty tracking in
  // DatabaseContext can keep them all warm across unrelated writes.
  const todayAnalytics = useMemo(
    () => analyticsService.getAnalyticsForPeriod('today'),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db.transactions, todayStr]
  );

  const { overall } = useMemo(
    () => budgetService.getMonthlyBudgetStatuses(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db.transactions, db.budgets, db.categories]
  );

  const safeToSpend = useMemo(
    () => getSafeToSpend(),
    // Depends on balances, today's spending, scheduled bills and budgets alike.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db.accounts, db.transactions, db.recurringTransactions, db.budgets, todayStr]
  );

  const totalBalanceMinor = useMemo(
    () =>
      Object.values(db.accounts)
        .filter((a) => a.isActive)
        .reduce((sum, a) => sum + a.currentBalanceMinor, 0),
    [db.accounts]
  );

  // Due today, plus anything urgent that is still open. A finished urgent task from last
  // week is not part of today, so it no longer lingers here forever.
  const todayTasks = useMemo(
    () =>
      Object.values(db.tasks)
        .filter(
          (t) => t.dueDate === todayStr || (t.priority === 'URGENT' && t.status !== 'COMPLETED')
        )
        .sort((a, b) => Number(a.status === 'COMPLETED') - Number(b.status === 'COMPLETED')),
    [db.tasks, todayStr]
  );
  const openTodayCount = todayTasks.filter((t) => t.status !== 'COMPLETED').length;

  const habits = useMemo(() => Object.values(db.habits), [db.habits]);

  const habitsDoneToday = useMemo(
    () => habits.filter((h) => habitRepository.isCompletedToday(h.id, todayStr)).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [habits, db.habitLogs, todayStr]
  );

  // Only three rows are shown, but the newest three still have to be found. A full sort
  // is O(n log n) on the whole ledger; a single linear pass keeping the best three is not.
  const recentTransactions = useMemo(() => {
    const isNewer = (a: Transaction, b: Transaction) => {
      const dateCmp = compareKeys(b.date, a.date);
      return dateCmp !== 0 ? dateCmp : compareKeys(b.time || '', a.time || '');
    };
    const top: Transaction[] = [];
    for (const tx of Object.values(db.transactions)) {
      if (top.length < 3) {
        top.push(tx);
        top.sort(isNewer);
      } else if (isNewer(tx, top[2]) < 0) {
        top[2] = tx;
        top.sort(isNewer);
      }
    }
    return top;
  }, [db.transactions]);

  const upcomingBills = useMemo(
    () =>
      recurringRepository
        .getAll()
        .filter((r) => r.reminderEnabled && r.isActive)
        .sort((a, b) => compareKeys(a.nextDueDate, b.nextDueDate))
        .slice(0, 5),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db.recurringTransactions]
  );

  const headerDateLabel = useMemo(() => {
    const now = new Date();
    return `${now.toLocaleDateString('en-US', { weekday: 'long' })}, ${now.getDate()} ${now.toLocaleDateString('en-US', { month: 'short' })}`;
  }, [todayStr]);

  return (
    <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 48, gap: 22 }}>
      {/* Header */}
      <View className="flex-row items-center justify-between pt-1">
        <View className="flex-row items-center gap-3">
          <View className="w-[42px] h-[42px] rounded-2xl bg-ink-900 dark:bg-ink-100 items-center justify-center">
            <Logo size={18} color={isDark ? ink[950] : ink[50]} backdropColor={isDark ? ink[100] : ink[900]} />
          </View>
          <View>
            <Text
              accessibilityRole="header"
              className="font-jakarta-extrabold text-[19px] text-ink-900 dark:text-ink-50 tracking-tight"
            >
              Good {getGreetingTime()}
            </Text>
            <Text className="text-[12.5px] font-medium text-ink-600 dark:text-ink-500 mt-0.5">{headerDateLabel}</Text>
          </View>
        </View>

        {/* Adding money is one tap away in the "Your day" tiles and the capture bar, so
            the header keeps to help, search and lock. The guide also lives in Settings,
            but a first-time user is looking at this screen, not that one. */}
        <HeaderActions>
          <HeaderIconButton label="How to use this app" onPress={onOpenGuide}>
            <HelpCircle size={20} color={inkMuted(isDark)} />
          </HeaderIconButton>
        </HeaderActions>
      </View>

      {/* One-line capture: the fastest path into the app, above everything else. */}
      <QuickCaptureBar />

      {/* Balance hero */}
      <BalanceHeroCard
        totalBalanceMinor={totalBalanceMinor}
        spentTodayMinor={todayAnalytics.totalExpenseMinor}
        currency={currency}
        budgetLabel={overall ? `${overall.percentage}% used` : 'No limit set'}
        safeToSpendMinor={safeToSpend.perDayMinor}
        safeLimitedByBudget={safeToSpend.limitedByBudget}
        onPressAccounts={onNavigateToMoney}
      />

      {/* How the week is actually going, across money and productivity alike. */}
      <WeeklyReviewCard onOpenMoney={onNavigateToMoney} />

      {/* Your day: task / habit / quick-action tiles */}
      <View>
        <Text accessibilityRole="header" className="font-jakarta-extrabold text-[17px] text-ink-900 dark:text-ink-50 tracking-tight mb-3">
          Your day
        </Text>
        <View className="flex-row gap-3">
          <TaskSummaryCard
            tasks={todayTasks}
            onSelectTask={onSelectTask}
            onNavigateToProductivity={onNavigateToProductivity}
          />
          <View className="flex-1 gap-3">
            <HabitSummaryCard
              habits={habits}
              doneToday={habitsDoneToday}
              onPress={onEditHabit}
              onNavigateToProductivity={onNavigateToProductivity}
            />
            <QuickActionsCard
              onExpense={onOpenAddExpense}
              onIncome={onOpenAddIncome}
              onTransfer={onOpenTransfer}
              onFocus={() => onStartFocus(null)}
            />
          </View>
        </View>
      </View>

      {/* Daily savings action — surfaced here because a once-a-day cut belongs where the
          user lands, not three segments deep in Money. Hidden until a challenge exists. */}
      <SavingsChallengeHomeTile onOpen={onOpenSavingsChallenge} />

      {/* Tasks Due Today */}
      <View className="gap-2.5">
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-1.5">
            <CheckCircle2 size={16} color={inkMuted(isDark)} />
            <Text accessibilityRole="header" className="font-jakarta text-[15px] text-ink-900 dark:text-ink-50">
              Tasks due today
            </Text>
            <Text className="text-xs text-ink-600 dark:text-ink-400 font-medium">({openTodayCount} open)</Text>
          </View>
          <Pressable
              onPress={onNavigateToProductivity}
              accessibilityRole="link"
              hitSlop={12}
              className="flex-row items-center py-1"
            >
            <Text className="text-xs font-medium text-ink-600 dark:text-ink-400">All tasks</Text>
            <ChevronRight size={12} color={inkMuted(isDark)} />
          </Pressable>
        </View>

        <View className="gap-1.5">
          {todayTasks.length === 0 ? (
            <View className="p-4 items-center bg-ink-50 dark:bg-ink-800/30 rounded-2xl border border-ink-200/60 dark:border-ink-800">
              <Text className="text-xs text-ink-600 dark:text-ink-400 text-center">
                Nothing due today. Type a task into the bar at the top to add one.
              </Text>
            </View>
          ) : (
            todayTasks.map((t, i) => (
              <TaskItem
                key={t.id}
                task={t}
                index={i}
                onClick={onSelectTask}
                onStartFocus={onStartFocus}
              />
            ))
          )}
        </View>
      </View>

      {/* Daily Habits */}
      <View className="gap-2.5">
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-1.5">
            <Sparkles size={16} color="#f59e0b" />
            <Text accessibilityRole="header" className="font-jakarta text-[15px] text-ink-900 dark:text-ink-50">Daily habits</Text>
            <Text className="text-xs text-ink-600 dark:text-ink-400 font-medium">
              ({habitsDoneToday}/{habits.length} done)
            </Text>
          </View>
          <Pressable
              onPress={onNavigateToProductivity}
              accessibilityRole="link"
              hitSlop={12}
              className="flex-row items-center py-1"
            >
            <Text className="text-xs font-medium text-ink-600 dark:text-ink-400">Manage</Text>
            <ChevronRight size={12} color={inkMuted(isDark)} />
          </Pressable>
        </View>

        <View className="gap-2">
          {habits.slice(0, 3).map((h, i) => (
            <HabitCard key={h.id} habit={h} index={i} onEdit={onEditHabit} />
          ))}
        </View>
      </View>

      {/* Recent activity */}
      <View className="gap-2.5">
        <View className="flex-row items-center justify-between">
          <Text accessibilityRole="header" className="font-jakarta-extrabold text-[17px] text-ink-900 dark:text-ink-50 tracking-tight">
            Recent activity
          </Text>
          <Pressable
              onPress={onNavigateToMoney}
              accessibilityRole="link"
              hitSlop={12}
              className="flex-row items-center py-1"
            >
            <Text className="text-xs font-medium text-ink-600 dark:text-ink-400">See all</Text>
            <ChevronRight size={12} color={inkMuted(isDark)} />
          </Pressable>
        </View>

        {recentTransactions.length === 0 ? (
          <View className="p-4 items-center bg-ink-50 dark:bg-ink-800/30 rounded-2xl border border-ink-200/60 dark:border-ink-800">
            <Text className="text-xs text-ink-600 dark:text-ink-500">No recent transactions recorded.</Text>
          </View>
        ) : (
          <View className="bg-surface dark:bg-surface-dark rounded-3xl border border-ink-100/70 dark:border-ink-800/70 overflow-hidden">
            {recentTransactions.map((tx, i) => (
              <View
                key={tx.id}
                className={i < recentTransactions.length - 1 ? 'border-b border-ink-100 dark:border-ink-800/60' : ''}
              >
                <TransactionItem
                  transaction={tx}
                  index={i}
                  category={tx.categoryId ? db.categories[tx.categoryId] : undefined}
                  sourceAccount={db.accounts[tx.accountId]}
                  destAccount={
                    tx.destinationAccountId ? db.accounts[tx.destinationAccountId] : undefined
                  }
                  currency={db.accounts[tx.accountId]?.currency || currency}
                  onPress={onSelectTransaction}
                />
              </View>
            ))}
          </View>
        )}
      </View>

      {/* Upcoming Bills — supplementary section, hidden entirely when there's nothing to show */}
      {upcomingBills.length > 0 && (
        <View className="gap-2.5">
          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-1.5">
              <Bell size={16} color={inkMuted(isDark)} />
              <Text accessibilityRole="header" className="font-jakarta text-[15px] text-ink-900 dark:text-ink-50">Upcoming bills</Text>
              <Text className="text-xs text-ink-600 dark:text-ink-400 font-medium">({upcomingBills.length})</Text>
            </View>
            <Pressable
                onPress={onNavigateToMoney}
                accessibilityRole="link"
                hitSlop={12}
                className="flex-row items-center py-1"
              >
              <Text className="text-xs font-medium text-ink-600 dark:text-ink-400">All rules</Text>
              <ChevronRight size={12} color={inkMuted(isDark)} />
            </Pressable>
          </View>

          <View className="bg-surface dark:bg-surface-dark rounded-3xl border border-ink-100/70 dark:border-ink-800/70 overflow-hidden">
            {upcomingBills.map((r, i) => {
              const cat = r.categoryId ? db.categories[r.categoryId] : undefined;
              return (
                <View
                  key={r.id}
                  className={
                    i < upcomingBills.length - 1
                      ? 'flex-row items-center justify-between p-3 border-b border-ink-100 dark:border-ink-800/60'
                      : 'flex-row items-center justify-between p-3'
                  }
                >
                  <View className="flex-col min-w-0 flex-1 pr-2">
                    <Text numberOfLines={1} className="text-xs font-semibold text-ink-900 dark:text-ink-100">
                      {r.note || cat?.name || 'Recurring Payment'}
                    </Text>
                    <Text className="text-[11px] text-ink-600 dark:text-ink-500">Due {formatDateDisplay(r.nextDueDate)}</Text>
                  </View>
                  <Text className="text-xs font-bold text-ink-900 dark:text-ink-100 shrink-0">
                    {formatCurrency(r.amountMinor, currency)}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      )}
    </ScrollView>
  );
};

// Memoised: App re-renders whenever a sheet opens or closes, and that should not
// re-render every mounted tab behind it. App passes stable callbacks, so this holds.
export const HomeScreen = React.memo(HomeScreenImpl);
