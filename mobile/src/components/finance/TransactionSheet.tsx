import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  Keyboard,
  useColorScheme,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { X, Check, ChevronRight, Calendar, Wallet, Tag, ArrowRight } from 'lucide-react-native';
import { Transaction } from '../../types';
import { useDatabaseTables } from '../../context/DatabaseContext';
import type { TableName } from '../../database/db';
import { financeService } from '../../services/financeService';
import { toMinorUnits, SUPPORTED_CURRENCIES } from '../../utils/currency';
import { getTodayDateString, getCurrentTimeString, formatDateDisplay } from '../../utils/date';
import { audioService } from '../../services/audioService';
import { AmountKeypad } from './AmountKeypad';
import { IconHelper } from '../ui/IconHelper';
import { DateField } from '../ui/DateField';
import { ink, accent } from '../../utils/theme';
import { cn } from '../../utils/cn';

/** Every table this component reads, directly or through the services it calls. */
const TABLES: TableName[] = ['accounts', 'categories', 'settings'];

type SheetType = 'EXPENSE' | 'INCOME' | 'TRANSFER';

/** Which editor occupies the bottom panel. `note` hands the space to the system keyboard. */
type PanelMode = 'amount' | 'category' | 'account' | 'toAccount' | 'when' | 'note';

interface TransactionSheetProps {
  type: SheetType;
  isOpen: boolean;
  onClose: () => void;
  initialTransaction?: Transaction | null;
}

/**
 * Full-screen entry form for an expense or income.
 *
 * The layout is fixed: content on top, a constant-height panel at the bottom. Every field
 * edits itself *in that panel* rather than opening a dialog or summoning a different
 * keyboard, so switching between amount, category and account moves nothing on screen.
 * The previous form used the system number pad, which vanished the instant a category was
 * tapped and made the whole sheet resize on every interaction.
 *
 * The note sits directly under the amount rather than buried below the pickers, because
 * "what was this for" is the thing people actually want to record.
 */
export const TransactionSheet: React.FC<TransactionSheetProps> = ({
  type,
  isOpen,
  onClose,
  initialTransaction,
}) => {
  const db = useDatabaseTables(TABLES);
  const isDark = useColorScheme() === 'dark';
  const isExpense = type === 'EXPENSE';
  const isTransfer = type === 'TRANSFER';

  const [amountStr, setAmountStr] = useState('');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [date, setDate] = useState(getTodayDateString());
  const [time, setTime] = useState(getCurrentTimeString());
  const [note, setNote] = useState('');
  const [panel, setPanel] = useState<PanelMode>('amount');
  const [error, setError] = useState('');

  const accounts = useMemo(
    () => Object.values(db.accounts).filter((a) => a.isActive),
    [db.accounts]
  );
  const categories = useMemo(
    () => Object.values(db.categories).filter((c) => c.type === type),
    [db.categories, type]
  );

  const currencyCode = db.settings.currency || 'INR';
  const symbol = SUPPORTED_CURRENCIES[currencyCode]?.symbol ?? '₹';

  useEffect(() => {
    if (!isOpen) return;

    if (initialTransaction) {
      setAmountStr(String(initialTransaction.amountMinor / 100));
      setAccountId(initialTransaction.accountId);
      setCategoryId(initialTransaction.categoryId || '');
      setToAccountId(initialTransaction.destinationAccountId || '');
      setDate(initialTransaction.date);
      setTime(initialTransaction.time || getCurrentTimeString());
      setNote(initialTransaction.note || '');
    } else {
      setAmountStr('');
      setAccountId(db.settings.defaultAccountId || accounts[0]?.id || '');
      setCategoryId(categories[0]?.id || '');
      // Default the destination to a different account than the source, since a transfer
      // to the same account is rejected and picking it first would be a dead end.
      setToAccountId(accounts.find((a) => a.id !== (db.settings.defaultAccountId || accounts[0]?.id))?.id || '');
      setDate(getTodayDateString());
      setTime(getCurrentTimeString());
      setNote('');
    }
    setPanel('amount');
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialTransaction]);

  const selectedAccount = db.accounts[accountId];
  const selectedCategory = categoryId ? db.categories[categoryId] : undefined;
  const accentColor = isExpense ? accent.orange : isTransfer ? accent.purple : accent.blue;

  const openPanel = (next: PanelMode) => {
    // Any non-note panel means the system keyboard must go, or it would fight for the
    // same space and shove the layout upward.
    if (next !== 'note') Keyboard.dismiss();
    setPanel(next);
    audioService.triggerHaptic('light');
  };

  const handleSave = () => {
    const amountMinor = toMinorUnits(amountStr);
    if (amountMinor <= 0) {
      setError('Enter an amount');
      setPanel('amount');
      return;
    }
    if (!accountId) {
      setError('Pick an account');
      setPanel('account');
      return;
    }
    if (!isTransfer && !categoryId) {
      setError('Pick a category');
      setPanel('category');
      return;
    }
    if (isTransfer) {
      if (!toAccountId) {
        setError('Pick where the money goes');
        setPanel('toAccount');
        return;
      }
      if (toAccountId === accountId) {
        setError('Pick two different accounts');
        setPanel('toAccount');
        return;
      }
    }

    const payload = {
      amountMinor,
      accountId,
      categoryId,
      date,
      time,
      note: note.trim() || undefined,
    };

    try {
      if (initialTransaction) {
        financeService.updateTransaction(
          initialTransaction.id,
          isTransfer ? { ...payload, categoryId: undefined, destinationAccountId: toAccountId } : payload
        );
      } else if (isTransfer) {
        financeService.createTransfer({
          amountMinor,
          sourceAccountId: accountId,
          destinationAccountId: toAccountId,
          date,
          time,
          note: note.trim() || undefined,
        });
      } else if (isExpense) {
        financeService.createExpense(payload);
      } else {
        financeService.createIncome(payload);
      }
      audioService.playSuccessTone();
      audioService.triggerHaptic('success');
      onClose();
    } catch (e: any) {
      setError(e?.message || 'Could not save');
    }
  };

  const FieldRow: React.FC<{
    icon: React.ReactNode;
    label: string;
    value: string;
    active: boolean;
    onPress: () => void;
  }> = ({ icon, label, value, active, onPress }) => (
    <Pressable
      onPress={onPress}
      className={cn(
        'flex-row items-center gap-3 px-4 py-3.5 rounded-2xl border',
        active
          ? 'border-transparent'
          : 'bg-surface dark:bg-surface-dark border-ink-200 dark:border-ink-800'
      )}
      style={active ? { backgroundColor: isDark ? accentColor.deep : accentColor.bg } : undefined}
    >
      {icon}
      <Text className="text-xs font-semibold text-ink-600 dark:text-ink-500 flex-1">{label}</Text>
      <Text
        numberOfLines={1}
        className="text-sm font-bold text-ink-900 dark:text-ink-100 max-w-[55%]"
      >
        {value}
      </Text>
      <ChevronRight size={14} color={ink[500]} />
    </Pressable>
  );

  return (
    <Modal visible={isOpen} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaView className="flex-1 bg-ink-50 dark:bg-ink-950">
        {/* Header */}
        <View className="flex-row items-center justify-between px-3 py-2">
          <Pressable
            onPress={onClose}
            hitSlop={8}
            className="p-2 rounded-xl active:bg-ink-100 dark:active:bg-ink-800"
            accessibilityLabel="Cancel"
          >
            <X size={20} color={ink[500]} />
          </Pressable>
          <Text className="text-sm font-bold text-ink-900 dark:text-ink-100">
            {initialTransaction ? 'Edit' : 'New'}{' '}
            {isExpense ? 'expense' : isTransfer ? 'transfer' : 'income'}
          </Text>
          <Pressable
            onPress={handleSave}
            hitSlop={8}
            className="flex-row items-center gap-1 px-3 py-2 rounded-xl bg-ink-900 dark:bg-ink-100 active:opacity-90"
          >
            <Check size={15} color={isDark ? ink[900] : '#FFFFFF'} />
            <Text className="text-xs font-bold text-white dark:text-ink-900">Save</Text>
          </Pressable>
        </View>

        <ScrollView
          className="flex-1"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, gap: 12 }}
        >
          {/* Amount — tapping it swaps the panel back to the keypad. */}
          <Pressable onPress={() => openPanel('amount')} className="items-center py-4">
            <Text className="text-[11px] font-bold uppercase tracking-widest text-ink-600 dark:text-ink-400 mb-1">
              {isExpense ? 'Amount spent' : isTransfer ? 'Amount moved' : 'Amount received'}
            </Text>
            <View className="flex-row items-baseline">
              <Text
                className="font-jakarta-extrabold text-3xl mr-1"
                style={{ color: isDark ? ink[400] : ink[500] }}
              >
                {symbol}
              </Text>
              <Text
                className="font-jakarta-extrabold text-5xl tracking-tight"
                style={{ color: amountStr ? (isDark ? ink[50] : ink[900]) : ink[400] }}
              >
                {amountStr || '0'}
              </Text>
            </View>
            {panel === 'amount' && (
              <View
                className="h-0.5 w-24 rounded-full mt-2"
                style={{ backgroundColor: accentColor.base }}
              />
            )}
          </Pressable>

          {/* Note, deliberately high up — it is what people most want to record. */}
          <TextInput
            value={note}
            onChangeText={setNote}
            onFocus={() => setPanel('note')}
            placeholder="What was this for?"
            placeholderTextColor={ink[500]}
            className="px-4 py-3.5 rounded-2xl text-base bg-surface dark:bg-surface-dark border border-ink-200 dark:border-ink-800 text-ink-900 dark:text-ink-100"
          />

          {!isTransfer && (
            <FieldRow
              icon={
                selectedCategory ? (
                  <IconHelper name={selectedCategory.icon} size={16} color={selectedCategory.color} />
                ) : (
                  <Tag size={16} color={ink[500]} />
                )
              }
              label="Category"
              value={selectedCategory?.name ?? 'Choose'}
              active={panel === 'category'}
              onPress={() => openPanel('category')}
            />
          )}

          <FieldRow
            icon={<Wallet size={16} color={ink[500]} />}
            label={isTransfer ? 'From' : 'Account'}
            value={selectedAccount?.name ?? 'Choose'}
            active={panel === 'account'}
            onPress={() => openPanel('account')}
          />

          {isTransfer && (
            <FieldRow
              icon={<ArrowRight size={16} color={ink[500]} />}
              label="To"
              value={db.accounts[toAccountId]?.name ?? 'Choose'}
              active={panel === 'toAccount'}
              onPress={() => openPanel('toAccount')}
            />
          )}

          <FieldRow
            icon={<Calendar size={16} color={ink[500]} />}
            label="When"
            value={`${formatDateDisplay(date)}, ${time}`}
            active={panel === 'when'}
            onPress={() => openPanel('when')}
          />

          {error ? (
            <Text className="text-xs text-rose-500 font-semibold px-1">{error}</Text>
          ) : null}
        </ScrollView>

        {/* Bottom panel — constant height so switching fields never moves the layout. */}
        {panel !== 'note' && (
          <View
            className="border-t border-ink-200 dark:border-ink-800 bg-surface dark:bg-surface-dark px-2 pt-2"
            style={{ height: 280 }}
          >
            {panel === 'amount' && <AmountKeypad value={amountStr} onChange={setAmountStr} />}

            {panel === 'category' && (
              <ScrollView contentContainerStyle={{ paddingBottom: 12 }}>
                <View className="flex-row flex-wrap">
                  {categories.map((cat) => {
                    const selected = cat.id === categoryId;
                    return (
                      <Pressable
                        key={cat.id}
                        onPress={() => {
                          setCategoryId(cat.id);
                          setError('');
                          audioService.triggerHaptic('light');
                        }}
                        style={{ width: '25%' }}
                        className="items-center p-2"
                      >
                        <View
                          className="w-12 h-12 rounded-2xl items-center justify-center"
                          style={{
                            backgroundColor: selected ? cat.color : isDark ? ink[800] : ink[100],
                          }}
                        >
                          <IconHelper
                            name={cat.icon}
                            size={20}
                            color={selected ? '#FFFFFF' : ink[500]}
                          />
                        </View>
                        <Text
                          numberOfLines={1}
                          className={cn(
                            'text-[11px] mt-1 text-center',
                            selected
                              ? 'font-bold text-ink-900 dark:text-ink-100'
                              : 'text-ink-600 dark:text-ink-500'
                          )}
                        >
                          {cat.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>
            )}

            {(panel === 'account' || panel === 'toAccount') && (
              <ScrollView contentContainerStyle={{ paddingBottom: 12, gap: 8, padding: 8 }}>
                {accounts.map((acc) => {
                  const isDestination = panel === 'toAccount';
                  const selected = acc.id === (isDestination ? toAccountId : accountId);
                  // The other side of a transfer can't be the same account, so it is shown
                  // dimmed and inert rather than silently failing on save.
                  const blocked = isTransfer && acc.id === (isDestination ? accountId : toAccountId);
                  return (
                    <Pressable
                      key={acc.id}
                      disabled={blocked}
                      onPress={() => {
                        if (isDestination) setToAccountId(acc.id);
                        else setAccountId(acc.id);
                        setError('');
                        audioService.triggerHaptic('light');
                      }}
                      className={cn(
                        'flex-row items-center gap-3 p-3 rounded-2xl border',
                        selected
                          ? 'border-transparent'
                          : 'border-ink-200 dark:border-ink-800',
                        blocked && 'opacity-35'
                      )}
                      style={
                        selected
                          ? { backgroundColor: isDark ? accentColor.deep : accentColor.bg }
                          : undefined
                      }
                    >
                      <View
                        className="w-8 h-8 rounded-xl items-center justify-center"
                        style={{ backgroundColor: acc.color }}
                      >
                        <IconHelper name={acc.icon} size={15} color="#FFFFFF" />
                      </View>
                      <Text className="flex-1 text-sm font-semibold text-ink-900 dark:text-ink-100">
                        {acc.name}
                      </Text>
                      {selected && <Check size={16} color={ink[500]} />}
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}

            {panel === 'when' && (
              <ScrollView contentContainerStyle={{ padding: 10, gap: 12 }}>
                <DateField mode="date" label="Date" value={date} onChange={setDate} />
                <DateField mode="time" label="Time" value={time} onChange={setTime} />
              </ScrollView>
            )}
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
};
