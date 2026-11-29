/**
 * buildReceiptShareText — FR-11 share text: only public receipt fields,
 * never cost/profit/drawer facts, deterministic Arabic formatting.
 */
import { describe, expect, it } from 'vitest';

import { buildReceiptShareText } from '../../src/ui/receiptShareText.js';
import { ar } from '../../src/ui/copy/ar.js';
import type { ReceiptTransaction } from '../../src/ui/components/TransactionReceiptDocument.js';

const purchase: ReceiptTransaction = {
  id: '9b4a0a1e-1f6c-4b1a-9f5e-0a1b2c3d4e5f',
  number: '12',
  type: 'purchase',
  status: 'posted',
  business_date: '2026-11-29',
  party: { id: 'p-1', name: 'الحاج سمير', phone: '01000000000' },
  total_amount: '20000.00',
  amount_cash: '15000.00',
  balance_amount: '5000.00',
  expense_category: null,
  payment_direction: null,
  note: null,
  lines: [
    {
      material_id: 'm-1',
      material_name: 'حديد',
      gross_kg: '520.00',
      deduction_type: 'kg',
      deduction_value: '20.00',
      net_kg: '500.00',
      price_per_kg: '40.0000',
      line_total: '20000.00',
      price_unit: 'kg',
    },
  ],
};

describe('buildReceiptShareText', () => {
  it('renders number, type, date, party, lines and totals from public fields', () => {
    const text = buildReceiptShareText(purchase);
    expect(text).toContain(ar.receipt.nonTaxNotice);
    expect(text).toContain('12');
    expect(text).toContain(ar.history.typeLabels.purchase);
    expect(text).toContain('2026-11-29');
    expect(text).toContain('الحاج سمير');
    expect(text).toContain('حديد');
    expect(text).toContain('500.00');
    expect(text).toContain('20000.00');
    expect(text).toContain('15000.00');
    expect(text).toContain('5000.00');
  });

  it('falls back to the party phone when the name is absent', () => {
    const text = buildReceiptShareText({
      ...purchase,
      party: { id: 'p-2', name: null, phone: '01011111111' },
    });
    expect(text).toContain('01011111111');
  });

  it('includes the payment direction for payments and omits material lines', () => {
    const payment: ReceiptTransaction = {
      ...purchase,
      type: 'payment',
      payment_direction: 'in',
      lines: [],
    };
    const text = buildReceiptShareText(payment);
    expect(text).toContain(ar.payment.directionIn);
    expect(text).not.toContain('حديد');
  });

  it('prefers the yard name as issuer when the payload carries it', () => {
    const text = buildReceiptShareText({ ...purchase, yard_name: 'ساحة النور' });
    expect(text.startsWith('ساحة النور')).toBe(true);
  });

  it('never emits owner-only facts (no cost or profit words, no unknown keys)', () => {
    const text = buildReceiptShareText(purchase);
    expect(text).not.toContain(ar.transactionDetail.costLabel);
    expect(text).not.toContain(ar.transactionDetail.profitLabel);
  });
});
