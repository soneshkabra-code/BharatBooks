const express = require('express');
const router = express.Router();
const { getDb } = require('../db/schema');
const { authenticateToken } = require('../middleware/auth');
const { autoPostSalesInvoice } = require('../utils/autoJournal');

// ─── HELPER: Get next invoice number ────────────────────────────────────────
function getNextInvoiceNumber(db, companyId, prefix = 'INV') {
  const last = db.prepare(`SELECT invoice_number FROM sales_invoices WHERE company_id = ? ORDER BY id DESC LIMIT 1`).get(companyId);
  if (!last) return `${prefix}-001`;
  const parts = last.invoice_number.split('-');
  const num = parseInt(parts[parts.length - 1], 10) || 0;
  return `${prefix}-${String(num + 1).padStart(3, '0')}`;
}

function getNextCNNumber(db, companyId) {
  const last = db.prepare(`SELECT note_number FROM credit_notes WHERE company_id = ? ORDER BY id DESC LIMIT 1`).get(companyId);
  if (!last) return `CN-001`;
  const parts = last.note_number.split('-');
  const num = parseInt(parts[parts.length - 1], 10) || 0;
  return `CN-${String(num + 1).padStart(3, '0')}`;
}

// ─── INVOICES ────────────────────────────────────────────────────────────────
router.get('/invoices', authenticateToken, (req, res) => {
  const { company_id, status, from_date, to_date, customer_id, search } = req.query;
  const db = getDb();
  let sql = 'SELECT si.*, c.name as customer_display_name FROM sales_invoices si LEFT JOIN customers c ON si.customer_id = c.id WHERE si.company_id = ?';
  const params = [company_id];
  if (status) { sql += ' AND si.status = ?'; params.push(status); }
  if (from_date) { sql += ' AND si.invoice_date >= ?'; params.push(from_date); }
  if (to_date) { sql += ' AND si.invoice_date <= ?'; params.push(to_date); }
  if (customer_id) { sql += ' AND si.customer_id = ?'; params.push(customer_id); }
  if (search) { sql += ' AND (si.invoice_number LIKE ? OR si.customer_name LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }
  sql += ' ORDER BY si.invoice_date DESC, si.id DESC';
  res.json(db.prepare(sql).all(...params));
});

router.get('/invoices/:id', authenticateToken, (req, res) => {
  const db = getDb();
  const invoice = db.prepare('SELECT * FROM sales_invoices WHERE id = ?').get(req.params.id);
  if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
  const items = db.prepare('SELECT * FROM sales_invoice_items WHERE invoice_id = ?').all(req.params.id);
  res.json({ ...invoice, items });
});

router.post('/invoices', authenticateToken, (req, res) => {
  const db = getDb();
  const { company_id, invoice_number, invoice_date, due_date, customer_id, customer_name, customer_gstin, customer_state_code,
    billing_address, shipping_address, place_of_supply, is_inter_state, supply_type,
    subtotal, discount_amount, taxable_amount, cgst_amount, sgst_amount, igst_amount, cess_amount, tds_amount, total_amount,
    paid_amount, notes, terms_conditions, reverse_charge, export_type, shipping_bill_number, shipping_bill_date, port_code, items } = req.body;

  if (!company_id || !invoice_date || !customer_name) return res.status(400).json({ error: 'Required fields missing' });

  const invNumber = invoice_number || getNextInvoiceNumber(db, company_id);
  const dueDate = due_date || (() => { const d = new Date(invoice_date); d.setDate(d.getDate() + 30); return d.toISOString().split('T')[0]; })();
  const balance = (total_amount || 0) - (paid_amount || 0);

  const result = db.prepare(`
    INSERT INTO sales_invoices (company_id, invoice_number, invoice_date, due_date, customer_id, customer_name, customer_gstin, customer_state_code,
      billing_address, shipping_address, place_of_supply, supply_type, is_inter_state,
      subtotal, discount_amount, taxable_amount, cgst_amount, sgst_amount, igst_amount, cess_amount, tds_amount, total_amount, paid_amount, balance_due,
      notes, terms_conditions, status, reverse_charge, export_type, shipping_bill_number, shipping_bill_date, port_code)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(company_id, invNumber, invoice_date, dueDate, customer_id||null, customer_name, customer_gstin||null, customer_state_code||null,
    billing_address||null, shipping_address||null, place_of_supply||null, supply_type || 'B2B', is_inter_state || 0,
    subtotal || 0, discount_amount || 0, taxable_amount || 0, cgst_amount || 0, sgst_amount || 0, igst_amount || 0, cess_amount || 0, tds_amount || 0,
    total_amount || 0, paid_amount || 0, balance,
    notes||null, terms_conditions||null, 'draft', reverse_charge || 0, export_type||null, shipping_bill_number||null, shipping_bill_date||null, port_code||null);

  const invoiceId = result.lastInsertRowid;

  if (items && items.length > 0) {
    const insertItem = db.prepare(`
      INSERT INTO sales_invoice_items (invoice_id, item_id, description, hsn_sac_code, quantity, unit, rate, discount_pct, discount_amount,
        taxable_amount, gst_rate, cgst_rate, cgst_amount, sgst_rate, sgst_amount, igst_rate, igst_amount, cess_rate, cess_amount, total_amount, narration)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    db.exec('BEGIN');
    try {
      for (const item of items) {
        insertItem.run(invoiceId, item.item_id || null, item.description, item.hsn_sac_code||null, item.quantity || 1, item.unit || 'NOS',
          item.rate || 0, item.discount_pct || 0, item.discount_amount || 0, item.taxable_amount || 0,
          item.gst_rate || 0, item.cgst_rate || 0, item.cgst_amount || 0, item.sgst_rate || 0, item.sgst_amount || 0,
          item.igst_rate || 0, item.igst_amount || 0, item.cess_rate || 0, item.cess_amount || 0, item.total_amount || 0, item.narration || null);
      }
      db.exec('COMMIT');
    } catch(e) { db.exec('ROLLBACK'); throw e; }
  }

  const invoice = db.prepare('SELECT * FROM sales_invoices WHERE id = ?').get(invoiceId);
  const savedItems = db.prepare('SELECT * FROM sales_invoice_items WHERE invoice_id = ?').all(invoiceId);
  res.json({ ...invoice, items: savedItems });
});

router.put('/invoices/:id', authenticateToken, (req, res) => {
  const db = getDb();
  const { items, ...data } = req.body;
  const fields = ['invoice_date', 'due_date', 'customer_id', 'customer_name', 'customer_gstin', 'customer_state_code', 'billing_address',
    'shipping_address', 'place_of_supply', 'supply_type', 'is_inter_state', 'subtotal', 'discount_amount', 'taxable_amount',
    'cgst_amount', 'sgst_amount', 'igst_amount', 'cess_amount', 'tds_amount', 'total_amount', 'paid_amount', 'balance_due',
    'status', 'notes', 'terms_conditions', 'reverse_charge', 'irn', 'ack_number', 'ack_date'];
  const fkFields = ['customer_id', 'customer_gstin', 'customer_state_code', 'billing_address', 'shipping_address', 'place_of_supply', 'notes', 'terms_conditions', 'irn', 'ack_number', 'ack_date'];
  const updates = fields.filter(f => data[f] !== undefined).map(f => `${f} = ?`).join(', ');
  if (updates) {
    const values = [...fields.filter(f => data[f] !== undefined).map(f => fkFields.includes(f) && data[f] === '' ? null : data[f]), req.params.id];
    db.prepare(`UPDATE sales_invoices SET ${updates}, updated_at = datetime('now') WHERE id = ?`).run(...values);
  }

  if (items) {
    db.prepare('DELETE FROM sales_invoice_items WHERE invoice_id = ?').run(req.params.id);
    const insertItem = db.prepare(`
      INSERT INTO sales_invoice_items (invoice_id, item_id, description, hsn_sac_code, quantity, unit, rate, discount_pct, discount_amount,
        taxable_amount, gst_rate, cgst_rate, cgst_amount, sgst_rate, sgst_amount, igst_rate, igst_amount, cess_rate, cess_amount, total_amount, narration)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    db.exec('BEGIN');
    try {
      for (const item of items) {
        insertItem.run(req.params.id, item.item_id || null, item.description, item.hsn_sac_code||null, item.quantity || 1, item.unit || 'NOS',
          item.rate || 0, item.discount_pct || 0, item.discount_amount || 0, item.taxable_amount || 0,
          item.gst_rate || 0, item.cgst_rate || 0, item.cgst_amount || 0, item.sgst_rate || 0, item.sgst_amount || 0,
          item.igst_rate || 0, item.igst_amount || 0, item.cess_rate || 0, item.cess_amount || 0, item.total_amount || 0, item.narration || null);
      }
      db.exec('COMMIT');
    } catch(e) { db.exec('ROLLBACK'); throw e; }
  }

  const invoice = db.prepare('SELECT * FROM sales_invoices WHERE id = ?').get(req.params.id);
  const savedItems = db.prepare('SELECT * FROM sales_invoice_items WHERE invoice_id = ?').all(req.params.id);
  res.json({ ...invoice, items: savedItems });
});

// Update invoice status
router.patch('/invoices/:id/status', authenticateToken, (req, res) => {
  const { status, paid_amount } = req.body;
  const db = getDb();
  const invoice = db.prepare('SELECT * FROM sales_invoices WHERE id = ?').get(req.params.id);
  if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
  let updateSql = "UPDATE sales_invoices SET status = ?, updated_at = datetime('now')";
  const params = [status];
  if (paid_amount !== undefined) {
    updateSql += ', paid_amount = ?, balance_due = total_amount - ?';
    params.push(paid_amount, paid_amount);
  }
  updateSql += ' WHERE id = ?';
  params.push(req.params.id);
  db.prepare(updateSql).run(...params);
  const updatedInvoice = db.prepare('SELECT * FROM sales_invoices WHERE id = ?').get(req.params.id);
  // Auto-post journal entry when invoice is posted for the first time
  if (status === 'posted') autoPostSalesInvoice(updatedInvoice.company_id, updatedInvoice);
  res.json(updatedInvoice);
});

router.delete('/invoices/:id', authenticateToken, (req, res) => {
  const db = getDb();
  const invoice = db.prepare('SELECT * FROM sales_invoices WHERE id = ?').get(req.params.id);
  if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
  if (invoice.status === 'posted' || invoice.status === 'paid') return res.status(400).json({ error: 'Cannot delete posted/paid invoice' });
  db.prepare('DELETE FROM sales_invoice_items WHERE invoice_id = ?').run(req.params.id);
  db.prepare('DELETE FROM sales_invoices WHERE id = ?').run(req.params.id);
  res.json({ message: 'Invoice deleted' });
});

// ─── CREDIT NOTES ────────────────────────────────────────────────────────────
router.get('/credit-notes', authenticateToken, (req, res) => {
  const { company_id, from_date, to_date } = req.query;
  const db = getDb();
  let sql = 'SELECT * FROM credit_notes WHERE company_id = ?';
  const params = [company_id];
  if (from_date) { sql += ' AND note_date >= ?'; params.push(from_date); }
  if (to_date) { sql += ' AND note_date <= ?'; params.push(to_date); }
  sql += ' ORDER BY note_date DESC';
  res.json(db.prepare(sql).all(...params));
});

router.post('/credit-notes', authenticateToken, (req, res) => {
  const db = getDb();
  const { company_id, note_number, note_date, invoice_id, invoice_number, customer_id, customer_name, customer_gstin,
    customer_state_code, place_of_supply, is_inter_state, taxable_amount, cgst_amount, sgst_amount, igst_amount, cess_amount, total_amount, reason, notes, items } = req.body;

  const noteNum = note_number || getNextCNNumber(db, company_id);
  const result = db.prepare(`
    INSERT INTO credit_notes (company_id, note_number, note_date, invoice_id, invoice_number, customer_id, customer_name, customer_gstin,
      customer_state_code, place_of_supply, is_inter_state, taxable_amount, cgst_amount, sgst_amount, igst_amount, cess_amount, total_amount, reason, notes, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(company_id, noteNum, note_date, invoice_id||null, invoice_number||null, customer_id||null, customer_name, customer_gstin||null,
    customer_state_code||null, place_of_supply||null, is_inter_state || 0, taxable_amount || 0, cgst_amount || 0, sgst_amount || 0,
    igst_amount || 0, cess_amount || 0, total_amount || 0, reason||null, notes||null, 'draft');

  if (items && items.length > 0) {
    const insertItem = db.prepare(`INSERT INTO credit_note_items (note_id, description, hsn_sac_code, quantity, unit, rate, taxable_amount, gst_rate, cgst_amount, sgst_amount, igst_amount, cess_amount, total_amount) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    db.exec('BEGIN');
    try {
      for (const item of items) insertItem.run(result.lastInsertRowid, item.description, item.hsn_sac_code||null, item.quantity || 1, item.unit || 'NOS', item.rate || 0, item.taxable_amount || 0, item.gst_rate || 0, item.cgst_amount || 0, item.sgst_amount || 0, item.igst_amount || 0, item.cess_amount || 0, item.total_amount || 0);
      db.exec('COMMIT');
    } catch(e) { db.exec('ROLLBACK'); throw e; }
  }

  const note = db.prepare('SELECT * FROM credit_notes WHERE id = ?').get(result.lastInsertRowid);
  const savedItems = db.prepare('SELECT * FROM credit_note_items WHERE note_id = ?').all(result.lastInsertRowid);
  res.json({ ...note, items: savedItems });
});

// Dashboard stats
router.get('/stats', authenticateToken, (req, res) => {
  const { company_id, from_date, to_date } = req.query;
  const db = getDb();
  const dateFilter = from_date && to_date ? ' AND invoice_date BETWEEN ? AND ?' : '';
  const dateParams = from_date && to_date ? [from_date, to_date] : [];

  const totalSales = db.prepare(`SELECT COALESCE(SUM(total_amount),0) as total, COUNT(*) as count FROM sales_invoices WHERE company_id = ? AND status != 'cancelled'${dateFilter}`).get(company_id, ...dateParams);
  const outstanding = db.prepare(`SELECT COALESCE(SUM(balance_due),0) as total, COUNT(*) as count FROM sales_invoices WHERE company_id = ? AND status IN ('posted','overdue')`).get(company_id);
  const overdue = db.prepare(`SELECT COALESCE(SUM(balance_due),0) as total, COUNT(*) as count FROM sales_invoices WHERE company_id = ? AND status = 'overdue'`).get(company_id);
  const gstLiability = db.prepare(`SELECT COALESCE(SUM(cgst_amount),0) as cgst, COALESCE(SUM(sgst_amount),0) as sgst, COALESCE(SUM(igst_amount),0) as igst FROM sales_invoices WHERE company_id = ? AND status != 'cancelled'${dateFilter}`).get(company_id, ...dateParams);

  res.json({ total_sales: totalSales, outstanding, overdue, gst_liability: gstLiability });
});

module.exports = router;
