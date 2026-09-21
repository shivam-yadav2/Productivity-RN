import React from 'react';
import { Transaction } from '../../types';
import { TransactionSheet } from './TransactionSheet';

interface TransferFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTransaction?: Transaction | null;
}

/**
 * Kept as a named wrapper so App.tsx's wiring is unchanged, but transfers now use the
 * same full-screen sheet as expenses and income — all three money-entry flows are opened
 * from the same toolbar, so behaving differently from each other was the oddest part of
 * the old forms.
 */
export const TransferFormModal: React.FC<TransferFormModalProps> = ({
  isOpen,
  onClose,
  initialTransaction,
}) => (
  <TransactionSheet
    type="TRANSFER"
    isOpen={isOpen}
    onClose={onClose}
    initialTransaction={initialTransaction}
  />
);
