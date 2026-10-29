import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, Alert, ActivityIndicator } from 'react-native';
import { Paperclip, Plus, X } from 'lucide-react-native';
import { Transaction, AppDocument } from '../../types';
import { useDatabaseTables } from '../../context/DatabaseContext';
import type { TableName } from '../../database/db';
import { getReceipts, attachReceipt, detachReceipt } from '../../services/receiptService';
import { getDocumentIconName, shareDocument } from '../../services/documentStorage';
import { DocumentPreviewModal } from '../documents/DocumentPreviewModal';
import { IconHelper } from '../ui/IconHelper';
import { audioService } from '../../services/audioService';
import { ink } from '../../utils/theme';

/** Every table this component reads, directly or through the services it calls. */
const TABLES: TableName[] = ['documents', 'transactions'];

interface TransactionReceiptsProps {
  transaction: Transaction;
}

/** Receipts attached to a transaction — add, preview, or unlink. */
export const TransactionReceipts: React.FC<TransactionReceiptsProps> = ({ transaction }) => {
  const db = useDatabaseTables(TABLES);
  const [isAttaching, setIsAttaching] = useState(false);
  const [previewing, setPreviewing] = useState<AppDocument | null>(null);

  const receipts = useMemo(
    () => getReceipts(transaction),
    // Re-read when either the link list or the underlying documents change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [transaction.documentIds, db.documents, db.transactions]
  );

  const handleAttach = async () => {
    if (isAttaching) return;
    setIsAttaching(true);
    try {
      const saved = await attachReceipt(transaction.id);
      if (saved) audioService.playSuccessTone();
    } catch (e: any) {
      Alert.alert('Could not attach', e?.message || 'Please try again.');
    } finally {
      setIsAttaching(false);
    }
  };

  const handleDetach = (doc: AppDocument) => {
    // Unlinking and deleting are different intentions, so the choice is explicit rather
    // than assumed — a receipt can legitimately outlive the ledger entry.
    Alert.alert('Remove receipt', `"${doc.name}"`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Unlink only',
        onPress: () => {
          detachReceipt(transaction.id, doc.id, false);
          audioService.triggerHaptic('light');
        },
      },
      {
        text: 'Delete file',
        style: 'destructive',
        onPress: () => {
          detachReceipt(transaction.id, doc.id, true);
          audioService.triggerHaptic('medium');
        },
      },
    ]);
  };

  return (
    <View className="flex-col gap-2 pt-3 border-t border-ink-100 dark:border-ink-800">
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-1.5">
          <Paperclip size={14} color={ink[500]} />
          <Text className="text-[11px] font-bold uppercase tracking-wider text-ink-600 dark:text-ink-500">
            Receipts {receipts.length > 0 && `(${receipts.length})`}
          </Text>
        </View>
        <Pressable
          onPress={handleAttach}
          disabled={isAttaching}
          className="flex-row items-center gap-1 px-2 py-1 rounded-lg active:bg-ink-100 dark:active:bg-ink-800"
        >
          {isAttaching ? (
            <ActivityIndicator size="small" color={ink[500]} />
          ) : (
            <Plus size={13} color={ink[500]} />
          )}
          <Text className="text-xs font-semibold text-ink-600 dark:text-ink-500">
            {isAttaching ? 'Adding…' : 'Attach'}
          </Text>
        </Pressable>
      </View>

      {receipts.length === 0 ? (
        <Text className="text-[11px] text-ink-600 dark:text-ink-400">
          Attach a photo or PDF of the receipt to keep it with this entry.
        </Text>
      ) : (
        <View className="flex-col gap-1.5">
          {receipts.map((doc) => (
            <View
              key={doc.id}
              className="flex-row items-center gap-2.5 p-2.5 rounded-xl bg-ink-50 dark:bg-ink-800/50 border border-ink-200/70 dark:border-ink-800"
            >
              <Pressable
                onPress={() => setPreviewing(doc)}
                className="flex-row items-center gap-2.5 flex-1 min-w-0"
              >
                <View className="w-8 h-8 rounded-lg items-center justify-center bg-blue-50 dark:bg-blue-950/50">
                  <IconHelper
                    name={getDocumentIconName(doc.mimeType, doc.originalFileName)}
                    size={16}
                    color="#2563eb"
                  />
                </View>
                <Text
                  numberOfLines={1}
                  className="flex-1 text-xs font-semibold text-ink-900 dark:text-ink-100"
                >
                  {doc.name}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => handleDetach(doc)}
                hitSlop={6}
                accessibilityLabel="Remove receipt"
                className="p-1 rounded-lg active:bg-ink-200/60 dark:active:bg-ink-700"
              >
                <X size={14} color={ink[500]} />
              </Pressable>
            </View>
          ))}
        </View>
      )}

      <DocumentPreviewModal
        document={previewing}
        isOpen={Boolean(previewing)}
        onClose={() => setPreviewing(null)}
        onShare={() => previewing && shareDocument(previewing)}
        // Renaming and deleting belong to the Documents screen; from here the X button is
        // the way to remove a receipt, so these are intentionally inert.
        onRename={() => {}}
        onDelete={() => setPreviewing(null)}
      />
    </View>
  );
};
