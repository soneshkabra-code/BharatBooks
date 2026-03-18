const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { getDb } = require('../db/schema');
const { authenticateToken } = require('../middleware/auth');
const { parseBankStatement, generateBankSummary, categorizeTransaction } = require('../utils/bankAnalysis');

// Multer setup
const uploadDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `stmt_${Date.now()}${ext}`);
  }
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 }, fileFilter: (req, file, cb) => {
  const allowed = ['.csv', '.xlsx', '.xls'];
  const ext = path.extname(file.originalname).toLowerCase();
  if (allowed.includes(ext)) cb(null, true);
  else cb(new Error('Only CSV and Excel files allowed'));
}});

// ─── BANK TRANSACTIONS ───────────────────────────────────────────────────────
router.get('/transactions', authenticateToken, (req, res) => {
  const { company_id, bank_account_id, from_date, to_date, category, is_reconciled, search } = req.query;
  const db = getDb();
  let sql = 'SELECT bt.*, ba.account_name FROM bank_transactions bt JOIN bank_accounts ba ON bt.bank_account_id = ba.id WHERE bt.company_id = ?';
  const params = [company_id];
  if (bank_account_id) { sql += ' AND bt.bank_account_id = ?'; params.push(bank_account_id); }
  if (from_date) { sql += ' AND bt.transaction_date >= ?'; params.push(from_date); }
  if (to_date) { sql += ' AND bt.transaction_date <= ?'; params.push(to_date); }
  if (category) { sql += ' AND bt.category = ?'; params.push(category); }
  if (is_reconciled !== undefined) { sql += ' AND bt.is_reconciled = ?'; params.push(is_reconciled); }
  if (search) { sql += ' AND (bt.description LIKE ? OR bt.reference LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }
  sql += ' ORDER BY bt.transaction_date DESC, bt.id DESC';
  res.json(db.prepare(sql).all(...params));
});

router.post('/transactions', authenticateToken, (req, res) => {
  const db = getDb();
  const { company_id, bank_account_id, transaction_date, value_date, description, reference, debit, credit, balance, transaction_type, category } = req.body;
  const result = db.prepare(`
    INSERT INTO bank_transactions (company_id, bank_account_id, transaction_date, value_date, description, reference, debit, credit, balance, transaction_type, category)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(company_id, bank_account_id, transaction_date, value_date||null, description||null, reference||null, debit || 0, credit || 0, balance || 0, transaction_type || (debit > 0 ? 'debit' : 'credit'), category || categorizeTransaction(description));
  res.json(db.prepare('SELECT * FROM bank_transactions WHERE id = ?').get(result.lastInsertRowid));
});

router.put('/transactions/:id', authenticateToken, (req, res) => {
  const db = getDb();
  const { category, is_reconciled, reconciled_with_type, reconciled_with_id } = req.body;
  db.prepare('UPDATE bank_transactions SET category = ?, is_reconciled = ?, reconciled_with_type = ?, reconciled_with_id = ? WHERE id = ?')
    .run(category||null, is_reconciled ? 1 : 0, reconciled_with_type||null, reconciled_with_id||null, req.params.id);
  res.json(db.prepare('SELECT * FROM bank_transactions WHERE id = ?').get(req.params.id));
});

// Bulk update categories
router.patch('/transactions/categorize', authenticateToken, (req, res) => {
  const { ids, category } = req.body;
  const db = getDb();
  const placeholders = ids.map(() => '?').join(',');
  db.prepare(`UPDATE bank_transactions SET category = ? WHERE id IN (${placeholders})`).run(category, ...ids);
  res.json({ message: `Updated ${ids.length} transactions` });
});

// ─── UPLOAD BANK STATEMENT ───────────────────────────────────────────────────
router.post('/upload-statement', authenticateToken, upload.single('statement'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

  const { company_id, bank_account_id } = req.body;
  if (!company_id || !bank_account_id) {
    fs.unlinkSync(req.file.path);
    return res.status(400).json({ error: 'company_id and bank_account_id required' });
  }

  try {
    const transactions = await parseBankStatement(req.file.path);
    fs.unlinkSync(req.file.path);

    if (!transactions.length) return res.status(400).json({ error: 'No valid transactions found in file' });

    const db = getDb();
    const inserted = [];
    const duplicates = [];

    const insertTxn = db.prepare(`
      INSERT INTO bank_transactions (company_id, bank_account_id, transaction_date, value_date, description, reference, debit, credit, balance, transaction_type, category, imported_from)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    db.exec('BEGIN');
    try {
      for (const txn of transactions) {
        // Check for duplicate
        const dup = db.prepare(`SELECT id FROM bank_transactions WHERE bank_account_id = ? AND transaction_date = ? AND ABS(debit - ?) < 0.01 AND ABS(credit - ?) < 0.01 AND description = ? LIMIT 1`).get(bank_account_id, txn.transaction_date, txn.debit, txn.credit, txn.description);
        if (dup) { duplicates.push(txn); continue; }
        const r = insertTxn.run(company_id, bank_account_id, txn.transaction_date, txn.value_date||null, txn.description||null, txn.reference||null, txn.debit, txn.credit, txn.balance, txn.transaction_type, txn.category, 'upload');
        inserted.push({ id: r.lastInsertRowid, ...txn });
      }
      db.exec('COMMIT');
    } catch(e) { db.exec('ROLLBACK'); throw e; }

    // Save upload record
    const dates = transactions.map(t => t.transaction_date).sort();
    db.prepare(`INSERT INTO bank_statement_uploads (company_id, bank_account_id, filename, period_from, period_to, total_transactions, imported_transactions) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(company_id, bank_account_id, req.file.originalname, dates[0], dates[dates.length - 1], transactions.length, inserted.length);

    const summary = generateBankSummary(inserted);
    res.json({
      message: `Imported ${inserted.length} transactions (${duplicates.length} duplicates skipped)`,
      imported: inserted.length,
      duplicates: duplicates.length,
      total: transactions.length,
      summary,
      transactions: inserted
    });
  } catch (err) {
    if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    res.status(500).json({ error: err.message });
  }
});

// ─── BANK SUMMARY ────────────────────────────────────────────────────────────
router.get('/summary', authenticateToken, (req, res) => {
  const { company_id, bank_account_id, from_date, to_date } = req.query;
  const db = getDb();
  let sql = 'SELECT * FROM bank_transactions WHERE company_id = ?';
  const params = [company_id];
  if (bank_account_id) { sql += ' AND bank_account_id = ?'; params.push(bank_account_id); }
  if (from_date) { sql += ' AND transaction_date >= ?'; params.push(from_date); }
  if (to_date) { sql += ' AND transaction_date <= ?'; params.push(to_date); }
  const transactions = db.prepare(sql).all(...params);
  res.json(generateBankSummary(transactions));
});

// ─── BANK BALANCE ────────────────────────────────────────────────────────────
router.get('/balance', authenticateToken, (req, res) => {
  const { company_id } = req.query;
  const db = getDb();
  const accounts = db.prepare(`
    SELECT ba.*,
      COALESCE((SELECT SUM(credit) - SUM(debit) FROM bank_transactions WHERE bank_account_id = ba.id), 0) + ba.opening_balance as current_balance
    FROM bank_accounts ba WHERE ba.company_id = ? AND ba.is_active = 1
  `).all(company_id);
  const total = accounts.reduce((s, a) => s + a.current_balance, 0);
  res.json({ accounts, total_balance: total });
});

// ─── RECONCILIATION ──────────────────────────────────────────────────────────
router.get('/unreconciled', authenticateToken, (req, res) => {
  const { company_id, bank_account_id } = req.query;
  const db = getDb();
  const transactions = db.prepare('SELECT * FROM bank_transactions WHERE company_id = ? AND bank_account_id = ? AND is_reconciled = 0 ORDER BY transaction_date DESC').all(company_id, bank_account_id);
  res.json(transactions);
});

router.post('/reconcile', authenticateToken, (req, res) => {
  const { transaction_ids, reconciled_with_type, reconciled_with_id } = req.body;
  const db = getDb();
  const placeholders = transaction_ids.map(() => '?').join(',');
  db.prepare(`UPDATE bank_transactions SET is_reconciled = 1, reconciled_with_type = ?, reconciled_with_id = ? WHERE id IN (${placeholders})`).run(reconciled_with_type, reconciled_with_id, ...transaction_ids);
  res.json({ message: 'Reconciled successfully' });
});

// Category analysis for AI-style suggestions
router.get('/category-suggestions', authenticateToken, (req, res) => {
  const { company_id, description } = req.query;
  const category = categorizeTransaction(description);
  res.json({ description, suggested_category: category });
});

module.exports = router;
