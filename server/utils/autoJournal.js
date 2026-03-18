/**
 * Auto-Journal Posting Utility
 * Creates double-entry journal entries automatically when transactions are posted.
 * This ensures the GL Ledger, Trial Balance, and Ledger reports reflect all transactions.
 */

const { getDb } = require('../db/schema');

// ── Helpers ──────────────────────────────────────────────────────────────────

function getSystemAccount(db, company_id, code) {
  return db.prepare('SELECT id FROM accounts WHERE company_id = ? AND code = ?').get(company_id, code);
}

function nextJVNumber(db, company_id) {
  const last = db.prepare(
    `SELECT entry_number FROM journal_entries WHERE company_id = ? ORDER BY id DESC LIMIT 1`
  ).get(company_id);
  if (!last?.entry_number) return 'JV-001';
  const parts = last.entry_number.split('-');
  const n = parseInt(parts[parts.length - 1], 10) || 0;
  return `JV-${String(n + 1).padStart(3, '0')}`;
}

function createAutoJE(db, { company_id, entry_date, narration, reference, entry_type, lines }) {
  const validLines = lines.filter(l => l.account_id && ((l.debit || 0) > 0.001 || (l.credit || 0) > 0.001));
  if (validLines.length < 2) return null;

  const totalDebit  = validLines.reduce((s, l) => s + (l.debit  || 0), 0);
  const totalCredit = validLines.reduce((s, l) => s + (l.credit || 0), 0);
  if (Math.abs(totalDebit - totalCredit) > 0.01) return null; // must balance

  const entryNum = nextJVNumber(db, company_id);
  const result = db.prepare(
    `INSERT INTO journal_entries (company_id, entry_number, entry_date, narration, reference, entry_type, total_debit, total_credit, status)
     VALUES (?,?,?,?,?,?,?,?,'posted')`
  ).run(company_id, entryNum, entry_date, narration || null, reference || null, entry_type || 'auto', totalDebit, totalCredit);

  const entryId = result.lastInsertRowid;
  const insertLine = db.prepare(
    `INSERT INTO journal_entry_lines (entry_id, account_id, debit, credit, narration) VALUES (?,?,?,?,?)`
  );
  for (const line of validLines) {
    insertLine.run(entryId, line.account_id, line.debit || 0, line.credit || 0, line.narration || null);
  }
  return entryId;
}

// ── Transaction Auto-Posting Functions ───────────────────────────────────────

/**
 * Sales Invoice Posted:
 *   Dr: Accounts Receivable (1200)  = total_amount
 *   Cr: Sales Revenue (6000)        = taxable_amount
 *   Cr: GST Payable CGST (3200)     = cgst_amount
 *   Cr: GST Payable SGST (3201)     = sgst_amount
 *   Cr: GST Payable IGST (3202)     = igst_amount
 */
function autoPostSalesInvoice(company_id, invoice) {
  try {
    const db = getDb();
    const { invoice_date, invoice_number, customer_name, taxable_amount, cgst_amount, sgst_amount, igst_amount, total_amount } = invoice;

    const arAcc    = getSystemAccount(db, company_id, '1200');
    const salesAcc = getSystemAccount(db, company_id, '6000');
    const cgstAcc  = getSystemAccount(db, company_id, '3200');
    const sgstAcc  = getSystemAccount(db, company_id, '3201');
    const igstAcc  = getSystemAccount(db, company_id, '3202');

    if (!arAcc || !salesAcc) return;

    const lines = [
      { account_id: arAcc.id,    debit: total_amount || 0,   credit: 0,                  narration: `Receivable: ${customer_name}` },
      { account_id: salesAcc.id, debit: 0,                   credit: taxable_amount || 0, narration: invoice_number },
    ];
    if ((cgst_amount || 0) > 0 && cgstAcc) lines.push({ account_id: cgstAcc.id, debit: 0, credit: cgst_amount, narration: 'CGST Output' });
    if ((sgst_amount || 0) > 0 && sgstAcc) lines.push({ account_id: sgstAcc.id, debit: 0, credit: sgst_amount, narration: 'SGST Output' });
    if ((igst_amount || 0) > 0 && igstAcc) lines.push({ account_id: igstAcc.id, debit: 0, credit: igst_amount, narration: 'IGST Output' });

    createAutoJE(db, {
      company_id, entry_date: invoice_date,
      narration: `Sales Invoice: ${invoice_number} — ${customer_name}`,
      reference: invoice_number, entry_type: 'auto', lines
    });
  } catch (e) { console.error('[autoJournal] Sales invoice error:', e.message); }
}

/**
 * Purchase Bill Posted:
 *   Dr: Purchase of Materials (7100) = taxable_amount
 *   Dr: ITC CGST (1400)              = cgst_amount
 *   Dr: ITC SGST (1401)              = sgst_amount
 *   Dr: ITC IGST (1402)              = igst_amount
 *   Cr: Accounts Payable (3100)      = total_amount
 */
function autoPostPurchaseBill(company_id, bill) {
  try {
    const db = getDb();
    const { bill_date, bill_number, vendor_name, taxable_amount, cgst_amount, sgst_amount, igst_amount, total_amount } = bill;

    const apAcc    = getSystemAccount(db, company_id, '3100');
    const purchAcc = getSystemAccount(db, company_id, '7100');
    const itcCgst  = getSystemAccount(db, company_id, '1400');
    const itcSgst  = getSystemAccount(db, company_id, '1401');
    const itcIgst  = getSystemAccount(db, company_id, '1402');

    if (!apAcc || !purchAcc) return;

    const lines = [
      { account_id: purchAcc.id, debit: taxable_amount || 0, credit: 0,             narration: `Purchase from ${vendor_name}` },
    ];
    if ((cgst_amount || 0) > 0 && itcCgst) lines.push({ account_id: itcCgst.id, debit: cgst_amount, credit: 0, narration: 'ITC CGST' });
    if ((sgst_amount || 0) > 0 && itcSgst) lines.push({ account_id: itcSgst.id, debit: sgst_amount, credit: 0, narration: 'ITC SGST' });
    if ((igst_amount || 0) > 0 && itcIgst) lines.push({ account_id: itcIgst.id, debit: igst_amount, credit: 0, narration: 'ITC IGST' });
    lines.push({ account_id: apAcc.id, debit: 0, credit: total_amount || 0, narration: bill_number });

    createAutoJE(db, {
      company_id, entry_date: bill_date,
      narration: `Purchase Bill: ${bill_number} — ${vendor_name}`,
      reference: bill_number, entry_type: 'auto', lines
    });
  } catch (e) { console.error('[autoJournal] Purchase bill error:', e.message); }
}

/**
 * Receipt Voucher:
 *   Dr: Cash & Bank (1100)       = amount
 *   Cr: Accounts Receivable (1200) = amount
 */
function autoPostReceipt(company_id, payment) {
  try {
    const db = getDb();
    const { payment_date, payment_number, party_name, amount } = payment;

    const bankAcc = getSystemAccount(db, company_id, '1100');
    const arAcc   = getSystemAccount(db, company_id, '1200');
    if (!bankAcc || !arAcc) return;

    createAutoJE(db, {
      company_id, entry_date: payment_date,
      narration: `Receipt: ${payment_number} from ${party_name || 'Customer'}`,
      reference: payment_number, entry_type: 'receipt',
      lines: [
        { account_id: bankAcc.id, debit: amount, credit: 0,      narration: `Receipt from ${party_name}` },
        { account_id: arAcc.id,   debit: 0,      credit: amount, narration: payment_number },
      ]
    });
  } catch (e) { console.error('[autoJournal] Receipt error:', e.message); }
}

/**
 * Payment Voucher:
 *   Dr: Accounts Payable (3100)  = amount
 *   Cr: Cash & Bank (1100)       = amount
 */
function autoPostPayment(company_id, payment) {
  try {
    const db = getDb();
    const { payment_date, payment_number, party_name, amount } = payment;

    const bankAcc = getSystemAccount(db, company_id, '1100');
    const apAcc   = getSystemAccount(db, company_id, '3100');
    if (!bankAcc || !apAcc) return;

    createAutoJE(db, {
      company_id, entry_date: payment_date,
      narration: `Payment: ${payment_number} to ${party_name || 'Vendor'}`,
      reference: payment_number, entry_type: 'payment',
      lines: [
        { account_id: apAcc.id,   debit: amount, credit: 0,      narration: payment_number },
        { account_id: bankAcc.id, debit: 0,      credit: amount, narration: `Payment to ${party_name}` },
      ]
    });
  } catch (e) { console.error('[autoJournal] Payment error:', e.message); }
}

/**
 * Expense Posted:
 *   Dr: Expense Account (linked account_id or 9200 Misc)  = total_amount
 *   Cr: Cash & Bank (1100)                                = total_amount
 */
function autoPostExpense(company_id, expense) {
  try {
    const db = getDb();
    const { expense_date, expense_number, description, total_amount, account_id } = expense;

    const bankAcc  = getSystemAccount(db, company_id, '1100');
    const expAccId = account_id || getSystemAccount(db, company_id, '9200')?.id;
    if (!bankAcc || !expAccId) return;

    createAutoJE(db, {
      company_id, entry_date: expense_date,
      narration: `Expense: ${expense_number} — ${description}`,
      reference: expense_number, entry_type: 'auto',
      lines: [
        { account_id: expAccId,   debit: total_amount, credit: 0,            narration: description },
        { account_id: bankAcc.id, debit: 0,            credit: total_amount, narration: expense_number },
      ]
    });
  } catch (e) { console.error('[autoJournal] Expense error:', e.message); }
}

/**
 * Other Income Posted:
 *   Dr: Cash & Bank (1100)       = total_amount
 *   Cr: Income Account (linked or 6200 Other Income) = total_amount
 */
function autoPostIncome(company_id, income) {
  try {
    const db = getDb();
    const { income_date, income_number, description, total_amount, account_id } = income;

    const bankAcc  = getSystemAccount(db, company_id, '1100');
    const incAccId = account_id || getSystemAccount(db, company_id, '6200')?.id;
    if (!bankAcc || !incAccId) return;

    createAutoJE(db, {
      company_id, entry_date: income_date,
      narration: `Income: ${income_number} — ${description}`,
      reference: income_number, entry_type: 'auto',
      lines: [
        { account_id: bankAcc.id, debit: total_amount, credit: 0,            narration: description },
        { account_id: incAccId,   debit: 0,            credit: total_amount, narration: income_number },
      ]
    });
  } catch (e) { console.error('[autoJournal] Income error:', e.message); }
}

module.exports = {
  autoPostSalesInvoice,
  autoPostPurchaseBill,
  autoPostReceipt,
  autoPostPayment,
  autoPostExpense,
  autoPostIncome,
};
