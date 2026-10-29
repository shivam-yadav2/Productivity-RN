import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, TextInput, Alert } from 'react-native';
import { Users, Plus, Check, X } from 'lucide-react-native';
import { Transaction } from '../../types';
import { useDatabaseTables } from '../../context/DatabaseContext';
import type { TableName } from '../../database/db';
import {
  splitEvenly,
  saveSplit,
  toggleSettled,
  settleAll,
  outstandingMinor,
  isFullySettled,
} from '../../services/splitService';
import { formatCurrency } from '../../utils/currency';
import { audioService } from '../../services/audioService';
import { ink, accent } from '../../utils/theme';
import { cn } from '../../utils/cn';

/** Every table this component reads, directly or through the services it calls. */
const TABLES: TableName[] = ['transactions', 'settings'];

interface TransactionSplitSectionProps {
  transaction: Transaction;
}

/** Split a bill you paid, and track who has repaid you. */
export const TransactionSplitSection: React.FC<TransactionSplitSectionProps> = ({ transaction }) => {
  const db = useDatabaseTables(TABLES);
  const [isAdding, setIsAdding] = useState(false);
  const [names, setNames] = useState('');

  const currency = db.settings.currency || 'INR';

  // Read the live record rather than the prop: settling updates the table, and a stale
  // prop would leave the row showing an unsettled share after it was ticked.
  const live = useMemo(
    () => db.transactions[transaction.id] ?? transaction,
    [db.transactions, transaction]
  );
  const split = live.split;

  const handleCreate = () => {
    const parts = names
      .split(/[,\n]/)
      .map((n) => n.trim())
      .filter(Boolean);

    if (parts.length === 0) {
      Alert.alert('Add someone', 'Type one or more names, separated by commas.');
      return;
    }

    saveSplit(transaction.id, splitEvenly(live.amountMinor, parts));
    audioService.playSuccessTone();
    setNames('');
    setIsAdding(false);
  };

  const handleRemoveSplit = () => {
    Alert.alert('Remove split?', 'The transaction amount is unchanged.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          saveSplit(transaction.id, undefined);
          audioService.triggerHaptic('light');
        },
      },
    ]);
  };

  const outstanding = split ? outstandingMinor(split) : 0;
  const allSettled = split ? isFullySettled(split) : false;

  return (
    <View className="flex-col gap-2 pt-3 border-t border-ink-100 dark:border-ink-800">
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-1.5">
          <Users size={14} color={ink[500]} />
          <Text className="text-[11px] font-bold uppercase tracking-wider text-ink-600 dark:text-ink-500">
            Split
          </Text>
        </View>

        {split ? (
          <Pressable
            onPress={handleRemoveSplit}
            className="px-2 py-1 rounded-lg active:bg-ink-100 dark:active:bg-ink-800"
          >
            <Text className="text-xs font-semibold text-ink-600 dark:text-ink-500">Remove</Text>
          </Pressable>
        ) : (
          <Pressable
            onPress={() => setIsAdding((v) => !v)}
            className="flex-row items-center gap-1 px-2 py-1 rounded-lg active:bg-ink-100 dark:active:bg-ink-800"
          >
            <Plus size={13} color={ink[500]} />
            <Text className="text-xs font-semibold text-ink-600 dark:text-ink-500">Split this</Text>
          </Pressable>
        )}
      </View>

      {!split && isAdding && (
        <View className="flex-col gap-2">
          <TextInput
            value={names}
            onChangeText={setNames}
            placeholder="Names, comma separated — e.g. Asha, Ben"
            placeholderTextColor={ink[500]}
            autoFocus
            className="px-3 py-2 rounded-xl text-sm bg-ink-50 dark:bg-ink-800/60 border border-ink-200 dark:border-ink-700 text-ink-900 dark:text-ink-100"
          />
          <Text className="text-[11px] text-ink-600 dark:text-ink-400">
            Divided evenly including you. Any rounding remainder stays on your share.
          </Text>
          <Pressable
            onPress={handleCreate}
            className="py-2.5 rounded-xl items-center bg-ink-900 dark:bg-ink-100 active:opacity-90"
          >
            <Text className="text-xs font-bold text-white dark:text-ink-900">Split evenly</Text>
          </Pressable>
        </View>
      )}

      {!split && !isAdding && (
        <Text className="text-[11px] text-ink-600 dark:text-ink-400">
          Paid for other people? Split it and track what comes back.
        </Text>
      )}

      {split && (
        <View className="flex-col gap-1.5">
          <View className="flex-row items-center justify-between px-1">
            <Text className="text-[11px] text-ink-600 dark:text-ink-500">
              Your share {formatCurrency(split.yourShareMinor, currency, { showDecimals: false })}
            </Text>
            {allSettled ? (
              <Text className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                All settled
              </Text>
            ) : (
              <Text className="text-[11px] font-bold" style={{ color: accent.orange.base }}>
                {formatCurrency(outstanding, currency, { showDecimals: false })} owed to you
              </Text>
            )}
          </View>

          {split.shares.map((share) => (
            <Pressable
              key={share.personId}
              onPress={() => {
                toggleSettled(transaction.id, share.personId);
                audioService.triggerHaptic('light');
              }}
              className="flex-row items-center gap-2.5 p-2.5 rounded-xl bg-ink-50 dark:bg-ink-800/50 border border-ink-200/70 dark:border-ink-800 active:opacity-80"
            >
              <View
                className={cn(
                  'w-6 h-6 rounded-lg items-center justify-center border',
                  share.settled
                    ? 'bg-emerald-500 border-emerald-500'
                    : 'border-ink-300 dark:border-ink-600'
                )}
              >
                {share.settled && <Check size={13} color="#ffffff" />}
              </View>

              <Text
                numberOfLines={1}
                className={cn(
                  'flex-1 text-xs font-semibold',
                  share.settled
                    ? 'text-ink-600 dark:text-ink-400 line-through'
                    : 'text-ink-900 dark:text-ink-100'
                )}
              >
                {share.name}
              </Text>

              <Text
                className={cn(
                  'text-xs font-bold',
                  share.settled ? 'text-ink-600 dark:text-ink-400' : 'text-ink-900 dark:text-ink-100'
                )}
              >
                {formatCurrency(share.shareMinor, currency, { showDecimals: false })}
              </Text>
            </Pressable>
          ))}

          {!allSettled && split.shares.length > 1 && (
            <Pressable
              onPress={() => {
                settleAll(transaction.id);
                audioService.playSuccessTone();
              }}
              className="py-2 items-center rounded-xl border border-ink-200 dark:border-ink-700 active:bg-ink-100 dark:active:bg-ink-800"
            >
              <Text className="text-[11px] font-semibold text-ink-600 dark:text-ink-400">
                Mark everyone settled
              </Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
};
