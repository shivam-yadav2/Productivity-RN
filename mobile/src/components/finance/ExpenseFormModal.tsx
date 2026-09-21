import React from 'react';
import { Transaction } from '../../types';
import { TransactionSheet } from './TransactionSheet';

interface ExpenseFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTransaction?: Transaction | null;
}

/**
 * Kept as a named wrapper so App.tsx's wiring is unchanged, but the form itself is now
 * the shared full-screen expense sheet — see TransactionSheet for why the old
 * dialog layout had to go.
 */
export const ExpenseFormModal: React.FC<ExpenseFormModalProps> = ({ isOpen, onClose, initialTransaction }) => (
  <TransactionSheet
    type="EXPENSE"
    isOpen={isOpen}
    onClose={onClose}
    initialTransaction={initialTransaction}
  />
);
