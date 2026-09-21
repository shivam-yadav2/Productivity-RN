import React from 'react';
import { Transaction } from '../../types';
import { TransactionSheet } from './TransactionSheet';

interface IncomeFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTransaction?: Transaction | null;
}

/**
 * Kept as a named wrapper so App.tsx's wiring is unchanged, but the form itself is now
 * the shared full-screen income sheet — see TransactionSheet for why the old
 * dialog layout had to go.
 */
export const IncomeFormModal: React.FC<IncomeFormModalProps> = ({ isOpen, onClose, initialTransaction }) => (
  <TransactionSheet
    type="INCOME"
    isOpen={isOpen}
    onClose={onClose}
    initialTransaction={initialTransaction}
  />
);
