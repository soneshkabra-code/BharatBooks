const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { getDb } = require('../db/schema');
const { authenticateToken } = require('../middleware/auth');

// Logo upload config
const logoStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, '../uploads/logos');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `company-${req.params.id}-${Date.now()}${ext}`);
  }
});
const uploadLogo = multer({
  storage: logoStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (/image\/(jpeg|png|gif|webp|svg\+xml)/.test(file.mimetype)) cb(null, true);
    else cb(new Error('Only image files allowed'));
  }
});

// Create company
router.post('/', authenticateToken, (req, res) => {
  const db = getDb();
  const { name, legal_name, gstin, pan, tan, cin, address, city, state, state_code, pincode, phone, email, website, financial_year_start, gst_registration_type } = req.body;
  if (!name) return res.status(400).json({ error: 'Company name required' });
  const result = db.prepare(`
    INSERT INTO companies (name, legal_name, gstin, pan, tan, cin, address, city, state, state_code, pincode, phone, email, website, financial_year_start, gst_registration_type)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(name, legal_name||null, gstin||null, pan||null, tan||null, cin||null, address||null, city||null, state||null, state_code||null, pincode||null, phone||null, email||null, website||null, financial_year_start || '04', gst_registration_type || 'regular');
  // Link user to company
  db.prepare('INSERT INTO user_companies (user_id, company_id, role) VALUES (?, ?, ?)').run(req.user.id, result.lastInsertRowid, 'admin');
  // Create default chart of accounts
  createDefaultAccounts(db, result.lastInsertRowid);
  const company = db.prepare('SELECT * FROM companies WHERE id = ?').get(result.lastInsertRowid);
  res.json(company);
});

// Get company
router.get('/:id', authenticateToken, (req, res) => {
  const db = getDb();
  const company = db.prepare('SELECT * FROM companies WHERE id = ?').get(req.params.id);
  if (!company) return res.status(404).json({ error: 'Company not found' });
  res.json(company);
});

// Update company
router.put('/:id', authenticateToken, (req, res) => {
  const db = getDb();
  const fields = ['name', 'legal_name', 'gstin', 'pan', 'tan', 'cin', 'address', 'city', 'state', 'state_code', 'pincode', 'phone', 'email', 'website', 'financial_year_start', 'gst_registration_type', 'bank_details'];
  const updates = fields.filter(f => req.body[f] !== undefined).map(f => `${f} = ?`).join(', ');
  const values = fields.filter(f => req.body[f] !== undefined).map(f => req.body[f]);
  if (!updates) return res.status(400).json({ error: 'No fields to update' });
  values.push(req.params.id);
  db.prepare(`UPDATE companies SET ${updates} WHERE id = ?`).run(...values);
  const company = db.prepare('SELECT * FROM companies WHERE id = ?').get(req.params.id);
  res.json(company);
});

// Upload company logo
router.post('/:id/logo', authenticateToken, uploadLogo.single('logo'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });
  const db = getDb();
  const logoUrl = `/uploads/logos/${req.file.filename}`;
  db.prepare('UPDATE companies SET logo = ? WHERE id = ?').run(logoUrl, req.params.id);
  res.json({ logo: logoUrl });
});

// Delete company logo
router.delete('/:id/logo', authenticateToken, (req, res) => {
  const db = getDb();
  const company = db.prepare('SELECT logo FROM companies WHERE id = ?').get(req.params.id);
  if (company?.logo) {
    const filePath = path.join(__dirname, '..', company.logo);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    db.prepare('UPDATE companies SET logo = NULL WHERE id = ?').run(req.params.id);
  }
  res.json({ message: 'Logo removed' });
});

// Get chart of accounts
router.get('/:id/accounts', authenticateToken, (req, res) => {
  const db = getDb();
  const accounts = db.prepare('SELECT * FROM accounts WHERE company_id = ? ORDER BY code, name').all(req.params.id);
  res.json(accounts);
});

function createDefaultAccounts(db, companyId) {
  const accounts = [
    // Assets
    { code: '1000', name: 'Current Assets', type: 'Asset', sub_type: 'Current Asset', parent_id: null, is_system: 1 },
    { code: '1100', name: 'Cash & Bank', type: 'Asset', sub_type: 'Cash', parent_id: null, is_system: 1 },
    { code: '1200', name: 'Accounts Receivable', type: 'Asset', sub_type: 'Receivable', parent_id: null, is_system: 1 },
    { code: '1300', name: 'Stock / Inventory', type: 'Asset', sub_type: 'Stock', parent_id: null, is_system: 1 },
    { code: '1400', name: 'Input Tax Credit (CGST)', type: 'Asset', sub_type: 'Tax', parent_id: null, is_system: 1 },
    { code: '1401', name: 'Input Tax Credit (SGST)', type: 'Asset', sub_type: 'Tax', parent_id: null, is_system: 1 },
    { code: '1402', name: 'Input Tax Credit (IGST)', type: 'Asset', sub_type: 'Tax', parent_id: null, is_system: 1 },
    { code: '1500', name: 'TDS Receivable', type: 'Asset', sub_type: 'Tax', parent_id: null, is_system: 1 },
    { code: '1600', name: 'Advance to Suppliers', type: 'Asset', sub_type: 'Current Asset', parent_id: null, is_system: 1 },
    { code: '1700', name: 'Prepaid Expenses', type: 'Asset', sub_type: 'Current Asset', parent_id: null, is_system: 1 },
    { code: '2000', name: 'Fixed Assets', type: 'Asset', sub_type: 'Fixed Asset', parent_id: null, is_system: 1 },
    { code: '2100', name: 'Plant & Machinery', type: 'Asset', sub_type: 'Fixed Asset', parent_id: null, is_system: 1 },
    { code: '2200', name: 'Furniture & Fixtures', type: 'Asset', sub_type: 'Fixed Asset', parent_id: null, is_system: 1 },
    { code: '2300', name: 'Office Equipment', type: 'Asset', sub_type: 'Fixed Asset', parent_id: null, is_system: 1 },
    { code: '2400', name: 'Computer & Software', type: 'Asset', sub_type: 'Fixed Asset', parent_id: null, is_system: 1 },
    { code: '2500', name: 'Vehicles', type: 'Asset', sub_type: 'Fixed Asset', parent_id: null, is_system: 1 },
    // Liabilities
    { code: '3000', name: 'Current Liabilities', type: 'Liability', sub_type: 'Current Liability', parent_id: null, is_system: 1 },
    { code: '3100', name: 'Accounts Payable', type: 'Liability', sub_type: 'Payable', parent_id: null, is_system: 1 },
    { code: '3200', name: 'GST Payable (CGST)', type: 'Liability', sub_type: 'Tax', parent_id: null, is_system: 1 },
    { code: '3201', name: 'GST Payable (SGST)', type: 'Liability', sub_type: 'Tax', parent_id: null, is_system: 1 },
    { code: '3202', name: 'GST Payable (IGST)', type: 'Liability', sub_type: 'Tax', parent_id: null, is_system: 1 },
    { code: '3300', name: 'TDS Payable', type: 'Liability', sub_type: 'Tax', parent_id: null, is_system: 1 },
    { code: '3400', name: 'Salary Payable', type: 'Liability', sub_type: 'Current Liability', parent_id: null, is_system: 1 },
    { code: '3500', name: 'Advance from Customers', type: 'Liability', sub_type: 'Current Liability', parent_id: null, is_system: 1 },
    { code: '4000', name: 'Long-term Liabilities', type: 'Liability', sub_type: 'Long-term Liability', parent_id: null, is_system: 1 },
    { code: '4100', name: 'Bank Loans', type: 'Liability', sub_type: 'Loan', parent_id: null, is_system: 1 },
    // Equity
    { code: '5000', name: 'Owner\'s Equity', type: 'Equity', sub_type: 'Capital', parent_id: null, is_system: 1 },
    { code: '5100', name: 'Share Capital', type: 'Equity', sub_type: 'Capital', parent_id: null, is_system: 1 },
    { code: '5200', name: 'Retained Earnings', type: 'Equity', sub_type: 'Retained Earnings', parent_id: null, is_system: 1 },
    { code: '5300', name: 'Current Year Profit/Loss', type: 'Equity', sub_type: 'P&L', parent_id: null, is_system: 1 },
    // Revenue
    { code: '6000', name: 'Sales Revenue', type: 'Income', sub_type: 'Direct Income', parent_id: null, is_system: 1 },
    { code: '6100', name: 'Service Revenue', type: 'Income', sub_type: 'Direct Income', parent_id: null, is_system: 1 },
    { code: '6200', name: 'Other Income', type: 'Income', sub_type: 'Indirect Income', parent_id: null, is_system: 1 },
    { code: '6300', name: 'Interest Income', type: 'Income', sub_type: 'Indirect Income', parent_id: null, is_system: 1 },
    // Expenses
    { code: '7000', name: 'Cost of Goods Sold', type: 'Expense', sub_type: 'Direct Expense', parent_id: null, is_system: 1 },
    { code: '7100', name: 'Purchase of Materials', type: 'Expense', sub_type: 'Direct Expense', parent_id: null, is_system: 1 },
    { code: '8000', name: 'Operating Expenses', type: 'Expense', sub_type: 'Indirect Expense', parent_id: null, is_system: 1 },
    { code: '8100', name: 'Salaries & Wages', type: 'Expense', sub_type: 'Indirect Expense', parent_id: null, is_system: 1 },
    { code: '8200', name: 'Rent', type: 'Expense', sub_type: 'Indirect Expense', parent_id: null, is_system: 1 },
    { code: '8300', name: 'Electricity & Utilities', type: 'Expense', sub_type: 'Indirect Expense', parent_id: null, is_system: 1 },
    { code: '8400', name: 'Telephone & Internet', type: 'Expense', sub_type: 'Indirect Expense', parent_id: null, is_system: 1 },
    { code: '8500', name: 'Professional Fees', type: 'Expense', sub_type: 'Indirect Expense', parent_id: null, is_system: 1 },
    { code: '8600', name: 'Bank Charges', type: 'Expense', sub_type: 'Indirect Expense', parent_id: null, is_system: 1 },
    { code: '8700', name: 'Depreciation', type: 'Expense', sub_type: 'Indirect Expense', parent_id: null, is_system: 1 },
    { code: '8800', name: 'Insurance', type: 'Expense', sub_type: 'Indirect Expense', parent_id: null, is_system: 1 },
    { code: '8900', name: 'Travel & Conveyance', type: 'Expense', sub_type: 'Indirect Expense', parent_id: null, is_system: 1 },
    { code: '9000', name: 'Office Expenses', type: 'Expense', sub_type: 'Indirect Expense', parent_id: null, is_system: 1 },
    { code: '9100', name: 'Advertising & Marketing', type: 'Expense', sub_type: 'Indirect Expense', parent_id: null, is_system: 1 },
    { code: '9200', name: 'Miscellaneous Expenses', type: 'Expense', sub_type: 'Indirect Expense', parent_id: null, is_system: 1 },
  ];

  const insert = db.prepare('INSERT INTO accounts (company_id, code, name, type, sub_type, is_system) VALUES (?, ?, ?, ?, ?, ?)');
  db.exec('BEGIN');
  try {
    for (const acc of accounts) insert.run(companyId, acc.code, acc.name, acc.type, acc.sub_type, acc.is_system);
    db.exec('COMMIT');
  } catch(e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

module.exports = router;
