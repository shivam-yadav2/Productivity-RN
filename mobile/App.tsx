import './global.css';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Linking, AppState, BackHandler } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import {
  useFonts,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Home, Wallet, CheckSquare, FolderOpen, Settings } from 'lucide-react-native';
import { DatabaseProvider, useDatabaseReady } from './src/context/DatabaseContext';
import { dbEngine } from './src/database/db';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import { SecurityProvider, useSecurity } from './src/context/SecurityContext';
import { AppActionsProvider } from './src/context/AppActionsContext';
import { HomeScreen } from './src/screens/HomeScreen';
import { MoneyScreen } from './src/screens/MoneyScreen';
import { ProductivityScreen } from './src/screens/ProductivityScreen';
import { DocumentsScreen } from './src/screens/DocumentsScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { PinLockScreen } from './src/components/security/PinLockScreen';
import { OnboardingScreen } from './src/components/onboarding/OnboardingScreen';
import { ModuleLockGate } from './src/components/security/ModuleLockGate';
import { TabBarButton } from './src/components/ui/TabBarButton';
import { ScreenBoot } from './src/components/ui/ScreenBoot';
import { ErrorBoundary } from './src/components/ui/ErrorBoundary';
import { RenderCounter } from './src/utils/RenderCounter';
import {
  HomeSkeleton,
  MoneySkeleton,
  ProductivitySkeleton,
  DocumentsSkeleton,
  SettingsSkeleton,
} from './src/components/skeletons/ScreenSkeletons';

import { ExpenseFormModal } from './src/components/finance/ExpenseFormModal';
import { IncomeFormModal } from './src/components/finance/IncomeFormModal';
import { TransferFormModal } from './src/components/finance/TransferFormModal';
import { TransactionDetailModal } from './src/components/finance/TransactionDetailModal';
import { AccountsManagerModal } from './src/components/finance/AccountsManagerModal';
import { CategoryManagerModal } from './src/components/finance/CategoryManagerModal';
import { BudgetManagerModal } from './src/components/finance/BudgetManagerModal';
import { RecurringManagerModal } from './src/components/finance/RecurringManagerModal';
import { GoalsManagerModal } from './src/components/finance/GoalsManagerModal';
import { SavingsChallengeManagerModal } from './src/components/finance/SavingsChallengeManagerModal';
import { DebtsManagerModal } from './src/components/finance/DebtsManagerModal';
import { TaskDetailModal } from './src/components/productivity/TaskDetailModal';
import { HabitFormModal } from './src/components/productivity/HabitFormModal';
import { NoteEditorModal } from './src/components/productivity/NoteEditorModal';
import { ReminderFormModal } from './src/components/productivity/ReminderFormModal';
import { FocusOverlay } from './src/components/productivity/FocusOverlay';
import { GuideOverlay } from './src/components/guide/GuideOverlay';
import { RoutineRunnerOverlay } from './src/components/routines/RoutineRunnerOverlay';
import { GlobalSearchOverlay } from './src/components/search/GlobalSearchOverlay';
import { SnackbarHost } from './src/components/ui/SnackbarHost';
import { snackbar } from './src/services/snackbar';
import { noteRepository } from './src/database/repositories/noteRepo';
import { syncAllReminders } from './src/services/reminderService';
import { postDueRecurringTransactions } from './src/services/recurringService';
import { getActiveRoutine } from './src/services/routineService';
import { ink } from './src/utils/theme';

import { Transaction, Task, Habit, Note, Reminder, Routine } from './src/types';
import { SearchResult } from './src/services/searchService';

// Keep the splash screen up until Plus Jakarta Sans has loaded — otherwise headline
// text renders in the system fallback for one frame, then jumps to the real font.
SplashScreen.preventAutoHideAsync().catch(() => {});

type TabType = 'HOME' | 'MONEY' | 'PRODUCTIVITY' | 'DOCUMENTS' | 'SETTINGS';

function MainApp() {
  // Only whether loading finished — reading the data here re-rendered the entire app
  // (every tab and sheet below) on every write.
  const isReady = useDatabaseReady();
  const { resolvedTheme } = useTheme();
  const { isLocked } = useSecurity();
  const insets = useSafeAreaInsets();
  const isDark = resolvedTheme === 'dark';

  // Seeded once from the database rather than read live, so finishing onboarding doesn't
  // depend on a re-render arriving before the flag is checked again.
  const [showOnboarding, setShowOnboarding] = useState(false);
  useEffect(() => {
    if (!isReady) return;
    try {
      setShowOnboarding(!dbEngine.getTables().settings.hasCompletedOnboarding);
    } catch {
      setShowOnboarding(false);
    }
  }, [isReady]);

  const [activeTab, setActiveTab] = useState<TabType>('HOME');
  // Screens mount once on first visit and then stay mounted (just hidden), instead of being
  // torn down and rebuilt every tab switch — that remount was replaying every list row's
  // entrance animation and recomputing every aggregate from scratch on every navigation,
  // which is what made switching tabs feel slow.
  const [mountedTabs, setMountedTabs] = useState<Set<TabType>>(() => new Set(['HOME']));

  useEffect(() => {
    setMountedTabs((prev) => (prev.has(activeTab) ? prev : new Set(prev).add(activeTab)));
  }, [activeTab]);

  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [isIncomeModalOpen, setIsIncomeModalOpen] = useState(false);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [isAccountsModalOpen, setIsAccountsModalOpen] = useState(false);
  const [isCategoriesModalOpen, setIsCategoriesModalOpen] = useState(false);
  const [isBudgetModalOpen, setIsBudgetModalOpen] = useState(false);
  const [isRecurringModalOpen, setIsRecurringModalOpen] = useState(false);
  const [isGoalsModalOpen, setIsGoalsModalOpen] = useState(false);
  const [isSavingsChallengeModalOpen, setIsSavingsChallengeModalOpen] = useState(false);
  const [isDebtsModalOpen, setIsDebtsModalOpen] = useState(false);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [isHabitModalOpen, setIsHabitModalOpen] = useState(false);
  const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);
  const [isReminderModalOpen, setIsReminderModalOpen] = useState(false);
  const [isFocusOpen, setIsFocusOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [activeRoutine, setActiveRoutine] = useState<Routine | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  // Set when search picks one specific goal / debt / document, so its sheet or preview
  // opens on that item rather than on the whole list.
  const [goalToOpen, setGoalToOpen] = useState<string | null>(null);
  const [debtToOpen, setDebtToOpen] = useState<string | null>(null);
  const [documentPreviewRequest, setDocumentPreviewRequest] = useState<{ documentId: string; nonce: number } | null>(null);

  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [selectedHabit, setSelectedHabit] = useState<Habit | null>(null);
  const [selectedNote, setSelectedNote] = useState<Note | null>(null);
  const [selectedReminder, setSelectedReminder] = useState<Reminder | null>(null);
  const [focusTask, setFocusTask] = useState<Task | null>(null);

  // Widgets deep-link in via `personalapp://<route>` (tapping a home-screen widget opens
  // the app through this, not through any in-app navigation) — a plain string strip is
  // used instead of the URL constructor since custom schemes parse inconsistently across
  // engines for the "host" part of a non-http URL.
  const handleDeepLink = useCallback((url: string | null) => {
    if (!url) return;
    const route = url.replace(/^[a-z]+:\/\//i, '');
    switch (route) {
      case 'money':
        setActiveTab('MONEY');
        break;
      case 'savings':
        setActiveTab('MONEY');
        setIsSavingsChallengeModalOpen(true);
        break;
      case 'habits':
        setActiveTab('PRODUCTIVITY');
        break;
      case 'tasks':
        setActiveTab('PRODUCTIVITY');
        break;
      case 'add-expense':
        setEditingTransaction(null);
        setIsExpenseModalOpen(true);
        break;
      case 'add-task':
        setSelectedTask(null);
        setIsTaskModalOpen(true);
        break;
      case 'add-note':
        setSelectedNote(null);
        setIsNoteModalOpen(true);
        break;
    }
  }, []);

  // Repeating alarms are expanded into a fixed run of individual OS alarms, so they need
  // topping up as those get consumed; one-offs that already fired get cleaned up here too.
  useEffect(() => {
    if (!isReady) return;
    syncAllReminders().catch(() => {});
  }, [isReady]);

  // Recurring rules post the occurrences that came due while the app was closed, then
  // move their next due date forward. Runs once the database is loaded, before any screen
  // reads balances, so the ledger and account totals agree from the first frame.
  useEffect(() => {
    if (!isReady) return;
    try {
      postDueRecurringTransactions();
    } catch {
      // Never block startup on catch-up posting.
    }
  }, [isReady]);

  // A routine alarm can be dismissed from the notification without the app ever opening,
  // so the runner is also offered whenever the app becomes visible inside its window.
  useEffect(() => {
    if (!isReady) return;

    const check = () => {
      try {
        setActiveRoutine(getActiveRoutine());
      } catch {
        setActiveRoutine(null);
      }
    };

    check();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => sub.remove();
  }, [isReady]);

  useEffect(() => {
    Linking.getInitialURL().then(handleDeepLink);
    const sub = Linking.addEventListener('url', ({ url }) => handleDeepLink(url));
    return () => sub.remove();
  }, [handleDeepLink]);

  // Android's back button steps back to Today before it leaves the app, the way people
  // expect a tabbed app to behave. Sheets and overlays are native Modals, which take the
  // back press themselves while open, so this only ever sees presses on a bare tab.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isLocked || showOnboarding || activeTab === 'HOME') return false;
      setActiveTab('HOME');
      return true;
    });
    return () => sub.remove();
  }, [activeTab, isLocked, showOnboarding]);

  const appActions = useMemo(() => ({ openSearch: () => setIsSearchOpen(true) }), []);

  /**
   * Every callback handed to a screen or sheet, created once. They only call state
   * setters (which React keeps stable), so they never need recreating — and because the
   * screens are memoised, stable callbacks are what let opening a sheet re-render just
   * App and that sheet, instead of every mounted tab behind it.
   */
  const actions = useMemo(() => {
    const openTransactionForm = (type: Transaction['type']) => {
      if (type === 'EXPENSE') setIsExpenseModalOpen(true);
      else if (type === 'INCOME') setIsIncomeModalOpen(true);
      else if (type === 'TRANSFER') setIsTransferModalOpen(true);
    };
    return {
      // Sound + haptic for this fire on TabBarButton's onPressIn (touch-down), not
      // here — see TabBarButton.tsx for why.
      goToTab: (tab: TabType) => setActiveTab(tab),
      goToMoney: () => setActiveTab('MONEY'),
      goToPlanner: () => setActiveTab('PRODUCTIVITY'),
      openAddExpense: () => {
        setEditingTransaction(null);
        setIsExpenseModalOpen(true);
      },
      openAddIncome: () => {
        setEditingTransaction(null);
        setIsIncomeModalOpen(true);
      },
      openTransfer: () => {
        setEditingTransaction(null);
        setIsTransferModalOpen(true);
      },
      selectTransaction: (tx: Transaction) => setSelectedTransaction(tx),
      editTransaction: (tx: Transaction) => {
        setSelectedTransaction(null);
        setEditingTransaction(tx);
        openTransactionForm(tx.type);
      },
      duplicateTransaction: (tx: Transaction) => {
        setSelectedTransaction(null);
        setEditingTransaction(null);
        openTransactionForm(tx.type);
      },
      selectTask: (task: Task) => {
        setSelectedTask(task);
        setIsTaskModalOpen(true);
      },
      openNewTask: () => {
        setSelectedTask(null);
        setIsTaskModalOpen(true);
      },
      editHabit: (habit: Habit) => {
        setSelectedHabit(habit);
        setIsHabitModalOpen(true);
      },
      openNewHabit: () => {
        setSelectedHabit(null);
        setIsHabitModalOpen(true);
      },
      selectNote: (note: Note) => {
        setSelectedNote(note);
        setIsNoteModalOpen(true);
      },
      openNewNote: () => {
        setSelectedNote(null);
        setIsNoteModalOpen(true);
      },
      selectReminder: (reminder: Reminder) => {
        setSelectedReminder(reminder);
        setIsReminderModalOpen(true);
      },
      openNewReminder: () => {
        setSelectedReminder(null);
        setIsReminderModalOpen(true);
      },
      startFocus: (task: Task | null) => {
        setFocusTask(task);
        setIsFocusOpen(true);
      },
      runRoutine: (routine: Routine) => setActiveRoutine(routine),
      openGuide: () => setIsGuideOpen(true),
      openAccounts: () => setIsAccountsModalOpen(true),
      openCategories: () => setIsCategoriesModalOpen(true),
      openBudgets: () => setIsBudgetModalOpen(true),
      openRecurring: () => setIsRecurringModalOpen(true),
      openGoals: () => setIsGoalsModalOpen(true),
      openSavingsChallenge: () => setIsSavingsChallengeModalOpen(true),
      openDebts: () => setIsDebtsModalOpen(true),
      selectSearchResult: (result: SearchResult) => {
        setIsSearchOpen(false);
        if (result.type === 'transaction') {
          setSelectedTransaction(result.item);
          setActiveTab('MONEY');
        } else if (result.type === 'task') {
          setSelectedTask(result.item);
          setIsTaskModalOpen(true);
          setActiveTab('PRODUCTIVITY');
        } else if (result.type === 'habit') {
          setSelectedHabit(result.item);
          setIsHabitModalOpen(true);
          setActiveTab('PRODUCTIVITY');
        } else if (result.type === 'document') {
          setActiveTab('DOCUMENTS');
          // Same as tapping it in Documents: preview first, share from there.
          setDocumentPreviewRequest({ documentId: result.item.id, nonce: Date.now() });
        } else if (result.type === 'note') {
          setSelectedNote(result.item);
          setIsNoteModalOpen(true);
          setActiveTab('PRODUCTIVITY');
        } else if (result.type === 'goal') {
          setActiveTab('MONEY');
          setGoalToOpen(result.item.id);
          setIsGoalsModalOpen(true);
        } else if (result.type === 'debt') {
          setActiveTab('MONEY');
          setDebtToOpen(result.item.id);
          setIsDebtsModalOpen(true);
        } else if (result.type === 'reminder') {
          setSelectedReminder(result.item);
          setIsReminderModalOpen(true);
          setActiveTab('PRODUCTIVITY');
        }
      },
    };
  }, []);

  // Every hook above this line runs unconditionally. The early returns below skip most
  // of the tree, so anything hook-shaped placed after them would be skipped too on those
  // renders — which React reports as "rendered fewer hooks than expected" and treats as a
  // crash. This bit the PIN lock path before onboarding ever existed.
  if (isLocked) {
    return (
      <>
        <StatusBar style="light" />
        <PinLockScreen />
      </>
    );
  }

  if (showOnboarding) {
    return (
      <>
        <StatusBar style={resolvedTheme === 'dark' ? 'light' : 'dark'} />
        <OnboardingScreen onDone={() => setShowOnboarding(false)} />
      </>
    );
  }

  const tabs: { key: TabType; label: string; icon: typeof Home }[] = [
    { key: 'HOME', label: 'Today', icon: Home },
    { key: 'MONEY', label: 'Money', icon: Wallet },
    { key: 'PRODUCTIVITY', label: 'Planner', icon: CheckSquare },
    { key: 'DOCUMENTS', label: 'Documents', icon: FolderOpen },
    { key: 'SETTINGS', label: 'Settings', icon: Settings },
  ];

  return (
    <AppActionsProvider value={appActions}>
    <View className="flex-1 bg-ink-50 dark:bg-ink-950">
      <StatusBar style={resolvedTheme === 'dark' ? 'light' : 'dark'} />

      {/* Main View Area */}
      {/* No app-wide top bar: each screen's own header carries its title, search and
          lock, so the space is not spent repeating the logo on every screen. */}
      <View className="flex-1 px-4" style={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 84 }}>
        {mountedTabs.has('HOME') && (
        <View style={{ flex: 1, display: activeTab === 'HOME' ? 'flex' : 'none' }}>
          <ErrorBoundary label="Home">
          <ScreenBoot fallback={<HomeSkeleton />}>
          <RenderCounter id="Today">
          <HomeScreen
            onNavigateToMoney={actions.goToMoney}
            onNavigateToProductivity={actions.goToPlanner}
            onOpenAddExpense={actions.openAddExpense}
            onOpenAddIncome={actions.openAddIncome}
            onOpenTransfer={actions.openTransfer}
            onSelectTransaction={actions.selectTransaction}
            onSelectTask={actions.selectTask}
            onStartFocus={actions.startFocus}
            onEditHabit={actions.editHabit}
            onOpenGuide={actions.openGuide}
            onOpenSavingsChallenge={actions.openSavingsChallenge}
          />
          </RenderCounter>
          </ScreenBoot>
          </ErrorBoundary>
        </View>
        )}

        {mountedTabs.has('MONEY') && (
        <View style={{ flex: 1, display: activeTab === 'MONEY' ? 'flex' : 'none' }}>
          <ErrorBoundary label="Money">
          <ScreenBoot fallback={<MoneySkeleton />}>
          <ModuleLockGate module="MONEY" label="Money">
          <RenderCounter id="Money">
          <MoneyScreen
            onOpenAddExpense={actions.openAddExpense}
            onOpenAddIncome={actions.openAddIncome}
            onOpenTransfer={actions.openTransfer}
            onOpenAccountsManager={actions.openAccounts}
            onOpenCategoriesManager={actions.openCategories}
            onOpenBudgetManager={actions.openBudgets}
            onOpenRecurringManager={actions.openRecurring}
            onOpenGoalsManager={actions.openGoals}
            onOpenSavingsChallenge={actions.openSavingsChallenge}
            onOpenDebtsManager={actions.openDebts}
            onSelectTransaction={actions.selectTransaction}
          />
          </RenderCounter>
          </ModuleLockGate>
          </ScreenBoot>
          </ErrorBoundary>
        </View>
        )}

        {mountedTabs.has('PRODUCTIVITY') && (
        <View style={{ flex: 1, display: activeTab === 'PRODUCTIVITY' ? 'flex' : 'none' }}>
          <ErrorBoundary label="Planner">
          <ScreenBoot fallback={<ProductivitySkeleton />}>
          <ModuleLockGate module="PRODUCTIVITY" label="Planner">
          <RenderCounter id="Planner">
          <ProductivityScreen
            onSelectTask={actions.selectTask}
            onOpenNewTask={actions.openNewTask}
            onOpenNewHabit={actions.openNewHabit}
            onEditHabit={actions.editHabit}
            onOpenNewNote={actions.openNewNote}
            onSelectNote={actions.selectNote}
            onStartFocus={actions.startFocus}
            onRunRoutine={actions.runRoutine}
            onOpenNewReminder={actions.openNewReminder}
            onSelectReminder={actions.selectReminder}
          />
          </RenderCounter>
          </ModuleLockGate>
          </ScreenBoot>
          </ErrorBoundary>
        </View>
        )}

        {mountedTabs.has('DOCUMENTS') && (
        <View style={{ flex: 1, display: activeTab === 'DOCUMENTS' ? 'flex' : 'none' }}>
          <ErrorBoundary label="Documents">
          <ScreenBoot fallback={<DocumentsSkeleton />}>
          <ModuleLockGate module="DOCUMENTS" label="Documents">
            <RenderCounter id="Documents">
            <DocumentsScreen previewRequest={documentPreviewRequest} />
            </RenderCounter>
          </ModuleLockGate>
          </ScreenBoot>
          </ErrorBoundary>
        </View>
        )}

        {mountedTabs.has('SETTINGS') && (
        <View style={{ flex: 1, display: activeTab === 'SETTINGS' ? 'flex' : 'none' }}>
          <ErrorBoundary label="Settings">
          <ScreenBoot fallback={<SettingsSkeleton />}>
            <RenderCounter id="Settings">
            <SettingsScreen
              onOpenAccountsManager={actions.openAccounts}
              onOpenCategoriesManager={actions.openCategories}
              onOpenGuide={actions.openGuide}
            />
            </RenderCounter>
          </ScreenBoot>
          </ErrorBoundary>
        </View>
        )}
      </View>

      {/* Bottom Tab Bar — a floating pill, always dark regardless of app theme, so the
          active-tab highlight only ever needs to contrast against one background. It spans
          the width (less a margin) so all five labels fit even on a narrow phone. */}
      <View
        pointerEvents="box-none"
        style={{ position: 'absolute', left: 12, right: 12, bottom: insets.bottom + 12 }}
      >
        <View
          className="flex-row items-center px-1.5 py-1.5"
          style={{
            gap: 2,
            borderRadius: 999,
            backgroundColor: isDark ? '#000000' : ink[900],
            shadowColor: '#000',
            shadowOpacity: 0.25,
            shadowRadius: 16,
            shadowOffset: { width: 0, height: 8 },
            elevation: 12,
          }}
        >
          {tabs.map(({ key, label, icon: Icon }) => (
            <TabBarButton
              key={key}
              label={label}
              icon={Icon}
              active={activeTab === key}
              isDark={isDark}
              onPress={() => actions.goToTab(key)}
            />
          ))}
        </View>
      </View>

      {/* Global Modals */}
      <RenderCounter id="Sheets">
      <ExpenseFormModal
        isOpen={isExpenseModalOpen}
        onClose={() => {
          setIsExpenseModalOpen(false);
          setEditingTransaction(null);
        }}
        initialTransaction={editingTransaction}
      />

      <IncomeFormModal
        isOpen={isIncomeModalOpen}
        onClose={() => {
          setIsIncomeModalOpen(false);
          setEditingTransaction(null);
        }}
        initialTransaction={editingTransaction}
      />

      <TransferFormModal
        isOpen={isTransferModalOpen}
        onClose={() => {
          setIsTransferModalOpen(false);
          setEditingTransaction(null);
        }}
        initialTransaction={editingTransaction}
      />

      <TransactionDetailModal
        transaction={selectedTransaction}
        isOpen={Boolean(selectedTransaction)}
        onClose={() => setSelectedTransaction(null)}
        onEdit={actions.editTransaction}
        onDuplicate={actions.duplicateTransaction}
      />

      <AccountsManagerModal isOpen={isAccountsModalOpen} onClose={() => setIsAccountsModalOpen(false)} />

      <CategoryManagerModal isOpen={isCategoriesModalOpen} onClose={() => setIsCategoriesModalOpen(false)} />

      <BudgetManagerModal isOpen={isBudgetModalOpen} onClose={() => setIsBudgetModalOpen(false)} />

      <RecurringManagerModal isOpen={isRecurringModalOpen} onClose={() => setIsRecurringModalOpen(false)} />

      <GoalsManagerModal
        isOpen={isGoalsModalOpen}
        openItemId={goalToOpen}
        onClose={() => {
          setIsGoalsModalOpen(false);
          setGoalToOpen(null);
        }}
      />

      <SavingsChallengeManagerModal
        isOpen={isSavingsChallengeModalOpen}
        onClose={() => setIsSavingsChallengeModalOpen(false)}
      />

      <DebtsManagerModal
        isOpen={isDebtsModalOpen}
        openItemId={debtToOpen}
        onClose={() => {
          setIsDebtsModalOpen(false);
          setDebtToOpen(null);
        }}
      />

      <TaskDetailModal
        task={selectedTask}
        isOpen={isTaskModalOpen}
        onClose={() => {
          setIsTaskModalOpen(false);
          setSelectedTask(null);
        }}
        onStartFocus={actions.startFocus}
      />

      <HabitFormModal
        habit={selectedHabit}
        isOpen={isHabitModalOpen}
        onClose={() => {
          setIsHabitModalOpen(false);
          setSelectedHabit(null);
        }}
      />

      <NoteEditorModal
        note={selectedNote}
        isOpen={isNoteModalOpen}
        onClose={() => {
          setIsNoteModalOpen(false);
          setSelectedNote(null);
        }}
        onSave={({ title, body }) => {
          if (selectedNote) {
            noteRepository.update(selectedNote.id, { title, body });
          } else {
            noteRepository.create({ title, body });
          }
          setIsNoteModalOpen(false);
          setSelectedNote(null);
        }}
        onDelete={
          selectedNote
            ? () => {
                const deleted = selectedNote;
                noteRepository.delete(deleted.id);
                setIsNoteModalOpen(false);
                setSelectedNote(null);
                snackbar.showUndo('Note deleted', () => noteRepository.restore(deleted));
              }
            : undefined
        }
      />

      <ReminderFormModal
        reminder={selectedReminder}
        isOpen={isReminderModalOpen}
        onClose={() => {
          setIsReminderModalOpen(false);
          setSelectedReminder(null);
        }}
      />

      <RoutineRunnerOverlay
        routine={activeRoutine}
        isOpen={Boolean(activeRoutine)}
        onClose={() => setActiveRoutine(null)}
      />

      <FocusOverlay
        isOpen={isFocusOpen}
        task={focusTask}
        onClose={() => setIsFocusOpen(false)}
      />

      <GuideOverlay isOpen={isGuideOpen} onClose={() => setIsGuideOpen(false)} />

      <GlobalSearchOverlay
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onSelectResult={actions.selectSearchResult}
      />
      </RenderCounter>

      <SnackbarHost bottomOffset={insets.bottom + 84} />
    </View>
    </AppActionsProvider>
  );
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  const onLayoutRootView = useCallback(async () => {
    if (fontsLoaded || fontError) {
      await SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }} onLayout={onLayoutRootView}>
      <SafeAreaProvider>
        <ErrorBoundary>
        <ThemeProvider>
          <DatabaseProvider>
            <SecurityProvider>
              <MainApp />
            </SecurityProvider>
          </DatabaseProvider>
        </ThemeProvider>
        </ErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
