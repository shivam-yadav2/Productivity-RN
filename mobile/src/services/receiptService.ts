import { Transaction, AppDocument } from '../types';
import { dbEngine } from '../database/db';
import { transactionRepository } from '../database/repositories/transactionRepo';
import { pickAndSaveDocument, deleteDocument } from './documentStorage';

/**
 * Attaching receipts to transactions.
 *
 * Both halves already existed — permanent file storage with in-app preview, and the
 * ledger — but nothing connected them, so a receipt lived in Documents with no idea which
 * purchase it belonged to. This is almost entirely wiring.
 *
 * The link is stored on the transaction as document ids. Documents are deliberately NOT
 * deleted when a transaction is (a receipt can outlive a ledger entry, and the file is
 * real data the user chose to keep), so readers must tolerate an id with no document
 * behind it.
 */

/** Documents currently attached to a transaction, skipping any that no longer exist. */
export function getReceipts(transaction: Transaction): AppDocument[] {
  const documents = dbEngine.getTables().documents;
  return (transaction.documentIds || [])
    .map((id) => documents[id])
    .filter((d): d is AppDocument => Boolean(d));
}

/**
 * Opens the file picker, stores the chosen file, and links it to the transaction.
 * Returns the saved document, or null if the user cancelled.
 */
export async function attachReceipt(transactionId: string): Promise<AppDocument | null> {
  const saved = await pickAndSaveDocument();
  if (!saved) return null;

  const transaction = transactionRepository.getById(transactionId);
  if (!transaction) {
    // The transaction vanished while the picker was open — don't leave an orphan file.
    deleteDocument(saved);
    throw new Error('That transaction no longer exists.');
  }

  const nextIds = [...(transaction.documentIds || []), saved.id];
  transactionRepository.update(transactionId, { documentIds: nextIds });
  return saved;
}

/**
 * Unlinks a receipt. `alsoDeleteFile` removes the underlying document too — the caller
 * decides, because "remove from this expense" and "delete this file" are different
 * intentions and guessing wrong destroys data.
 */
export function detachReceipt(
  transactionId: string,
  documentId: string,
  alsoDeleteFile = false
): void {
  const transaction = transactionRepository.getById(transactionId);
  if (!transaction) return;

  transactionRepository.update(transactionId, {
    documentIds: (transaction.documentIds || []).filter((id) => id !== documentId),
  });

  if (alsoDeleteFile) {
    const document = dbEngine.getTables().documents[documentId];
    if (document) deleteDocument(document);
  }
}

/** Which transaction, if any, a document is attached to — for the Documents list. */
export function findTransactionForDocument(documentId: string): Transaction | undefined {
  return Object.values(dbEngine.getTables().transactions).find((t) =>
    (t.documentIds || []).includes(documentId)
  );
}
