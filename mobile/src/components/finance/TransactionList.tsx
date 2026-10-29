import React, { useState, useMemo, useCallback } from 'react';
import { View, Text, TextInput, Pressable, FlatList, ListRenderItem } from 'react-native';
import { Transaction, TransactionType } from '../../types';
import { useDatabaseTables } from '../../context/DatabaseContext';
import type { TableName } from '../../database/db';
import { useTheme } from '../../context/ThemeContext';
import { transactionRepository } from '../../database/repositories/transactionRepo';
import { TransactionItem } from './TransactionItem';
import {
  formatDateDisplay,
  getMonthYearKey,
  getMonthBounds,
  shiftMonthKey,
  formatMonthYearShort,
} from '../../utils/date';
import {
  Search,
  Filter,
  Plus,
  SlidersHorizontal,
  X,
  ChevronLeft,
  ChevronRight,
  CalendarRange,
} from 'lucide-react-native';
import { Select } from '../ui/Select';
import { cn } from '../../utils/cn';
import { ink } from '../../utils/theme';
import { buttonIconColor } from '../ui/Button';

/** Every table this component reads, directly or through the services it calls. */
const TABLES: TableName[] = ['transactions', 'accounts', 'categories', 'settings'];

interface TransactionListProps {
  onSelectTransaction: (tx: Transaction) => void;
  onOpenAddExpense: () => void;
  onOpenAddIncome: () => void;
  onOpenTransfer: () => void;
  limit?: number;
  /**
   * Everything the screen shows above the ledger. The ledger is the screen's scrolling
   * list (see below), so the rest of the screen rides along as its header.
   */
  header?: React.ReactElement;
}

/** Only the first rows get an entrance animation; past this they mount plainly.
 *  Dozens of simultaneous Reanimated entries is a real cost on a mid-range phone. */
const ANIMATE_FIRST_N = 12;

/** One row of the virtualized feed: a date heading, or a transaction within a date's card. */
type FeedRow =
  | { kind: 'date'; key: string; label: string }
  | { kind: 'tx'; key: string; tx: Transaction; index: number; first: boolean; last: boolean };

export const TransactionList: React.FC<TransactionListProps> = ({
  onSelectTransaction,
  onOpenAddExpense,
  onOpenAddIncome,
  limit,
  header,
}) => {
  const db = useDatabaseTables(TABLES);
  const isDark = useTheme().resolvedTheme === 'dark';
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<TransactionType | 'ALL'>('ALL');
  const [selectedAccount, setSelectedAccount] = useState<string>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [showFilters, setShowFilters] = useState(false);

  // The ledger opens on the current month rather than the whole history: rendering every
  // transaction ever recorded was what made this screen slow to appear, since all of them
  // were mounted at once with no virtualization.
  const [monthKey, setMonthKey] = useState(() => getMonthYearKey());
  const [allTime, setAllTime] = useState(false);

  const transactions = useMemo(() => {
    const bounds = allTime ? undefined : getMonthBounds(monthKey);
    return transactionRepository.filter({
      query: searchQuery,
      type: selectedType,
      accountId: selectedAccount === 'ALL' ? undefined : selectedAccount,
      categoryId: selectedCategory === 'ALL' ? undefined : selectedCategory,
      startDate: bounds?.startDate,
      endDate: bounds?.endDate,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db.transactions, searchQuery, selectedType, selectedAccount, selectedCategory, monthKey, allTime]);

  const totalInScope = transactions.length;
  const displayedTransactions = limit ? transactions.slice(0, limit) : transactions;

  // Flattened for the FlatList: a heading per date, then that date's transactions, each
  // knowing whether it opens or closes its date's card so the rounded group still draws.
  const rows = useMemo(() => {
    const out: FeedRow[] = [];
    let index = 0;
    for (let i = 0; i < displayedTransactions.length; i++) {
      const tx = displayedTransactions[i];
      const prev = displayedTransactions[i - 1];
      const next = displayedTransactions[i + 1];
      const first = !prev || prev.date !== tx.date;
      if (first) out.push({ kind: 'date', key: `date-${tx.date}`, label: formatDateDisplay(tx.date) });
      out.push({ kind: 'tx', key: tx.id, tx, index: index++, first, last: !next || next.date !== tx.date });
    }
    return out;
  }, [displayedTransactions]);

  const hasActiveFilters =
    selectedType !== 'ALL' || selectedAccount !== 'ALL' || selectedCategory !== 'ALL' || Boolean(searchQuery);

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedType('ALL');
    setSelectedAccount('ALL');
    setSelectedCategory('ALL');
  };

  const isCurrentMonth = monthKey === getMonthYearKey();

  const accountOptions = [
    { label: 'All Accounts', value: 'ALL' },
    ...Object.values(db.accounts).map((acc) => ({ label: acc.name, value: acc.id })),
  ];
  const categoryOptions = [
    { label: 'All Categories', value: 'ALL' },
    ...Object.values(db.categories).map((cat) => ({ label: `${cat.name} (${cat.type})`, value: cat.id })),
  ];

  const renderRow = useCallback<ListRenderItem<FeedRow>>(
    ({ item }) => {
      if (item.kind === 'date') {
        return (
          <Text className="text-[11px] font-bold uppercase tracking-wider text-ink-600 dark:text-ink-500 px-1 pt-3 pb-1">
            {item.label}
          </Text>
        );
      }
      const { tx } = item;
      return (
        <View
          className={cn(
            'bg-surface dark:bg-surface-dark border-x border-ink-200 dark:border-ink-800 overflow-hidden',
            item.first ? 'rounded-t-lg border-t' : 'border-t border-t-ink-100 dark:border-t-ink-800',
            item.last && 'rounded-b-lg border-b'
          )}
        >
          <TransactionItem
            transaction={tx}
            index={item.index}
            animate={item.index < ANIMATE_FIRST_N}
            category={tx.categoryId ? db.categories[tx.categoryId] : undefined}
            sourceAccount={db.accounts[tx.accountId]}
            destAccount={tx.destinationAccountId ? db.accounts[tx.destinationAccountId] : undefined}
            currency={db.accounts[tx.accountId]?.currency || db.settings.currency || 'INR'}
            onPress={onSelectTransaction}
          />
        </View>
      );
    },
    [db.categories, db.accounts, db.settings.currency, onSelectTransaction]
  );

  /*
   * Virtualized: only the rows on screen (plus a small window around them) are mounted,
   * however many transactions the month or "All time" holds. It used to sit inside the
   * screen's ScrollView, where a FlatList cannot virtualize, so every row was mounted at
   * once behind a "show 40 more" step. The list is now the screen's scroller itself, and
   * the rest of the screen is its header. The header is an element, not a component, so
   * typing in the search box re-renders it in place rather than remounting (and
   * unfocusing) it.
   */
  return (
    <FlatList
      data={rows}
      keyExtractor={(row) => row.key}
      renderItem={renderRow}
      ListHeaderComponent={
        <View style={{ gap: 12, paddingBottom: 4 }}>
          {header}
          {/* Month scope — arrows step through months; the label toggles to all-time. */}
          {!limit && (
            <View className="flex-row items-center justify-between bg-ink-50 dark:bg-ink-800/50 border border-ink-200 dark:border-ink-700 rounded-2xl px-1.5 py-1.5">
              <Pressable
                onPress={() => setMonthKey((k) => shiftMonthKey(k, -1))}
                disabled={allTime}
                accessibilityLabel="Previous month"
                className={cn(
                  'p-2 rounded-xl active:bg-ink-200/70 dark:active:bg-ink-700',
                  allTime && 'opacity-30'
                )}
              >
                <ChevronLeft size={17} color={ink[500]} />
              </Pressable>

              <Pressable
                onPress={() => setAllTime((v) => !v)}
                accessibilityLabel={allTime ? 'Switch to monthly view' : 'Show all time'}
                className="flex-1 flex-row items-center justify-center gap-1.5 py-1 rounded-xl active:bg-ink-200/60 dark:active:bg-ink-700/60"
              >
                <CalendarRange size={13} color={ink[500]} />
                <Text className="text-[13px] font-bold text-ink-900 dark:text-ink-100">
                  {allTime ? 'All time' : formatMonthYearShort(monthKey)}
                </Text>
                <Text className="text-[11px] font-medium text-ink-600 dark:text-ink-400">
                  {totalInScope} {totalInScope === 1 ? 'entry' : 'entries'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => setMonthKey((k) => shiftMonthKey(k, 1))}
                disabled={allTime || isCurrentMonth}
                accessibilityLabel="Next month"
                className={cn(
                  'p-2 rounded-xl active:bg-ink-200/70 dark:active:bg-ink-700',
                  (allTime || isCurrentMonth) && 'opacity-30'
                )}
              >
                <ChevronRight size={17} color={ink[500]} />
              </Pressable>
            </View>
          )}

          {/* Search & Filter Bar */}
          <View className="flex-col gap-2">
            <View className="flex-row items-center gap-2">
              <View className="flex-1 relative justify-center">
                <View className="absolute left-3 z-10">
                  <Search size={16} color={ink[500]} />
                </View>
                <TextInput
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  placeholder="Search transactions..."
                  placeholderTextColor={ink[500]}
                  className="w-full pl-9 pr-8 py-2 text-xs bg-surface dark:bg-surface-dark border border-ink-200 dark:border-ink-800 rounded-md text-ink-900 dark:text-ink-100"
                />
                {searchQuery ? (
                  <Pressable onPress={() => setSearchQuery('')} className="absolute right-2.5">
                    <X size={14} color={ink[500]} />
                  </Pressable>
                ) : null}
              </View>

              <Pressable
                onPress={() => setShowFilters(!showFilters)}
                className={cn(
                  'p-2.5 rounded-md border flex-row items-center gap-1.5',
                  showFilters || hasActiveFilters
                    ? 'bg-ink-900 border-ink-900 dark:bg-ink-100 dark:border-ink-100'
                    : 'bg-surface dark:bg-surface-dark border-ink-200 dark:border-ink-800'
                )}
              >
                <SlidersHorizontal size={14} color={showFilters || hasActiveFilters ? '#ffffff' : ink[500]} />
              </Pressable>
            </View>

            {/* Filter Drawer */}
            {showFilters && (
              <View className="p-3 bg-ink-50 dark:bg-ink-800 rounded-md border border-ink-200 dark:border-ink-700 flex-col gap-2.5">
                {/* Type selector */}
                <View className="flex-row items-center gap-1.5 flex-wrap">
                  <Text className="text-ink-600 dark:text-ink-500 font-medium mr-1 text-[11px]">Type:</Text>
                  {(['ALL', 'EXPENSE', 'INCOME', 'TRANSFER'] as const).map((type) => (
                    <Pressable
                      key={type}
                      onPress={() => setSelectedType(type)}
                      className={cn(
                        'px-2 py-1 rounded',
                        selectedType === type ? 'bg-ink-900 dark:bg-ink-100' : 'bg-ink-200 dark:bg-ink-700'
                      )}
                    >
                      <Text
                        className={cn(
                          'text-[11px] font-medium',
                          selectedType === type ? 'text-white dark:text-ink-900' : 'text-ink-600 dark:text-ink-400'
                        )}
                      >
                        {type === 'ALL' ? 'All' : type}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                {/* Account & Category Filter Row */}
                <View className="flex-row gap-2">
                  <View className="flex-1">
                    <Select
                      label="Account"
                      value={selectedAccount}
                      onChange={setSelectedAccount}
                      options={accountOptions}
                    />
                  </View>
                  <View className="flex-1">
                    <Select
                      label="Category"
                      value={selectedCategory}
                      onChange={setSelectedCategory}
                      options={categoryOptions}
                    />
                  </View>
                </View>

                {hasActiveFilters && (
                  <Pressable onPress={clearFilters} className="pt-1">
                    <Text className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                      Clear all active filters
                    </Text>
                  </Pressable>
                )}
              </View>
            )}
          </View>
        </View>
      }
      ListEmptyComponent={
      <View className="py-12 px-4 items-center justify-center bg-surface dark:bg-surface-dark rounded-lg border border-ink-200 dark:border-ink-800">
        <View className="w-10 h-10 rounded-md bg-ink-100 dark:bg-ink-800 items-center justify-center mb-3">
          <Filter size={20} color={ink[500]} />
        </View>
        <Text className="text-xs font-semibold text-ink-900 dark:text-ink-100">
          {hasActiveFilters
            ? 'No matching transactions'
            : allTime
              ? 'No transactions yet'
              : `Nothing in ${formatMonthYearShort(monthKey)}`}
        </Text>
        <Text className="text-[11px] text-ink-600 dark:text-ink-500 text-center max-w-xs mt-1">
          {hasActiveFilters
            ? 'Try resetting the filters or modifying your search query.'
            : allTime
              ? 'Start tracking your spending and personal income today.'
              : 'Use the arrows to check another month, or tap the month name for all time.'}
        </Text>
        {!hasActiveFilters && allTime && (
          <View className="flex-row items-center gap-2 mt-4">
            <Pressable
              onPress={onOpenAddExpense}
              className="px-3 py-1.5 bg-ink-900 dark:bg-ink-100 rounded-md flex-row items-center gap-1"
            >
              <Plus size={14} color={buttonIconColor('primary', isDark)} />
              <Text className="text-xs font-semibold text-white dark:text-ink-900">Add Expense</Text>
            </Pressable>
            <Pressable
              onPress={onOpenAddIncome}
              className="px-3 py-1.5 border border-ink-200 dark:border-ink-700 rounded-md"
            >
              <Text className="text-xs font-semibold text-ink-900 dark:text-ink-100">Add Income</Text>
            </Pressable>
          </View>
        )}
      </View>
      }
      contentContainerStyle={{ paddingBottom: 32 }}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      initialNumToRender={14}
      maxToRenderPerBatch={12}
      windowSize={9}
      showsVerticalScrollIndicator={false}
    />
  );
};
