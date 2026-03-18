const express = require('express');
const router = express.Router();
const { getDb } = require('../db/schema');
const { authenticateToken } = require('../middleware/auth');
const { autoPostExpense, autoPostIncome } = require('../utils/autoJournal');

// ─── HELPER: auto-number ─────────────────────────────────────────────────────
function nextNum(db, table, col, prefix, company_id) {
  const last = db.prepare(`SELECT ${col} FROM ${table} WHERE company_id = ? AND ${col} IS NOT NULL ORDER BY id DESC LIMIT 1`).get(company_id);
  if (!last || !last[col]) return `${prefix}-001`;
  const parts = last[col].split('-');
  const n = parseInt(parts[parts.length - 1], 10) || 0;
  return `${prefix}-${String(n + 1).padStart(3, '0')}`;
}

// ─── CHART OF ACCOUNTS ───────────────────────────────────────────────────────
router.get('/accounts', authenticateToken, (req, res) => {
  const { company_id } = req.query;
  const db = getDb();
  res.json(db.prepare('SELECT * FROM accounts WHERE company_id = ? ORDER BY type, code').all(company_id));
});

router.post('/accounts', authenticateToken, (req, res) => {
  const { company_id, code, name, type, parent_id, description, opening_balance } = req.body;
  const db = getDb();
  const result = db.prepare(`INSERT INTO accounts (company_id, code, name, type, parent_id, description, opening_balance) VALUES (?,?,?,?,?,?,?)`).run(company_id, code, name, type, parent_id || null, description || null, opening_balance || 0);
  res.json(db.prepare('SELECT * FROM accounts WHERE id = ?').get(result.lastInsertRowid));
});

router.put('/accounts/:id', authenticateToken, (req, res) => {
  const { code, name, type, description, opening_balance } = req.body;
  const db = getDb();
  db.prepare(`UPDATE accounts SET code=?, name=?, type=?, opening_balance=? WHERE id=?`).run(code, name, type, opening_balance || 0, req.params.id);
  res.json(db.prepare('SELECT * FROM accounts WHERE id = ?').get(req.params.id));
});

// ─── JOURNAL ENTRIES ─────────────────────────────────────────────────────────
router.get('/journal-entries', authenticateToken, (req, res) => {
  const { company_id, from_date, to_date, search } = req.query;
  const db = getDb();
  let sql = `SELECT je.*, GROUP_CONCAT(jel.account_id) as account_ids FROM journal_entries je LEFT JOIN journal_entry_lines jel ON je.id = jel.entry_id WHERE je.company_id = ?`;
  const params = [company_id];
  if (from_date) { sql += ' AND je.entry_date >= ?'; params.push(from_date); }
  if (to_date) { sql += ' AND je.entry_date <= ?'; params.push(to_date); }
  if (search) { sql += ' AND (je.entry_number LIKE ? OR je.narration LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }
  sql += ' GROUP BY je.id ORDER BY je.entry_date DESC, je.id DESC';
  const entries = db.prepare(sql).all(...params);
  res.json(entries);
});

router.get('/journal-entries/:id', authenticateToken, (req, res) => {
  const db = getDb();
  const entry = db.prepare('SELECT * FROM journal_entries WHERE id = ?').get(req.params.id);
  if (!entry) return res.status(404).json({ error: 'Entry not found' });
  const lines = db.prepare(`
    SELECT jel.*, a.name as account_name, a.code as account_code, a.type as account_type
    FROM journal_entry_lines jel
    LEFT JOIN accounts a ON jel.account_id = a.id
    WHERE jel.entry_id = ?
    ORDER BY jel.id
  `).all(req.params.id);
  res.json({ ...entry, lines });
});

router.post('/journal-entries', authenticateToken, (req, res) => {
  const { company_id, entry_date, narration, reference, entry_type, lines } = req.body;
  const db = getDb();

  if (!lines || lines.length < 2) return res.status(400).json({ error: 'At least 2 lines required' });
  const totalDebit = lines.reduce((s, l) => s + (parseFloat(l.debit_amount) || 0), 0);
  const totalCredit = lines.reduce((s, l) => s + (parseFloat(l.credit_amount) || 0), 0);
  if (Math.abs(totalDebit - totalCredit) > 0.01) return res.status(400).json({ error: 'Debit and Credit must be equal' });

  const entryNum = nextNum(db, 'journal_entries', 'entry_number', 'JV', company_id);

  const result = db.prepare(`INSERT INTO journal_entries (company_id, entry_number, entry_date, narration, reference, entry_type, total_debit, total_credit, status)
    VALUES (?,?,?,?,?,?,?,?,'posted')`).run(company_id, entryNum, entry_date, narration || null, reference || null, entry_type || 'manual', totalDebit, totalCredit);

  const entryId = result.lastInsertRowid;
  const insertLine = db.prepare(`INSERT INTO journal_entry_lines (entry_id, account_id, debit, credit, narration, cost_center) VALUES (?,?,?,?,?,?)`);

  db.exec('BEGIN');
  try {
    for (const line of lines) {
      insertLine.run(entryId, line.account_id, parseFloat(line.debit_amount) || 0, parseFloat(line.credit_amount) || 0, line.narration || null, line.cost_center || null);
    }
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }

  const entry = db.prepare('SELECT * FROM journal_entries WHERE id = ?').get(entryId);
  const savedLines = db.prepare(`SELECT jel.*, jel.debit as debit_amount, jel.credit as credit_amount, a.name as account_name FROM journal_entry_lines jel LEFT JOIN accounts a ON jel.account_id = a.id WHERE jel.entry_id = ?`).all(entryId);
  res.json({ ...entry, lines: savedLines });
});

router.put('/journal-entries/:id', authenticateToken, (req, res) => {
  const { entry_date, narration, reference, lines } = req.body;
  const db = getDb();
  const existing = db.prepare('SELECT * FROM journal_entries WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Entry not found' });

  if (lines) {
    const totalDebit = lines.reduce((s, l) => s + (parseFloat(l.debit_amount) || 0), 0);
    const totalCredit = lines.reduce((s, l) => s + (parseFloat(l.credit_amount) || 0), 0);
    if (Math.abs(totalDebit - totalCredit) > 0.01) return res.status(400).json({ error: 'Debit and Credit must be equal' });

    db.prepare(`UPDATE journal_entries SET entry_date=?, narration=?, reference=?, total_debit=?, total_credit=? WHERE id=?`).run(entry_date || existing.entry_date, narration || null, reference || null, totalDebit, totalCredit, req.params.id);

    db.prepare('DELETE FROM journal_entry_lines WHERE entry_id = ?').run(req.params.id);
    const insertLine = db.prepare(`INSERT INTO journal_entry_lines (entry_id, account_id, debit, credit, narration, cost_center) VALUES (?,?,?,?,?,?)`);
    db.exec('BEGIN');
    try {
      for (const line of lines) insertLine.run(req.params.id, line.account_id, parseFloat(line.debit_amount) || 0, parseFloat(line.credit_amount) || 0, line.narration || null, line.cost_center || null);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  }

  const entry = db.prepare('SELECT * FROM journal_entries WHERE id = ?').get(req.params.id);
  const savedLines = db.prepare(`SELECT jel.*, jel.debit as debit_amount, jel.credit as credit_amount, a.name as account_name FROM journal_entry_lines jel LEFT JOIN accounts a ON jel.account_id = a.id WHERE jel.entry_id = ?`).all(req.params.id);
  res.json({ ...entry, lines: savedLines });
});

router.delete('/journal-entries/:id', authenticateToken, (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM journal_entry_lines WHERE entry_id = ?').run(req.params.id);
  db.prepare('DELETE FROM journal_entries WHERE id = ?').run(req.params.id);
  res.json({ message: 'Deleted' });
});

// ─── EXPENSES ────────────────────────────────────────────────────────────────
router.get('/expenses', authenticateToken, (req, res) => {
  const { company_id, from_date, to_date, expense_type, payment_mode, search } = req.query;
  const db = getDb();
  let sql = 'SELECT e.*, a.name as account_name FROM expenses e LEFT JOIN accounts a ON e.account_id = a.id WHERE e.company_id = ?';
  const params = [company_id];
  if (from_date) { sql += ' AND e.expense_date >= ?'; params.push(from_date); }
  if (to_date) { sql += ' AND e.expense_date <= ?'; params.push(to_date); }
  if (expense_type) { sql += ' AND e.expense_type = ?'; params.push(expense_type); }
  if (payment_mode) { sql += ' AND e.payment_mode = ?'; params.push(payment_mode); }
  if (search) { sql += ' AND (e.description LIKE ? OR e.party_name LIKE ? OR e.reference LIKE ?)'; params.push(`%${search}%`, `%${search}%`, `%${search}%`); }
  sql += ' ORDER BY e.expense_date DESC, e.id DESC';
  res.json(db.prepare(sql).all(...params));
});

router.post('/expenses', authenticateToken, (req, res) => {
  const { company_id, expense_date, description, amount, gst_amount, total_amount, expense_type,
    payment_mode, account_id, party_name, reference, bank_account_id, notes } = req.body;
  const db = getDb();
  if (!company_id || !expense_date || !description || !amount) return res.status(400).json({ error: 'Required fields missing' });
  const expNum = nextNum(db, 'expenses', 'expense_number', 'EXP', company_id);
  const result = db.prepare(`
    INSERT INTO expenses (company_id, expense_number, expense_date, description, amount, gst_amount, total_amount, expense_type, payment_mode, account_id, party_name, reference, bank_account_id, notes, status)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(company_id, expNum, expense_date, description, parseFloat(amount) || 0, parseFloat(gst_amount) || 0,
    parseFloat(total_amount) || parseFloat(amount) || 0,
    expense_type || 'indirect', payment_mode || 'cash', account_id || null, party_name || null, reference || null, bank_account_id || null, notes || null, 'posted');
  const savedExpense = db.prepare('SELECT * FROM expenses WHERE id = ?').get(result.lastInsertRowid);
  autoPostExpense(company_id, savedExpense);
  res.json(savedExpense);
});

router.put('/expenses/:id', authenticateToken, (req, res) => {
  const { expense_date, description, amount, gst_amount, total_amount, expense_type, payment_mode, account_id, party_name, reference, notes } = req.body;
  const db = getDb();
  db.prepare(`UPDATE expenses SET expense_date=?, description=?, amount=?, gst_amount=?, total_amount=?, expense_type=?, payment_mode=?, account_id=?, party_name=?, reference=?, notes=?, updated_at=datetime('now') WHERE id=?`)
    .run(expense_date, description, parseFloat(amount) || 0, parseFloat(gst_amount) || 0, parseFloat(total_amount) || 0, expense_type || 'indirect', payment_mode || 'cash', account_id || null, party_name || null, reference || null, notes || null, req.params.id);
  res.json(db.prepare('SELECT * FROM expenses WHERE id = ?').get(req.params.id));
});

router.delete('/expenses/:id', authenticateToken, (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM expenses WHERE id = ?').run(req.params.id);
  res.json({ message: 'Deleted' });
});

// ─── OTHER INCOME ────────────────────────────────────────────────────────────
router.get('/income', authenticateToken, (req, res) => {
  const { company_id, from_date, to_date, income_type, search } = req.query;
  const db = getDb();
  let sql = 'SELECT i.*, a.name as account_name FROM income i LEFT JOIN accounts a ON i.account_id = a.id WHERE i.company_id = ?';
  const params = [company_id];
  if (from_date) { sql += ' AND i.income_date >= ?'; params.push(from_date); }
  if (to_date) { sql += ' AND i.income_date <= ?'; params.push(to_date); }
  if (income_type) { sql += ' AND i.income_type = ?'; params.push(income_type); }
  if (search) { sql += ' AND (i.description LIKE ? OR i.party_name LIKE ? OR i.reference LIKE ?)'; params.push(`%${search}%`, `%${search}%`, `%${search}%`); }
  sql += ' ORDER BY i.income_date DESC, i.id DESC';
  res.json(db.prepare(sql).all(...params));
});

router.post('/income', authenticateToken, (req, res) => {
  const { company_id, income_date, description, amount, gst_amount, total_amount, income_type,
    payment_mode, account_id, party_name, reference, bank_account_id, notes } = req.body;
  const db = getDb();
  if (!company_id || !income_date || !description || !amount) return res.status(400).json({ error: 'Required fields missing' });
  const incNum = nextNum(db, 'income', 'income_number', 'INC', company_id);
  const result = db.prepare(`
    INSERT INTO income (company_id, income_number, income_date, description, amount, gst_amount, total_amount, income_type, payment_mode, account_id, party_name, reference, bank_account_id, notes, status)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
  `).run(company_id, incNum, income_date, description, parseFloat(amount) || 0, parseFloat(gst_amount) || 0,
    parseFloat(total_amount) || parseFloat(amount) || 0,
    income_type || 'indirect', payment_mode || 'cash', account_id || null, party_name || null, reference || null, bank_account_id || null, notes || null, 'posted');
  const savedIncome = db.prepare('SELECT * FROM income WHERE id = ?').get(result.lastInsertRowid);
  autoPostIncome(company_id, savedIncome);
  res.json(savedIncome);
});

router.put('/income/:id', authenticateToken, (req, res) => {
  const { income_date, description, amount, gst_amount, total_amount, income_type, payment_mode, account_id, party_name, reference, notes } = req.body;
  const db = getDb();
  db.prepare(`UPDATE income SET income_date=?, description=?, amount=?, gst_amount=?, total_amount=?, income_type=?, payment_mode=?, account_id=?, party_name=?, reference=?, notes=?, updated_at=datetime('now') WHERE id=?`)
    .run(income_date, description, parseFloat(amount) || 0, parseFloat(gst_amount) || 0, parseFloat(total_amount) || 0, income_type || 'indirect', payment_mode || 'cash', account_id || null, party_name || null, reference || null, notes || null, req.params.id);
  res.json(db.prepare('SELECT * FROM income WHERE id = ?').get(req.params.id));
});

router.delete('/income/:id', authenticateToken, (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM income WHERE id = ?').run(req.params.id);
  res.json({ message: 'Deleted' });
});

// ─── CASH BOOK ───────────────────────────────────────────────────────────────
router.get('/cash-book', authenticateToken, (req, res) => {
  const { company_id, from_date, to_date, payment_mode } = req.query;
  const db = getDb();
  const fd = from_date || new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0];
  const td = to_date || new Date().toISOString().split('T')[0];
  const mode = payment_mode || 'cash';

  // Opening balance = all transactions before from_date
  // Note: sales_invoices/purchase_bills don't have payment_mode; use bank_transactions for mode filter
  const openingBankTxns = db.prepare(`SELECT COALESCE(SUM(bt.credit - bt.debit),0) as amt FROM bank_transactions bt JOIN bank_accounts ba ON bt.bank_account_id=ba.id WHERE ba.company_id=? AND bt.transaction_date < ?`).get(company_id, fd);
  const openingExpenses = db.prepare(`SELECT COALESCE(SUM(total_amount),0) as amt FROM expenses WHERE company_id=? AND expense_date < ? AND payment_mode=?`).get(company_id, fd, mode);
  const openingIncome = db.prepare(`SELECT COALESCE(SUM(total_amount),0) as amt FROM income WHERE company_id=? AND income_date < ? AND payment_mode=?`).get(company_id, fd, mode);

  const openingBalance = (openingBankTxns.amt || 0) + (openingIncome.amt || 0) - (openingExpenses.amt || 0);

  // Transactions in period — bank transactions for paid receipts/payments, expenses/income filtered by mode
  const bankReceipts = db.prepare(`SELECT bt.transaction_date as date, COALESCE(bt.reference,'BNK') as ref, bt.description as party, 'Bank Receipt' as type, bt.credit as receipts, 0 as payments, 'Bank' as category FROM bank_transactions bt JOIN bank_accounts ba ON bt.bank_account_id=ba.id WHERE ba.company_id=? AND bt.transaction_date BETWEEN ? AND ? AND bt.credit > 0 ORDER BY bt.transaction_date`).all(company_id, fd, td);
  const bankPayments = db.prepare(`SELECT bt.transaction_date as date, COALESCE(bt.reference,'BNK') as ref, bt.description as party, 'Bank Payment' as type, 0 as receipts, bt.debit as payments, 'Bank' as category FROM bank_transactions bt JOIN bank_accounts ba ON bt.bank_account_id=ba.id WHERE ba.company_id=? AND bt.transaction_date BETWEEN ? AND ? AND bt.debit > 0 ORDER BY bt.transaction_date`).all(company_id, fd, td);
  const expensesList = db.prepare(`SELECT expense_date as date, COALESCE(reference,'EXP') as ref, COALESCE(party_name,description) as party, description as type, 0 as receipts, total_amount as payments, expense_type as category FROM expenses WHERE company_id=? AND expense_date BETWEEN ? AND ? AND payment_mode=? ORDER BY expense_date`).all(company_id, fd, td, mode);
  const incomeList = db.prepare(`SELECT income_date as date, COALESCE(reference,'INC') as ref, COALESCE(party_name,description) as party, description as type, total_amount as receipts, 0 as payments, income_type as category FROM income WHERE company_id=? AND income_date BETWEEN ? AND ? AND payment_mode=? ORDER BY income_date`).all(company_id, fd, td, mode);
  // For cash mode, show paid invoices as supplementary
  const salesReceipts = mode === 'cash' ? db.prepare(`SELECT invoice_date as date, invoice_number as ref, customer_name as party, 'Sales Receipt' as type, paid_amount as receipts, 0 as payments, 'Sales' as category FROM sales_invoices WHERE company_id=? AND status='paid' AND invoice_date BETWEEN ? AND ? ORDER BY invoice_date`).all(company_id, fd, td) : [];
  const purchasePayments = mode === 'cash' ? db.prepare(`SELECT bill_date as date, bill_number as ref, vendor_name as party, 'Purchase Payment' as type, 0 as receipts, paid_amount as payments, 'Purchase' as category FROM purchase_bills WHERE company_id=? AND status='paid' AND bill_date BETWEEN ? AND ? ORDER BY bill_date`).all(company_id, fd, td) : [];

  // Combine and sort by date
  const transactions = [...bankReceipts, ...bankPayments, ...salesReceipts, ...purchasePayments, ...expensesList, ...incomeList].sort((a, b) => a.date.localeCompare(b.date) || 0);

  // Calculate running balance
  let balance = openingBalance;
  const ledger = transactions.map(txn => {
    balance += (txn.receipts || 0) - (txn.payments || 0);
    return { ...txn, balance };
  });

  const totalReceipts = transactions.reduce((s, t) => s + (t.receipts || 0), 0);
  const totalPayments = transactions.reduce((s, t) => s + (t.payments || 0), 0);
  const closingBalance = openingBalance + totalReceipts - totalPayments;

  res.json({ opening_balance: openingBalance, transactions: ledger, total_receipts: totalReceipts, total_payments: totalPayments, closing_balance: closingBalance, period: { from: fd, to: td } });
});

// ─── DAY BOOK ────────────────────────────────────────────────────────────────
router.get('/day-book', authenticateToken, (req, res) => {
  const { company_id, from_date, to_date } = req.query;
  const db = getDb();
  const fd = from_date || new Date().toISOString().split('T')[0];
  const td = to_date || new Date().toISOString().split('T')[0];

  const sales = db.prepare(`SELECT invoice_date as date, invoice_number as voucher_no, 'Sales Invoice' as voucher_type, customer_name as party, total_amount as amount, status FROM sales_invoices WHERE company_id=? AND invoice_date BETWEEN ? AND ? AND status!='cancelled' ORDER BY invoice_date`).all(company_id, fd, td);
  const purchases = db.prepare(`SELECT bill_date as date, bill_number as voucher_no, 'Purchase Bill' as voucher_type, vendor_name as party, total_amount as amount, status FROM purchase_bills WHERE company_id=? AND bill_date BETWEEN ? AND ? AND status!='cancelled' ORDER BY bill_date`).all(company_id, fd, td);
  const creditNotes = db.prepare(`SELECT note_date as date, note_number as voucher_no, 'Credit Note' as voucher_type, customer_name as party, total_amount as amount, status FROM credit_notes WHERE company_id=? AND note_date BETWEEN ? AND ? ORDER BY note_date`).all(company_id, fd, td);
  const expenses = db.prepare(`SELECT expense_date as date, COALESCE(reference,'EXP-'||id) as voucher_no, 'Expense' as voucher_type, COALESCE(party_name,description) as party, total_amount as amount, status FROM expenses WHERE company_id=? AND expense_date BETWEEN ? AND ? ORDER BY expense_date`).all(company_id, fd, td);
  const incomes = db.prepare(`SELECT income_date as date, COALESCE(reference,'INC-'||id) as voucher_no, 'Other Income' as voucher_type, COALESCE(party_name,description) as party, total_amount as amount, status FROM income WHERE company_id=? AND income_date BETWEEN ? AND ? ORDER BY income_date`).all(company_id, fd, td);
  const journals = db.prepare(`SELECT entry_date as date, entry_number as voucher_no, 'Journal Entry' as voucher_type, COALESCE(narration,'JV') as party, total_debit as amount, status FROM journal_entries WHERE company_id=? AND entry_date BETWEEN ? AND ? ORDER BY entry_date`).all(company_id, fd, td);
  const bankTxns = db.prepare(`SELECT bt.transaction_date as date, bt.reference as voucher_no, COALESCE(bt.transaction_type,'Bank') as voucher_type, bt.description as party, (CASE WHEN bt.credit > 0 THEN bt.credit ELSE bt.debit END) as amount, 'posted' as status FROM bank_transactions bt JOIN bank_accounts ba ON bt.bank_account_id=ba.id WHERE ba.company_id=? AND bt.transaction_date BETWEEN ? AND ? ORDER BY bt.transaction_date`).all(company_id, fd, td);

  const all = [...sales, ...purchases, ...creditNotes, ...expenses, ...incomes, ...journals, ...bankTxns].sort((a, b) => a.date.localeCompare(b.date));

  res.json({ transactions: all, total: all.length, period: { from: fd, to: td } });
});

// ─── LEDGER (Account-wise) ────────────────────────────────────────────────────
router.get('/ledger', authenticateToken, (req, res) => {
  const { company_id, account_id, from_date, to_date } = req.query;
  const db = getDb();
  const fd = from_date || new Date(new Date().getFullYear(), 3, 1).toISOString().split('T')[0]; // April 1
  const td = to_date || new Date().toISOString().split('T')[0];

  if (!account_id) return res.status(400).json({ error: 'account_id is required' });
  const account = db.prepare('SELECT * FROM accounts WHERE id = ?').get(account_id);
  if (!account) return res.status(404).json({ error: 'Account not found' });

  // Opening balance from journal entries before period
  const openingDebit = db.prepare(`SELECT COALESCE(SUM(jel.debit),0) as amt FROM journal_entry_lines jel JOIN journal_entries je ON jel.entry_id=je.id WHERE jel.account_id=? AND je.company_id=? AND je.entry_date < ?`).get(account_id, company_id, fd);
  const openingCredit = db.prepare(`SELECT COALESCE(SUM(jel.credit),0) as amt FROM journal_entry_lines jel JOIN journal_entries je ON jel.entry_id=je.id WHERE jel.account_id=? AND je.company_id=? AND je.entry_date < ?`).get(account_id, company_id, fd);
  const openingBalance = (account.opening_balance || 0) + openingDebit.amt - openingCredit.amt;

  // Transactions in period
  const lines = db.prepare(`
    SELECT je.entry_date as date, je.entry_number as voucher_no, je.entry_type as voucher_type, je.narration, jel.debit as debit_amount, jel.credit as credit_amount, jel.narration as line_narration
    FROM journal_entry_lines jel
    JOIN journal_entries je ON jel.entry_id = je.id
    WHERE jel.account_id = ? AND je.company_id = ? AND je.entry_date BETWEEN ? AND ?
    ORDER BY je.entry_date, je.id
  `).all(account_id, company_id, fd, td);

  let balance = openingBalance;
  const ledger = lines.map(line => {
    balance += (line.debit_amount || 0) - (line.credit_amount || 0);
    return { ...line, balance };
  });

  res.json({ account, opening_balance: openingBalance, transactions: ledger, closing_balance: balance, period: { from: fd, to: td } });
});

// ─── TRIAL BALANCE (Proper) ───────────────────────────────────────────────────
router.get('/trial-balance', authenticateToken, (req, res) => {
  const { company_id, as_of_date } = req.query;
  const db = getDb();
  const date = as_of_date || new Date().toISOString().split('T')[0];

  const accounts = db.prepare('SELECT * FROM accounts WHERE company_id = ? ORDER BY type, code').all(company_id);

  const result = accounts.map(acc => {
    const debits = db.prepare(`SELECT COALESCE(SUM(jel.debit),0) as amt FROM journal_entry_lines jel JOIN journal_entries je ON jel.entry_id=je.id WHERE jel.account_id=? AND je.company_id=? AND je.entry_date<=?`).get(acc.id, company_id, date);
    const credits = db.prepare(`SELECT COALESCE(SUM(jel.credit),0) as amt FROM journal_entry_lines jel JOIN journal_entries je ON jel.entry_id=je.id WHERE jel.account_id=? AND je.company_id=? AND je.entry_date<=?`).get(acc.id, company_id, date);
    const netDebit = (acc.opening_balance || 0) + debits.amt - credits.amt;
    return {
      id: acc.id, code: acc.code, name: acc.name, type: acc.type,
      debit: netDebit > 0 ? netDebit : 0,
      credit: netDebit < 0 ? Math.abs(netDebit) : 0,
      net: netDebit
    };
  }).filter(a => a.debit > 0 || a.credit > 0);

  // Supplement with sales/purchases totals for accounts not in journal
  const salesAmt = db.prepare(`SELECT COALESCE(SUM(taxable_amount),0) as amt FROM sales_invoices WHERE company_id=? AND invoice_date<=? AND status IN ('posted','paid')`).get(company_id, date);
  const purchaseAmt = db.prepare(`SELECT COALESCE(SUM(taxable_amount),0) as amt FROM purchase_bills WHERE company_id=? AND bill_date<=? AND status IN ('posted','paid')`).get(company_id, date);
  const receivables = db.prepare(`SELECT COALESCE(SUM(balance_due),0) as amt FROM sales_invoices WHERE company_id=? AND status IN ('posted','overdue') AND invoice_date<=?`).get(company_id, date);
  const payables = db.prepare(`SELECT COALESCE(SUM(balance_due),0) as amt FROM purchase_bills WHERE company_id=? AND status IN ('posted','overdue') AND bill_date<=?`).get(company_id, date);
  const expenseAmt = db.prepare(`SELECT COALESCE(SUM(total_amount),0) as amt FROM expenses WHERE company_id=? AND expense_date<=?`).get(company_id, date);
  const incomeAmt = db.prepare(`SELECT COALESCE(SUM(total_amount),0) as amt FROM income WHERE company_id=? AND income_date<=?`).get(company_id, date);
  const bankBal = db.prepare(`SELECT COALESCE(SUM(ba.opening_balance),0) + COALESCE((SELECT SUM(credit)-SUM(debit) FROM bank_transactions bt WHERE bt.bank_account_id=ba.id AND bt.transaction_date<=?),0) as bal FROM bank_accounts ba WHERE ba.company_id=? AND ba.is_active=1`).get(date, company_id);

  // Build supplementary rows if journal entries don't cover them
  const supplementary = [
    { code: 'TR-REC', name: 'Accounts Receivable (Trade)', type: 'asset', debit: receivables.amt, credit: 0, net: receivables.amt },
    { code: 'SALES', name: 'Sales Revenue', type: 'income', debit: 0, credit: salesAmt.amt, net: -salesAmt.amt },
    { code: 'PURCH', name: 'Purchases / COGS', type: 'expense', debit: purchaseAmt.amt, credit: 0, net: purchaseAmt.amt },
    { code: 'TR-PAY', name: 'Accounts Payable (Trade)', type: 'liability', debit: 0, credit: payables.amt, net: -payables.amt },
    { code: 'INDIR-EXP', name: 'Indirect Expenses', type: 'expense', debit: expenseAmt.amt, credit: 0, net: expenseAmt.amt },
    { code: 'OTH-INC', name: 'Other Income', type: 'income', debit: 0, credit: incomeAmt.amt, net: -incomeAmt.amt },
    { code: 'BANK', name: 'Cash & Bank', type: 'asset', debit: bankBal.bal > 0 ? bankBal.bal : 0, credit: bankBal.bal < 0 ? Math.abs(bankBal.bal) : 0, net: bankBal.bal },
  ].filter(r => r.debit > 0 || r.credit > 0);

  const allRows = result.length > 0 ? result : supplementary;
  const totalDebit = allRows.reduce((s, r) => s + r.debit, 0);
  const totalCredit = allRows.reduce((s, r) => s + r.credit, 0);

  res.json({ accounts: allRows, total_debit: totalDebit, total_credit: totalCredit, as_of: date, balanced: Math.abs(totalDebit - totalCredit) < 1 });
});

// ─── CASH FLOW STATEMENT ─────────────────────────────────────────────────────
router.get('/cash-flow', authenticateToken, (req, res) => {
  const { company_id, from_date, to_date } = req.query;
  const db = getDb();
  const fd = from_date || `${new Date().getFullYear()}-04-01`;
  const td = to_date || new Date().toISOString().split('T')[0];

  // Operating Activities
  const salesCollected = db.prepare(`SELECT COALESCE(SUM(paid_amount),0) as amt FROM sales_invoices WHERE company_id=? AND status='paid' AND invoice_date BETWEEN ? AND ?`).get(company_id, fd, td);
  const purchasesPaid = db.prepare(`SELECT COALESCE(SUM(paid_amount),0) as amt FROM purchase_bills WHERE company_id=? AND status='paid' AND bill_date BETWEEN ? AND ?`).get(company_id, fd, td);
  const expensesPaid = db.prepare(`SELECT COALESCE(SUM(total_amount),0) as amt FROM expenses WHERE company_id=? AND expense_date BETWEEN ? AND ?`).get(company_id, fd, td);
  const otherIncomeRec = db.prepare(`SELECT COALESCE(SUM(total_amount),0) as amt FROM income WHERE company_id=? AND income_date BETWEEN ? AND ?`).get(company_id, fd, td);
  const netOperating = salesCollected.amt + otherIncomeRec.amt - purchasesPaid.amt - expensesPaid.amt;

  // Financing Activities (bank transactions)
  const bankIn = db.prepare(`SELECT COALESCE(SUM(bt.credit),0) as amt FROM bank_transactions bt JOIN bank_accounts ba ON bt.bank_account_id=ba.id WHERE ba.company_id=? AND bt.transaction_date BETWEEN ? AND ? AND bt.transaction_type IN ('receipt','transfer_in')`).get(company_id, fd, td);
  const bankOut = db.prepare(`SELECT COALESCE(SUM(bt.debit),0) as amt FROM bank_transactions bt JOIN bank_accounts ba ON bt.bank_account_id=ba.id WHERE ba.company_id=? AND bt.transaction_date BETWEEN ? AND ? AND bt.transaction_type IN ('payment','transfer_out')`).get(company_id, fd, td);
  const netFinancing = bankIn.amt - bankOut.amt;

  // Opening/Closing cash
  const openingCash = db.prepare(`SELECT COALESCE(SUM(ba.opening_balance),0) as bal FROM bank_accounts ba WHERE ba.company_id=? AND ba.is_active=1`).get(company_id);

  res.json({
    period: { from: fd, to: td },
    operating: {
      receipts_from_customers: salesCollected.amt,
      other_income_received: otherIncomeRec.amt,
      payments_to_suppliers: -purchasesPaid.amt,
      expenses_paid: -expensesPaid.amt,
      net_operating: netOperating
    },
    financing: {
      bank_receipts: bankIn.amt,
      bank_payments: -bankOut.amt,
      net_financing: netFinancing
    },
    net_change: netOperating + netFinancing,
    opening_cash: openingCash.bal,
    closing_cash: openingCash.bal + netOperating + netFinancing
  });
});

module.exports = router;
