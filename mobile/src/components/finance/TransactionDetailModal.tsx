import React, { useState } from 'react';
import { View, Text } from 'react-native';
import { Transaction } from '../../types';
import { useDatabaseTables } from '../../context/DatabaseContext';
import type { TableName } from '../../database/db';
import { financeService } from '../../services/financeService';
import { formatCurrency } from '../../utils/currency';
import { formatFullDate } from '../../utils/date';
import { Modal } from '../ui/Modal';
import { TransactionReceipts } from './TransactionReceipts';
import { TransactionSplitSection } from './TransactionSplitSection';
import { Button, buttonTextColor } from '../ui/Button';
import { IconHelper } from '../ui/IconHelper';
import { Trash2, Copy, Edit3, ArrowLeftRight, AlertTriangle } from 'lucide-react-native';
import { audioService } from '../../services/audioService';

/** Every table this component reads, directly or through the services it calls. */
const TABLES: TableName[] = ['transactions', 'accounts', 'categories', 'settings'];

interface TransactionDetailModalProps {
  transaction: Transaction | null;
  isOpen: boolean;
  onClose: () => void;
  onEdit: (tx: Transaction) => void;
  onDuplicate: (tx: Transaction) => void;
}

export const TransactionDetailModal: React.FC<TransactionDetailModalProps> = ({
  transaction,
  isOpen,
  onClose,
  onEdit,
  onDuplicate,
}) => {
  const db = useDatabaseTables(TABLES);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  if (!transaction) return null;

  const isExpense = transaction.type === 'EXPENSE';
  const isIncome = transaction.type === 'INCOME';
  const isTransfer = transaction.type === 'TRANSFER';

  const category = transaction.categoryId ? db.categories[transaction.categoryId] : undefined;
  const sourceAccount = db.accounts[transaction.accountId];
  const destAccount = transaction.destinationAccountId
    ? db.accounts[transaction.destinationAccountId]
    : undefined;

  const currency = sourceAccount?.currency || db.settings.currency || 'INR';

  const handleDelete = () => {
    try {
      financeService.deleteTransaction(transaction.id);
      audioService.triggerHaptic('medium');
      setShowDeleteConfirm(false);
      onClose();
    } catch (e: any) {
      setDeleteError(e?.message || 'Failed to delete transaction.');
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Transaction Details" maxWidth="sm">
      <View className="flex-col gap-5">
        {/* Amount & Type Hero Card */}
        <View className="items-center justify-center p-5 bg-ink-50 dark:bg-ink-800/40 rounded-2xl border border-ink-200/70 dark:border-ink-800">
          <View
            className="w-12 h-12 rounded-2xl items-center justify-center mb-2 border"
            style={{
              backgroundColor: isTransfer ? '#eff6ff' : isIncome ? '#f0fdf4' : `${category?.color || '#f43f5e'}15`,
              borderColor: isTransfer ? '#bfdbfe' : isIncome ? '#bbf7d0' : `${category?.color || '#f43f5e'}30`,
            }}
          >
            {isTransfer ? (
              <ArrowLeftRight size={24} color="#2563eb" />
            ) : (
              <IconHelper
                name={category?.icon || (isIncome ? 'Coins' : 'Tag')}
                size={24}
                color={isIncome ? '#16a34a' : category?.color || '#e11d48'}
              />
            )}
          </View>

          <Text
            className={
              isIncome
                ? 'text-2xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400'
                : isExpense
                ? 'text-2xl font-bold tracking-tight text-ink-900 dark:text-ink-100'
                : 'text-2xl font-bold tracking-tight text-blue-600 dark:text-blue-400'
            }
          >
            {isIncome ? '+' : isExpense ? '-' : '↔ '}
            {formatCurrency(transaction.amountMinor, currency, { showDecimals: true })}
          </Text>

          <Text className="text-xs font-semibold text-ink-600 dark:text-ink-400 uppercase tracking-wider mt-1">
            {transaction.type}
          </Text>
        </View>

        {/* Breakdown List */}
        <View className="flex-col gap-2.5">
          {!isTransfer && (
            <View className="flex-row items-center justify-between py-1.5 border-b border-ink-100 dark:border-ink-800/70">
              <Text className="text-ink-600 dark:text-ink-400 text-xs font-medium">Category</Text>
              <View className="flex-row items-center gap-1.5">
                <IconHelper name={category?.icon || 'Tag'} size={16} color="#8A8680" />
                <Text className="font-medium text-ink-900 dark:text-ink-100">
                  {category?.name || 'Uncategorized'}
                </Text>
              </View>
            </View>
          )}

          <View className="flex-row items-center justify-between py-1.5 border-b border-ink-100 dark:border-ink-800/70">
            <Text className="text-ink-600 dark:text-ink-400 text-xs font-medium">
              {isTransfer ? 'From Account' : 'Account'}
            </Text>
            <Text className="font-medium text-ink-900 dark:text-ink-100">
              {sourceAccount?.name || 'Unknown Account'}
            </Text>
          </View>

          {isTransfer && (
            <View className="flex-row items-center justify-between py-1.5 border-b border-ink-100 dark:border-ink-800/70">
              <Text className="text-ink-600 dark:text-ink-400 text-xs font-medium">To Account</Text>
              <Text className="font-medium text-ink-900 dark:text-ink-100">
                {destAccount?.name || 'Unknown Account'}
              </Text>
            </View>
          )}

          <View className="flex-row items-center justify-between py-1.5 border-b border-ink-100 dark:border-ink-800/70">
            <Text className="text-ink-600 dark:text-ink-400 text-xs font-medium">Date & Time</Text>
            <Text className="font-medium text-ink-800 dark:text-ink-200 text-xs">
              {formatFullDate(transaction.date, transaction.time)}
            </Text>
          </View>

          {transaction.note && (
            <View className="flex-col gap-1 py-1.5 border-b border-ink-100 dark:border-ink-800/70">
              <Text className="text-ink-600 dark:text-ink-400 text-xs font-medium">Note</Text>
              <Text className="text-xs text-ink-800 dark:text-ink-200 bg-ink-50 dark:bg-ink-800/50 p-2.5 rounded-xl">
                {transaction.note}
              </Text>
            </View>
          )}

          {transaction.tags && transaction.tags.length > 0 && (
            <View className="flex-row items-center justify-between py-1.5">
              <Text className="text-ink-600 dark:text-ink-400 text-xs font-medium">Tags</Text>
              <View className="flex-row items-center gap-1.5 flex-wrap">
                {transaction.tags.map((t) => (
                  <View key={t} className="px-2 py-0.5 bg-ink-100 dark:bg-ink-800 rounded-md">
                    <Text className="text-xs text-ink-700 dark:text-ink-300 font-medium">#{t}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}
        </View>

        {/* Delete Confirmation Box */}
        {showDeleteConfirm ? (
          <View className="p-3.5 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-xl flex-col gap-2.5">
            <View className="flex-row items-center gap-2">
              <AlertTriangle size={16} color="#be123c" />
              <Text className="text-rose-700 dark:text-rose-300 text-xs font-semibold flex-1">
                Confirm permanent transaction deletion?
              </Text>
            </View>
            <Text className="text-[11px] text-rose-600 dark:text-rose-400">
              This will automatically restore the account balance according to financial invariant rules.
            </Text>
            {deleteError ? (
              <Text className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold">{deleteError}</Text>
            ) : null}
            <View className="flex-row items-center gap-2 justify-end mt-1">
              <Button size="sm" variant="ghost" onPress={() => setShowDeleteConfirm(false)}>
                <Text className={buttonTextColor.ghost}>Cancel</Text>
              </Button>
              <Button size="sm" variant="danger" onPress={handleDelete}>
                <Text className={buttonTextColor.danger}>Confirm Delete</Text>
              </Button>
            </View>
          </View>
        ) : (
          <>
          {/* Receipts live with the purchase they belong to, rather than only in Documents. */}
          <TransactionReceipts transaction={transaction} />

          {/* Splitting only makes sense for money that left the account. */}
          {transaction.type === 'EXPENSE' && <TransactionSplitSection transaction={transaction} />}

          {/* Action Buttons */}
          <View className="flex-row gap-2 pt-2 border-t border-ink-100 dark:border-ink-800">
            <Button
              variant="outline"
              size="sm"
              style={{ flex: 1 }}
              onPress={() => {
                onClose();
                onEdit(transaction);
              }}
            >
              <Edit3 size={16} color="#27272a" />
              <Text className={buttonTextColor.outline}>Edit</Text>
            </Button>
            <Button
              variant="outline"
              size="sm"
              style={{ flex: 1 }}
              onPress={() => {
                onClose();
                onDuplicate(transaction);
              }}
            >
              <Copy size={16} color="#27272a" />
              <Text className={buttonTextColor.outline}>Copy</Text>
            </Button>
            <Button variant="danger" size="sm" style={{ flex: 1 }} onPress={() => setShowDeleteConfirm(true)}>
              <Trash2 size={16} color="#ffffff" />
              <Text className={buttonTextColor.danger}>Delete</Text>
            </Button>
          </View>
          </>
        )}
      </View>
    </Modal>
  );
};
