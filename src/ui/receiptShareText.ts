import { ar } from './copy/ar';
import type { ReceiptTransaction } from './components/TransactionReceiptDocument';

/**
 * Plain-text receipt for sharing (FR-11): the same public, already-scoped
 * fields the printable document shows — never cost, profit, or drawer facts.
 * Built only for transactions that passed canIssueTransactionReceipt.
 */
export function buildReceiptShareText(transaction: ReceiptTransaction): string {
  const currency = ar.units.currencyShort;
  const issuer = transaction.yard_name ?? ar.app.name;
  const lines: string[] = [
    `${issuer} — ${ar.receipt.title}`,
    ar.receipt.nonTaxNotice,
    `${ar.receipt.receiptNumberLabel}: ${transaction.number ?? ''}`,
    `${ar.receipt.transactionTypeLabel}: ${ar.history.typeLabels[transaction.type]}`,
    `${ar.receipt.businessDateLabel}: ${transaction.business_date}`,
  ];
  const party = transaction.party?.name ?? transaction.party?.phone ?? null;
  if (party) lines.push(`${ar.receipt.partyLabel}: ${party}`);
  if (transaction.lines.length > 0) {
    lines.push(`${ar.receipt.linesTitle}:`);
    for (const line of transaction.lines) {
      lines.push(`- ${line.material_name}: ${line.net_kg} ${ar.units.kilogram} × ${line.price_per_kg} = ${line.line_total} ${currency}`);
    }
  }
  if (transaction.payment_direction) {
    lines.push(`${ar.receipt.directionLabel}: ${transaction.payment_direction === 'in' ? ar.payment.directionIn : ar.payment.directionOut}`);
  }
  lines.push(`${ar.receipt.totalLabel}: ${transaction.total_amount} ${currency}`);
  lines.push(`${ar.receipt.cashLabel}: ${transaction.amount_cash} ${currency}`);
  lines.push(`${ar.receipt.balanceLabel}: ${transaction.balance_amount} ${currency}`);
  if (transaction.note) lines.push(`${ar.receipt.noteLabel}: ${transaction.note}`);
  return lines.join('\n');
}
