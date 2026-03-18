const express = require('express');
const router = express.Router();
const { getDb } = require('../db/schema');
const { authenticateToken } = require('../middleware/auth');

// ─── CUSTOMERS ───────────────────────────────────────────────────────────────
router.get('/customers', authenticateToken, (req, res) => {
  const { company_id, search } = req.query;
  const db = getDb();
  let sql = 'SELECT * FROM customers WHERE company_id = ?';
  const params = [company_id];
  if (search) { sql += ' AND (name LIKE ? OR gstin LIKE ? OR phone LIKE ?)'; params.push(`%${search}%`, `%${search}%`, `%${search}%`); }
  sql += ' ORDER BY name';
  res.json(db.prepare(sql).all(...params));
});

router.post('/customers', authenticateToken, (req, res) => {
  const db = getDb();
  const { company_id, name, gstin, pan, registration_type, address, city, state, state_code, pincode, phone, email, credit_limit, credit_days } = req.body;
  if (!company_id || !name) return res.status(400).json({ error: 'company_id and name required' });
  const result = db.prepare(`INSERT INTO customers (company_id, name, gstin, pan, registration_type, address, city, state, state_code, pincode, phone, email, credit_limit, credit_days)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(company_id, name, gstin||null, pan||null, registration_type || 'regular', address||null, city||null, state||null, state_code||null, pincode||null, phone||null, email||null, credit_limit || 0, credit_days || 30);
  res.json(db.prepare('SELECT * FROM customers WHERE id = ?').get(result.lastInsertRowid));
});

router.put('/customers/:id', authenticateToken, (req, res) => {
  const db = getDb();
  const fields = ['name', 'gstin', 'pan', 'registration_type', 'address', 'city', 'state', 'state_code', 'pincode', 'phone', 'email', 'credit_limit', 'credit_days', 'is_active'];
  const updates = fields.filter(f => req.body[f] !== undefined).map(f => `${f} = ?`).join(', ');
  const values = [...fields.filter(f => req.body[f] !== undefined).map(f => req.body[f]), req.params.id];
  db.prepare(`UPDATE customers SET ${updates} WHERE id = ?`).run(...values);
  res.json(db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id));
});

router.delete('/customers/:id', authenticateToken, (req, res) => {
  const db = getDb();
  db.prepare('UPDATE customers SET is_active = 0 WHERE id = ?').run(req.params.id);
  res.json({ message: 'Customer deactivated' });
});

// ─── VENDORS ────────────────────────────────────────────────────────────────
router.get('/vendors', authenticateToken, (req, res) => {
  const { company_id, search } = req.query;
  const db = getDb();
  let sql = 'SELECT * FROM vendors WHERE company_id = ?';
  const params = [company_id];
  if (search) { sql += ' AND (name LIKE ? OR gstin LIKE ? OR phone LIKE ?)'; params.push(`%${search}%`, `%${search}%`, `%${search}%`); }
  sql += ' ORDER BY name';
  res.json(db.prepare(sql).all(...params));
});

router.post('/vendors', authenticateToken, (req, res) => {
  const db = getDb();
  const { company_id, name, gstin, pan, registration_type, address, city, state, state_code, pincode, phone, email, credit_limit, credit_days, msme_category } = req.body;
  if (!company_id || !name) return res.status(400).json({ error: 'company_id and name required' });
  const result = db.prepare(`INSERT INTO vendors (company_id, name, gstin, pan, registration_type, address, city, state, state_code, pincode, phone, email, credit_limit, credit_days, msme_category)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(company_id, name, gstin||null, pan||null, registration_type || 'regular', address||null, city||null, state||null, state_code||null, pincode||null, phone||null, email||null, credit_limit || 0, credit_days || 30, msme_category||null);
  res.json(db.prepare('SELECT * FROM vendors WHERE id = ?').get(result.lastInsertRowid));
});

router.put('/vendors/:id', authenticateToken, (req, res) => {
  const db = getDb();
  const fields = ['name', 'gstin', 'pan', 'registration_type', 'address', 'city', 'state', 'state_code', 'pincode', 'phone', 'email', 'credit_limit', 'credit_days', 'msme_category', 'is_active'];
  const updates = fields.filter(f => req.body[f] !== undefined).map(f => `${f} = ?`).join(', ');
  const values = [...fields.filter(f => req.body[f] !== undefined).map(f => req.body[f]), req.params.id];
  db.prepare(`UPDATE vendors SET ${updates} WHERE id = ?`).run(...values);
  res.json(db.prepare('SELECT * FROM vendors WHERE id = ?').get(req.params.id));
});

// ─── ITEMS ──────────────────────────────────────────────────────────────────
router.get('/items', authenticateToken, (req, res) => {
  const { company_id, search } = req.query;
  const db = getDb();
  let sql = 'SELECT * FROM items WHERE company_id = ? AND is_active = 1';
  const params = [company_id];
  if (search) { sql += ' AND (name LIKE ? OR hsn_sac_code LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }
  sql += ' ORDER BY name';
  res.json(db.prepare(sql).all(...params));
});

router.post('/items', authenticateToken, (req, res) => {
  const db = getDb();
  const { company_id, name, description, type, hsn_sac_code, unit, purchase_price, selling_price, gst_rate, cess_rate } = req.body;
  if (!company_id || !name) return res.status(400).json({ error: 'company_id and name required' });
  const result = db.prepare(`INSERT INTO items (company_id, name, description, type, hsn_sac_code, unit, purchase_price, selling_price, gst_rate, cess_rate)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(company_id, name, description||null, type || 'goods', hsn_sac_code||null, unit || 'NOS', purchase_price || 0, selling_price || 0, gst_rate || 18, cess_rate || 0);
  res.json(db.prepare('SELECT * FROM items WHERE id = ?').get(result.lastInsertRowid));
});

router.put('/items/:id', authenticateToken, (req, res) => {
  const db = getDb();
  const fields = ['name', 'description', 'type', 'hsn_sac_code', 'unit', 'purchase_price', 'selling_price', 'gst_rate', 'cess_rate', 'is_active'];
  const updates = fields.filter(f => req.body[f] !== undefined).map(f => `${f} = ?`).join(', ');
  const values = [...fields.filter(f => req.body[f] !== undefined).map(f => req.body[f]), req.params.id];
  db.prepare(`UPDATE items SET ${updates} WHERE id = ?`).run(...values);
  res.json(db.prepare('SELECT * FROM items WHERE id = ?').get(req.params.id));
});

// ─── HSN CODES ──────────────────────────────────────────────────────────────
router.get('/hsn', authenticateToken, (req, res) => {
  const { search, type } = req.query;
  const db = getDb();
  let sql = 'SELECT * FROM hsn_codes WHERE 1=1';
  const params = [];
  if (search) { sql += ' AND (code LIKE ? OR description LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }
  if (type) { sql += ' AND type = ?'; params.push(type.toUpperCase()); }
  sql += ' ORDER BY code LIMIT 100';
  res.json(db.prepare(sql).all(...params));
});

// ─── BANK ACCOUNTS ──────────────────────────────────────────────────────────
router.get('/bank-accounts', authenticateToken, (req, res) => {
  const { company_id } = req.query;
  const db = getDb();
  res.json(db.prepare('SELECT * FROM bank_accounts WHERE company_id = ? AND is_active = 1 ORDER BY account_name').all(company_id));
});

router.post('/bank-accounts', authenticateToken, (req, res) => {
  const db = getDb();
  const { company_id, account_name, bank_name, account_number, ifsc_code, branch, account_type, opening_balance, opening_date } = req.body;
  if (!company_id || !account_name) return res.status(400).json({ error: 'company_id and account_name required' });
  const result = db.prepare(`INSERT INTO bank_accounts (company_id, account_name, bank_name, account_number, ifsc_code, branch, account_type, opening_balance, opening_date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(company_id, account_name, bank_name||null, account_number||null, ifsc_code||null, branch||null, account_type || 'current', opening_balance || 0, opening_date||null);
  res.json(db.prepare('SELECT * FROM bank_accounts WHERE id = ?').get(result.lastInsertRowid));
});

router.put('/bank-accounts/:id', authenticateToken, (req, res) => {
  const db = getDb();
  const fields = ['account_name', 'bank_name', 'account_number', 'ifsc_code', 'branch', 'account_type', 'opening_balance', 'opening_date', 'is_active'];
  const updates = fields.filter(f => req.body[f] !== undefined).map(f => `${f} = ?`).join(', ');
  const values = [...fields.filter(f => req.body[f] !== undefined).map(f => req.body[f]), req.params.id];
  db.prepare(`UPDATE bank_accounts SET ${updates} WHERE id = ?`).run(...values);
  res.json(db.prepare('SELECT * FROM bank_accounts WHERE id = ?').get(req.params.id));
});

module.exports = router;
