const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const bcrypt = require('bcryptjs');

const DB_PATH = path.join(__dirname, '../data/bharatbooks.db');

let db;

function getDb() {
  if (!db) {
    const fs = require('fs');
    const dir = path.dirname(DB_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    db = new DatabaseSync(DB_PATH);
    db.exec('PRAGMA journal_mode = WAL');
    db.exec('PRAGMA foreign_keys = ON');
    initSchema();
  }
  return db;
}

function initSchema() {
  db.exec(`
    -- Users
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      full_name TEXT,
      role TEXT DEFAULT 'user',
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    -- Companies
    CREATE TABLE IF NOT EXISTS companies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      legal_name TEXT,
      gstin TEXT,
      pan TEXT,
      tan TEXT,
      cin TEXT,
      address TEXT,
      city TEXT,
      state TEXT,
      state_code TEXT,
      pincode TEXT,
      phone TEXT,
      email TEXT,
      website TEXT,
      financial_year_start TEXT DEFAULT '04',
      gst_registration_type TEXT DEFAULT 'regular',
      composition_scheme INTEGER DEFAULT 0,
      bank_details TEXT,
      logo TEXT,
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    );

    -- User-Company mapping
    CREATE TABLE IF NOT EXISTS user_companies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      company_id INTEGER,
      role TEXT DEFAULT 'admin',
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    -- Chart of Accounts
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      code TEXT,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      sub_type TEXT,
      parent_id INTEGER,
      is_system INTEGER DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      opening_balance REAL DEFAULT 0,
      opening_balance_type TEXT DEFAULT 'Dr',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    -- HSN / SAC Code Master
    CREATE TABLE IF NOT EXISTS hsn_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL,
      description TEXT,
      type TEXT DEFAULT 'HSN',
      gst_rate REAL DEFAULT 0,
      cess_rate REAL DEFAULT 0
    );

    -- Customers
    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      gstin TEXT,
      pan TEXT,
      registration_type TEXT DEFAULT 'regular',
      address TEXT,
      city TEXT,
      state TEXT,
      state_code TEXT,
      pincode TEXT,
      phone TEXT,
      email TEXT,
      credit_limit REAL DEFAULT 0,
      credit_days INTEGER DEFAULT 30,
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    -- Vendors
    CREATE TABLE IF NOT EXISTS vendors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      gstin TEXT,
      pan TEXT,
      registration_type TEXT DEFAULT 'regular',
      address TEXT,
      city TEXT,
      state TEXT,
      state_code TEXT,
      pincode TEXT,
      phone TEXT,
      email TEXT,
      credit_limit REAL DEFAULT 0,
      credit_days INTEGER DEFAULT 30,
      msme_category TEXT,
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    -- Items / Products / Services
    CREATE TABLE IF NOT EXISTS items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      type TEXT DEFAULT 'goods',
      hsn_sac_code TEXT,
      unit TEXT DEFAULT 'NOS',
      purchase_price REAL DEFAULT 0,
      selling_price REAL DEFAULT 0,
      gst_rate REAL DEFAULT 18,
      cess_rate REAL DEFAULT 0,
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    -- Bank Accounts
    CREATE TABLE IF NOT EXISTS bank_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      account_name TEXT NOT NULL,
      bank_name TEXT,
      account_number TEXT,
      ifsc_code TEXT,
      branch TEXT,
      account_type TEXT DEFAULT 'current',
      opening_balance REAL DEFAULT 0,
      opening_date TEXT,
      is_active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    -- Sales Invoices
    CREATE TABLE IF NOT EXISTS sales_invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      invoice_number TEXT NOT NULL,
      invoice_date TEXT NOT NULL,
      due_date TEXT,
      customer_id INTEGER,
      customer_name TEXT NOT NULL,
      customer_gstin TEXT,
      customer_state_code TEXT,
      billing_address TEXT,
      shipping_address TEXT,
      place_of_supply TEXT,
      supply_type TEXT DEFAULT 'B2B',
      is_inter_state INTEGER DEFAULT 0,
      subtotal REAL DEFAULT 0,
      discount_amount REAL DEFAULT 0,
      taxable_amount REAL DEFAULT 0,
      cgst_amount REAL DEFAULT 0,
      sgst_amount REAL DEFAULT 0,
      igst_amount REAL DEFAULT 0,
      cess_amount REAL DEFAULT 0,
      tds_amount REAL DEFAULT 0,
      total_amount REAL DEFAULT 0,
      paid_amount REAL DEFAULT 0,
      balance_due REAL DEFAULT 0,
      status TEXT DEFAULT 'draft',
      payment_terms TEXT,
      notes TEXT,
      terms_conditions TEXT,
      irn TEXT,
      ack_number TEXT,
      ack_date TEXT,
      e_invoice_status TEXT,
      einvoice_qr TEXT,
      reverse_charge INTEGER DEFAULT 0,
      export_type TEXT,
      shipping_bill_number TEXT,
      shipping_bill_date TEXT,
      port_code TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id),
      FOREIGN KEY (customer_id) REFERENCES customers(id)
    );

    -- Sales Invoice Items
    CREATE TABLE IF NOT EXISTS sales_invoice_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id INTEGER NOT NULL,
      item_id INTEGER,
      description TEXT NOT NULL,
      hsn_sac_code TEXT,
      quantity REAL DEFAULT 1,
      unit TEXT DEFAULT 'NOS',
      rate REAL DEFAULT 0,
      discount_pct REAL DEFAULT 0,
      discount_amount REAL DEFAULT 0,
      taxable_amount REAL DEFAULT 0,
      gst_rate REAL DEFAULT 0,
      cgst_rate REAL DEFAULT 0,
      cgst_amount REAL DEFAULT 0,
      sgst_rate REAL DEFAULT 0,
      sgst_amount REAL DEFAULT 0,
      igst_rate REAL DEFAULT 0,
      igst_amount REAL DEFAULT 0,
      cess_rate REAL DEFAULT 0,
      cess_amount REAL DEFAULT 0,
      total_amount REAL DEFAULT 0,
      FOREIGN KEY (invoice_id) REFERENCES sales_invoices(id) ON DELETE CASCADE,
      FOREIGN KEY (item_id) REFERENCES items(id)
    );

    -- Credit Notes (Sales Returns)
    CREATE TABLE IF NOT EXISTS credit_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      note_number TEXT NOT NULL,
      note_date TEXT NOT NULL,
      invoice_id INTEGER,
      invoice_number TEXT,
      customer_id INTEGER,
      customer_name TEXT NOT NULL,
      customer_gstin TEXT,
      customer_state_code TEXT,
      place_of_supply TEXT,
      is_inter_state INTEGER DEFAULT 0,
      taxable_amount REAL DEFAULT 0,
      cgst_amount REAL DEFAULT 0,
      sgst_amount REAL DEFAULT 0,
      igst_amount REAL DEFAULT 0,
      cess_amount REAL DEFAULT 0,
      total_amount REAL DEFAULT 0,
      reason TEXT,
      notes TEXT,
      status TEXT DEFAULT 'draft',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    -- Credit Note Items
    CREATE TABLE IF NOT EXISTS credit_note_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      note_id INTEGER NOT NULL,
      description TEXT NOT NULL,
      hsn_sac_code TEXT,
      quantity REAL DEFAULT 1,
      unit TEXT DEFAULT 'NOS',
      rate REAL DEFAULT 0,
      taxable_amount REAL DEFAULT 0,
      gst_rate REAL DEFAULT 0,
      cgst_amount REAL DEFAULT 0,
      sgst_amount REAL DEFAULT 0,
      igst_amount REAL DEFAULT 0,
      cess_amount REAL DEFAULT 0,
      total_amount REAL DEFAULT 0,
      FOREIGN KEY (note_id) REFERENCES credit_notes(id) ON DELETE CASCADE
    );

    -- Purchase Bills
    CREATE TABLE IF NOT EXISTS purchase_bills (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      bill_number TEXT NOT NULL,
      vendor_bill_number TEXT,
      bill_date TEXT NOT NULL,
      due_date TEXT,
      vendor_id INTEGER,
      vendor_name TEXT NOT NULL,
      vendor_gstin TEXT,
      vendor_state_code TEXT,
      place_of_supply TEXT,
      is_inter_state INTEGER DEFAULT 0,
      subtotal REAL DEFAULT 0,
      discount_amount REAL DEFAULT 0,
      taxable_amount REAL DEFAULT 0,
      cgst_amount REAL DEFAULT 0,
      sgst_amount REAL DEFAULT 0,
      igst_amount REAL DEFAULT 0,
      cess_amount REAL DEFAULT 0,
      tds_amount REAL DEFAULT 0,
      total_amount REAL DEFAULT 0,
      paid_amount REAL DEFAULT 0,
      balance_due REAL DEFAULT 0,
      status TEXT DEFAULT 'draft',
      reverse_charge INTEGER DEFAULT 0,
      itc_eligible INTEGER DEFAULT 1,
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id),
      FOREIGN KEY (vendor_id) REFERENCES vendors(id)
    );

    -- Purchase Bill Items
    CREATE TABLE IF NOT EXISTS purchase_bill_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bill_id INTEGER NOT NULL,
      item_id INTEGER,
      description TEXT NOT NULL,
      hsn_sac_code TEXT,
      quantity REAL DEFAULT 1,
      unit TEXT DEFAULT 'NOS',
      rate REAL DEFAULT 0,
      discount_pct REAL DEFAULT 0,
      discount_amount REAL DEFAULT 0,
      taxable_amount REAL DEFAULT 0,
      gst_rate REAL DEFAULT 0,
      cgst_rate REAL DEFAULT 0,
      cgst_amount REAL DEFAULT 0,
      sgst_rate REAL DEFAULT 0,
      sgst_amount REAL DEFAULT 0,
      igst_rate REAL DEFAULT 0,
      igst_amount REAL DEFAULT 0,
      cess_rate REAL DEFAULT 0,
      cess_amount REAL DEFAULT 0,
      total_amount REAL DEFAULT 0,
      itc_eligible INTEGER DEFAULT 1,
      FOREIGN KEY (bill_id) REFERENCES purchase_bills(id) ON DELETE CASCADE,
      FOREIGN KEY (item_id) REFERENCES items(id)
    );

    -- Debit Notes (Purchase Returns)
    CREATE TABLE IF NOT EXISTS debit_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      note_number TEXT NOT NULL,
      note_date TEXT NOT NULL,
      bill_id INTEGER,
      vendor_id INTEGER,
      vendor_name TEXT NOT NULL,
      vendor_gstin TEXT,
      taxable_amount REAL DEFAULT 0,
      cgst_amount REAL DEFAULT 0,
      sgst_amount REAL DEFAULT 0,
      igst_amount REAL DEFAULT 0,
      cess_amount REAL DEFAULT 0,
      total_amount REAL DEFAULT 0,
      reason TEXT,
      status TEXT DEFAULT 'draft',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    -- Journal Entries
    CREATE TABLE IF NOT EXISTS journal_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      entry_number TEXT NOT NULL,
      entry_date TEXT NOT NULL,
      reference TEXT,
      narration TEXT,
      total_debit REAL DEFAULT 0,
      total_credit REAL DEFAULT 0,
      status TEXT DEFAULT 'draft',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    -- Journal Entry Lines
    CREATE TABLE IF NOT EXISTS journal_entry_lines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entry_id INTEGER NOT NULL,
      account_id INTEGER NOT NULL,
      debit REAL DEFAULT 0,
      credit REAL DEFAULT 0,
      narration TEXT,
      FOREIGN KEY (entry_id) REFERENCES journal_entries(id) ON DELETE CASCADE,
      FOREIGN KEY (account_id) REFERENCES accounts(id)
    );

    -- Payments (Receipts & Payments)
    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      payment_number TEXT NOT NULL,
      payment_date TEXT NOT NULL,
      payment_type TEXT NOT NULL,
      party_type TEXT,
      party_id INTEGER,
      party_name TEXT,
      bank_account_id INTEGER,
      amount REAL NOT NULL,
      payment_mode TEXT DEFAULT 'bank_transfer',
      reference_number TEXT,
      notes TEXT,
      status TEXT DEFAULT 'pending',
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id),
      FOREIGN KEY (bank_account_id) REFERENCES bank_accounts(id)
    );

    -- Payment Allocations (against invoices/bills)
    CREATE TABLE IF NOT EXISTS payment_allocations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      payment_id INTEGER NOT NULL,
      document_type TEXT NOT NULL,
      document_id INTEGER NOT NULL,
      allocated_amount REAL NOT NULL,
      FOREIGN KEY (payment_id) REFERENCES payments(id)
    );

    -- Bank Transactions
    CREATE TABLE IF NOT EXISTS bank_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      bank_account_id INTEGER NOT NULL,
      transaction_date TEXT NOT NULL,
      value_date TEXT,
      description TEXT,
      reference TEXT,
      debit REAL DEFAULT 0,
      credit REAL DEFAULT 0,
      balance REAL DEFAULT 0,
      transaction_type TEXT,
      category TEXT,
      is_reconciled INTEGER DEFAULT 0,
      reconciled_with_type TEXT,
      reconciled_with_id INTEGER,
      imported_from TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id),
      FOREIGN KEY (bank_account_id) REFERENCES bank_accounts(id)
    );

    -- TDS Entries
    CREATE TABLE IF NOT EXISTS tds_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      entry_date TEXT NOT NULL,
      document_type TEXT,
      document_id INTEGER,
      deductee_name TEXT NOT NULL,
      deductee_pan TEXT,
      tds_section TEXT NOT NULL,
      nature_of_payment TEXT,
      gross_amount REAL NOT NULL,
      tds_rate REAL NOT NULL,
      tds_amount REAL NOT NULL,
      surcharge REAL DEFAULT 0,
      education_cess REAL DEFAULT 0,
      net_tds REAL NOT NULL,
      payment_date TEXT,
      challan_number TEXT,
      bsr_code TEXT,
      acknowledgement_number TEXT,
      quarter TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    -- GST Payments
    CREATE TABLE IF NOT EXISTS gst_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      payment_date TEXT NOT NULL,
      period TEXT NOT NULL,
      cgst_paid REAL DEFAULT 0,
      sgst_paid REAL DEFAULT 0,
      igst_paid REAL DEFAULT 0,
      cess_paid REAL DEFAULT 0,
      interest_paid REAL DEFAULT 0,
      late_fee_paid REAL DEFAULT 0,
      challan_number TEXT,
      reference_number TEXT,
      bank_reference TEXT,
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    -- GST Return Filing Status
    CREATE TABLE IF NOT EXISTS gst_return_filings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      return_type TEXT NOT NULL,
      period TEXT NOT NULL,
      status TEXT DEFAULT 'pending',
      filed_date TEXT,
      arn_number TEXT,
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    -- Expense Categories
    CREATE TABLE IF NOT EXISTS expense_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      is_active INTEGER DEFAULT 1
    );

    -- Direct Expenses / Income (non-invoice)
    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      expense_number TEXT NOT NULL,
      expense_date TEXT NOT NULL,
      category_id INTEGER,
      category_name TEXT,
      vendor_id INTEGER,
      vendor_name TEXT,
      amount REAL NOT NULL,
      gst_amount REAL DEFAULT 0,
      total_amount REAL NOT NULL,
      payment_mode TEXT DEFAULT 'bank_transfer',
      bank_account_id INTEGER,
      reference_number TEXT,
      notes TEXT,
      receipt_attachment TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    -- Income (non-invoice)
    CREATE TABLE IF NOT EXISTS income (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      income_number TEXT NOT NULL,
      income_date TEXT NOT NULL,
      category TEXT,
      customer_name TEXT,
      amount REAL NOT NULL,
      payment_mode TEXT DEFAULT 'bank_transfer',
      bank_account_id INTEGER,
      reference_number TEXT,
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    -- Uploaded Bank Statements (for tracking)
    CREATE TABLE IF NOT EXISTS bank_statement_uploads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      bank_account_id INTEGER NOT NULL,
      filename TEXT NOT NULL,
      upload_date TEXT DEFAULT (datetime('now')),
      period_from TEXT,
      period_to TEXT,
      total_transactions INTEGER DEFAULT 0,
      imported_transactions INTEGER DEFAULT 0,
      status TEXT DEFAULT 'processed',
      FOREIGN KEY (company_id) REFERENCES companies(id),
      FOREIGN KEY (bank_account_id) REFERENCES bank_accounts(id)
    );

    -- Audit Log
    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER,
      user_id INTEGER,
      action TEXT NOT NULL,
      table_name TEXT,
      record_id INTEGER,
      old_data TEXT,
      new_data TEXT,
      ip_address TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  // Migrations — safe try/catch so re-runs are harmless
  const migrations = [
    'ALTER TABLE sales_invoice_items ADD COLUMN narration TEXT',
    'ALTER TABLE purchase_bill_items ADD COLUMN narration TEXT',
    // Expenses — new columns for accounting module
    'ALTER TABLE expenses ADD COLUMN expense_type TEXT DEFAULT "indirect"',
    'ALTER TABLE expenses ADD COLUMN description TEXT',
    'ALTER TABLE expenses ADD COLUMN party_name TEXT',
    'ALTER TABLE expenses ADD COLUMN reference TEXT',
    'ALTER TABLE expenses ADD COLUMN account_id INTEGER',
    'ALTER TABLE expenses ADD COLUMN status TEXT DEFAULT "posted"',
    'ALTER TABLE expenses ADD COLUMN updated_at TEXT',
    // Income — new columns
    'ALTER TABLE income ADD COLUMN income_type TEXT DEFAULT "indirect"',
    'ALTER TABLE income ADD COLUMN description TEXT',
    'ALTER TABLE income ADD COLUMN gst_amount REAL DEFAULT 0',
    'ALTER TABLE income ADD COLUMN total_amount REAL DEFAULT 0',
    'ALTER TABLE income ADD COLUMN party_name TEXT',
    'ALTER TABLE income ADD COLUMN reference TEXT',
    'ALTER TABLE income ADD COLUMN account_id INTEGER',
    'ALTER TABLE income ADD COLUMN status TEXT DEFAULT "posted"',
    'ALTER TABLE income ADD COLUMN updated_at TEXT',
    // Companies
    'ALTER TABLE companies ADD COLUMN multi_currency INTEGER DEFAULT 0',
    // Journal entries — add entry_type and updated_at
    'ALTER TABLE journal_entries ADD COLUMN entry_type TEXT DEFAULT "manual"',
    'ALTER TABLE journal_entries ADD COLUMN updated_at TEXT',
    // Journal entry lines — add cost_center alias columns
    'ALTER TABLE journal_entry_lines ADD COLUMN cost_center TEXT',
    // Payments — add contra destination account and narration
    'ALTER TABLE payments ADD COLUMN to_bank_account_id INTEGER',
    'ALTER TABLE payments ADD COLUMN narration TEXT',
    // Sales invoices — allow editable invoice number (already exists, no migration needed)
    // Credit notes — add items support columns
    'ALTER TABLE credit_notes ADD COLUMN supply_type TEXT DEFAULT "B2B"',
    'ALTER TABLE credit_notes ADD COLUMN is_inter_state INTEGER DEFAULT 0',
    'ALTER TABLE credit_notes ADD COLUMN subtotal REAL DEFAULT 0',
    'ALTER TABLE credit_notes ADD COLUMN discount_amount REAL DEFAULT 0',
    'ALTER TABLE credit_notes ADD COLUMN updated_at TEXT',
  ];
  for (const m of migrations) {
    try { db.exec(m); } catch(_) { /* column already exists */ }
  }

  seedInitialData();
}

function seedInitialData() {
  // Create default admin user if not exists
  const userExists = db.prepare('SELECT id FROM users WHERE username = ?').get('admin');
  if (!userExists) {
    const hashed = bcrypt.hashSync('admin123', 10);
    db.prepare(`INSERT INTO users (username, email, password, full_name, role) VALUES (?, ?, ?, ?, ?)`)
      .run('admin', 'admin@bharatbooks.in', hashed, 'Administrator', 'admin');
  }

  // Seed common HSN codes if not exists
  const hsnCount = db.prepare('SELECT COUNT(*) as cnt FROM hsn_codes').get();
  if (hsnCount.cnt === 0) {
    const hsnCodes = [
      // Goods
      { code: '0101', description: 'Live horses, asses, mules', type: 'HSN', gst_rate: 0, cess_rate: 0 },
      { code: '0201', description: 'Meat of bovine animals, fresh or chilled', type: 'HSN', gst_rate: 0, cess_rate: 0 },
      { code: '1001', description: 'Wheat and meslin', type: 'HSN', gst_rate: 0, cess_rate: 0 },
      { code: '1006', description: 'Rice', type: 'HSN', gst_rate: 0, cess_rate: 0 },
      { code: '2710', description: 'Petroleum oils and oils obtained from bituminous minerals', type: 'HSN', gst_rate: 0, cess_rate: 0 },
      { code: '3004', description: 'Medicaments for retail sale', type: 'HSN', gst_rate: 12, cess_rate: 0 },
      { code: '4901', description: 'Printed books, brochures, leaflets', type: 'HSN', gst_rate: 0, cess_rate: 0 },
      { code: '6101', description: 'Men\'s overcoats, raincoats, jackets', type: 'HSN', gst_rate: 5, cess_rate: 0 },
      { code: '7108', description: 'Gold (including gold plated with platinum)', type: 'HSN', gst_rate: 3, cess_rate: 0 },
      { code: '8471', description: 'Automatic data-processing machines (computers)', type: 'HSN', gst_rate: 18, cess_rate: 0 },
      { code: '8517', description: 'Telephone sets, smartphones', type: 'HSN', gst_rate: 18, cess_rate: 0 },
      { code: '8703', description: 'Motor cars and other motor vehicles', type: 'HSN', gst_rate: 28, cess_rate: 17 },
      { code: '8708', description: 'Parts and accessories for motor vehicles', type: 'HSN', gst_rate: 28, cess_rate: 0 },
      { code: '9403', description: 'Other furniture and parts thereof', type: 'HSN', gst_rate: 18, cess_rate: 0 },
      // Services
      { code: '9954', description: 'Construction services', type: 'SAC', gst_rate: 18, cess_rate: 0 },
      { code: '9961', description: 'Services in wholesale trade', type: 'SAC', gst_rate: 18, cess_rate: 0 },
      { code: '9971', description: 'Financial and related services', type: 'SAC', gst_rate: 18, cess_rate: 0 },
      { code: '9972', description: 'Real estate services', type: 'SAC', gst_rate: 18, cess_rate: 0 },
      { code: '9983', description: 'Other professional, technical, and business services', type: 'SAC', gst_rate: 18, cess_rate: 0 },
      { code: '9984', description: 'Telecommunications, broadcasting and information supply services', type: 'SAC', gst_rate: 18, cess_rate: 0 },
      { code: '9985', description: 'Support services', type: 'SAC', gst_rate: 18, cess_rate: 0 },
      { code: '9997', description: 'Other services', type: 'SAC', gst_rate: 18, cess_rate: 0 },
      { code: '9991', description: 'Public administration and other services', type: 'SAC', gst_rate: 0, cess_rate: 0 },
      { code: '9993', description: 'Human health and social care services', type: 'SAC', gst_rate: 0, cess_rate: 0 },
      { code: '9992', description: 'Education services', type: 'SAC', gst_rate: 0, cess_rate: 0 },
    ];
    const insertHsn = db.prepare('INSERT INTO hsn_codes (code, description, type, gst_rate, cess_rate) VALUES (?, ?, ?, ?, ?)');
    db.exec('BEGIN');
    try {
      for (const item of hsnCodes) {
        insertHsn.run(item.code, item.description, item.type, item.gst_rate, item.cess_rate);
      }
      db.exec('COMMIT');
    } catch(e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
}

module.exports = { getDb };
