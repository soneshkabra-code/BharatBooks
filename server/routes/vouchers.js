const express = require('express');
const router = express.Router();
const { getDb } = require('../db/schema');
const { authenticateToken } = require('../middleware/auth');
const { autoPostReceipt, autoPostPayment } = require('../utils/autoJournal');

function nextNum(db, company_id, type) {
  const prefix = { receipt: 'RC', payment: 'PV', contra: 'CE' }[type] || 'VR';
  const last = db.prepare(
    `SELECT payment_number FROM payments WHERE company_id=? AND payment_type=? AND payment_number IS NOT NULL ORDER BY id DESC LIMIT 1`
  ).get(company_id, type);
  if (!last?.payment_number) return `${prefix}-001`;
  const n = parseInt(last.payment_number.split('-').pop(), 10) || 0;
  return `${prefix}-${String(n + 1).padStart(3, '0')}`;
}

// ── LIST ──────────────────────────────────────────────────────────────────────
router.get('/', authenticateToken, (req, res) => {
  const { company_id, type, from_date, to_date, search } = req.query;
  const db = getDb();
  let sql = `
    SELECT p.*,
      ba.account_name, ba.bank_name, ba.account_number,
      ba2.account_name as to_account_name, ba2.bank_name as to_bank_name
    FROM payments p
    LEFT JOIN bank_accounts ba  ON p.bank_account_id    = ba.id
    LEFT JOIN bank_accounts ba2 ON p.to_bank_account_id = ba2.id
    WHERE p.company_id = ?`;
  const params = [company_id];
  if (type && type !== 'all') { sql += ' AND p.payment_type=?'; params.push(type); }
  if (from_date) { sql += ' AND p.payment_date>=?'; params.push(from_date); }
  if (to_date)   { sql += ' AND p.payment_date<=?'; params.push(to_date); }
  if (search)    {
    sql += ' AND (p.party_name LIKE ? OR p.payment_number LIKE ? OR p.notes LIKE ?)';
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  sql += ' ORDER BY p.payment_date DESC, p.id DESC';
  res.json(db.prepare(sql).all(...params));
});

// ── SINGLE ────────────────────────────────────────────────────────────────────
router.get('/:id', authenticateToken, (req, res) => {
  const db = getDb();
  const v = db.prepare(`
    SELECT p.*, ba.account_name, ba.bank_name,
      ba2.account_name as to_account_name
    FROM payments p
    LEFT JOIN bank_accounts ba  ON p.bank_account_id    = ba.id
    LEFT JOIN bank_accounts ba2 ON p.to_bank_account_id = ba2.id
    WHERE p.id=?`).get(req.params.id);
  if (!v) return res.status(404).json({ error: 'Not found' });
  res.json(v);
});

// ── CREATE ────────────────────────────────────────────────────────────────────
router.post('/', authenticateToken, (req, res) => {
  const {
    company_id, payment_type, payment_date,
    party_type, party_id, party_name,
    bank_account_id, to_bank_account_id,
    amount, payment_mode, reference_number, notes
  } = req.body;
  const db = getDb();
  if (!company_id || !payment_type || !payment_date || !amount)
    return res.status(400).json({ error: 'Required: payment_type, payment_date, amount' });

  const pNum = nextNum(db, company_id, payment_type);
  const amt = parseFloat(amount) || 0;
  const desc = notes || party_name || pNum;

  const result = db.prepare(`
    INSERT INTO payments (company_id, payment_number, payment_date, payment_type,
      party_type, party_id, party_name, bank_account_id, to_bank_account_id,
      amount, payment_mode, reference_number, notes, status)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,'posted')
  `).run(
    company_id, pNum, payment_date, payment_type,
    party_type || null, party_id || null, party_name || null,
    bank_account_id || null, to_bank_account_id || null,
    amt, payment_mode || 'cash', reference_number || null, notes || null
  );

  // Auto-create bank transaction entries
  if (payment_type === 'receipt' && bank_account_id && payment_mode !== 'cash') {
    db.prepare(`INSERT INTO bank_transactions (company_id, bank_account_id, transaction_date, description, reference, debit, credit, balance, transaction_type) VALUES (?,?,?,?,?,0,?,0,'receipt')`)
      .run(company_id, bank_account_id, payment_date, `Receipt: ${desc}`, pNum, amt);
  }
  if (payment_type === 'payment' && bank_account_id && payment_mode !== 'cash') {
    db.prepare(`INSERT INTO bank_transactions (company_id, bank_account_id, transaction_date, description, reference, debit, credit, balance, transaction_type) VALUES (?,?,?,?,?,?,0,0,'payment')`)
      .run(company_id, bank_account_id, payment_date, `Payment: ${desc}`, pNum, amt);
  }
  if (payment_type === 'contra') {
    if (bank_account_id) {
      // Debit from source account (cash withdrawn or bank outflow)
      db.prepare(`INSERT INTO bank_transactions (company_id, bank_account_id, transaction_date, description, reference, debit, credit, balance, transaction_type) VALUES (?,?,?,?,?,?,0,0,'contra')`)
        .run(company_id, bank_account_id, payment_date, `Contra: ${desc}`, pNum, amt);
    }
    if (to_bank_account_id) {
      // Credit to destination account
      db.prepare(`INSERT INTO bank_transactions (company_id, bank_account_id, transaction_date, description, reference, debit, credit, balance, transaction_type) VALUES (?,?,?,?,?,0,?,0,'contra')`)
        .run(company_id, to_bank_account_id, payment_date, `Contra: ${desc}`, pNum, amt);
    }
  }

  const savedPayment = db.prepare('SELECT * FROM payments WHERE id=?').get(result.lastInsertRowid);

  // Auto-post journal entry for double-entry bookkeeping
  if (payment_type === 'receipt') autoPostReceipt(company_id, savedPayment);
  else if (payment_type === 'payment') autoPostPayment(company_id, savedPayment);
  // Contra entries are tracked in bank_transactions; no GL journal entry needed

  res.status(201).json(savedPayment);
});

// ── UPDATE ────────────────────────────────────────────────────────────────────
router.put('/:id', authenticateToken, (req, res) => {
  const { payment_date, party_type, party_id, party_name, bank_account_id,
    to_bank_account_id, amount, payment_mode, reference_number, notes } = req.body;
  const db = getDb();
  db.prepare(`UPDATE payments SET payment_date=?, party_type=?, party_id=?, party_name=?,
    bank_account_id=?, to_bank_account_id=?, amount=?, payment_mode=?, reference_number=?, notes=?
    WHERE id=?`)
    .run(payment_date, party_type || null, party_id || null, party_name || null,
      bank_account_id || null, to_bank_account_id || null,
      parseFloat(amount) || 0, payment_mode || 'cash',
      reference_number || null, notes || null, req.params.id);
  res.json(db.prepare('SELECT * FROM payments WHERE id=?').get(req.params.id));
});

// ── DELETE ────────────────────────────────────────────────────────────────────
router.delete('/:id', authenticateToken, (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM payments WHERE id=?').run(req.params.id);
  res.json({ message: 'Deleted' });
});

module.exports = router;
