const express = require('express');
const router = express.Router();
const { getDb } = require('../db/schema');
const { authenticateToken } = require('../middleware/auth');
const { autoPostPurchaseBill } = require('../utils/autoJournal');

function getNextBillNumber(db, companyId) {
  const last = db.prepare(`SELECT bill_number FROM purchase_bills WHERE company_id = ? ORDER BY id DESC LIMIT 1`).get(companyId);
  if (!last) return 'BILL-001';
  const parts = last.bill_number.split('-');
  const num = parseInt(parts[parts.length - 1], 10) || 0;
  return `BILL-${String(num + 1).padStart(3, '0')}`;
}

// ─── PURCHASE BILLS ──────────────────────────────────────────────────────────
router.get('/bills', authenticateToken, (req, res) => {
  const { company_id, status, from_date, to_date, vendor_id, search } = req.query;
  const db = getDb();
  let sql = 'SELECT pb.* FROM purchase_bills pb WHERE pb.company_id = ?';
  const params = [company_id];
  if (status) { sql += ' AND pb.status = ?'; params.push(status); }
  if (from_date) { sql += ' AND pb.bill_date >= ?'; params.push(from_date); }
  if (to_date) { sql += ' AND pb.bill_date <= ?'; params.push(to_date); }
  if (vendor_id) { sql += ' AND pb.vendor_id = ?'; params.push(vendor_id); }
  if (search) { sql += ' AND (pb.bill_number LIKE ? OR pb.vendor_name LIKE ? OR pb.vendor_bill_number LIKE ?)'; params.push(`%${search}%`, `%${search}%`, `%${search}%`); }
  sql += ' ORDER BY pb.bill_date DESC, pb.id DESC';
  res.json(db.prepare(sql).all(...params));
});

router.get('/bills/:id', authenticateToken, (req, res) => {
  const db = getDb();
  const bill = db.prepare('SELECT * FROM purchase_bills WHERE id = ?').get(req.params.id);
  if (!bill) return res.status(404).json({ error: 'Bill not found' });
  const items = db.prepare('SELECT * FROM purchase_bill_items WHERE bill_id = ?').all(req.params.id);
  res.json({ ...bill, items });
});

router.post('/bills', authenticateToken, (req, res) => {
  const db = getDb();
  const { company_id, bill_number, vendor_bill_number, bill_date, due_date, vendor_id, vendor_name, vendor_gstin, vendor_state_code,
    place_of_supply, is_inter_state, subtotal, discount_amount, taxable_amount, cgst_amount, sgst_amount, igst_amount, cess_amount,
    tds_amount, total_amount, paid_amount, notes, reverse_charge, itc_eligible, items } = req.body;

  if (!company_id || !bill_date || !vendor_name) return res.status(400).json({ error: 'Required fields missing' });

  const billNum = bill_number || getNextBillNumber(db, company_id);
  const dueDate = due_date || (() => { const d = new Date(bill_date); d.setDate(d.getDate() + 30); return d.toISOString().split('T')[0]; })();
  const balance = (total_amount || 0) - (paid_amount || 0);

  const result = db.prepare(`
    INSERT INTO purchase_bills (company_id, bill_number, vendor_bill_number, bill_date, due_date, vendor_id, vendor_name, vendor_gstin, vendor_state_code,
      place_of_supply, is_inter_state, subtotal, discount_amount, taxable_amount, cgst_amount, sgst_amount, igst_amount, cess_amount, tds_amount,
      total_amount, paid_amount, balance_due, notes, status, reverse_charge, itc_eligible)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(company_id, billNum, vendor_bill_number||null, bill_date, dueDate, vendor_id||null, vendor_name, vendor_gstin||null, vendor_state_code||null,
    place_of_supply||null, is_inter_state || 0, subtotal || 0, discount_amount || 0, taxable_amount || 0, cgst_amount || 0, sgst_amount || 0,
    igst_amount || 0, cess_amount || 0, tds_amount || 0, total_amount || 0, paid_amount || 0, balance, notes||null, 'draft', reverse_charge || 0, itc_eligible !== 0 ? 1 : 0);

  const billId = result.lastInsertRowid;

  if (items && items.length > 0) {
    const insertItem = db.prepare(`
      INSERT INTO purchase_bill_items (bill_id, item_id, description, hsn_sac_code, quantity, unit, rate, discount_pct, discount_amount,
        taxable_amount, gst_rate, cgst_rate, cgst_amount, sgst_rate, sgst_amount, igst_rate, igst_amount, cess_rate, cess_amount, total_amount, itc_eligible, narration)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    db.exec('BEGIN');
    try {
      for (const item of items) {
        insertItem.run(billId, item.item_id || null, item.description, item.hsn_sac_code||null, item.quantity || 1, item.unit || 'NOS',
          item.rate || 0, item.discount_pct || 0, item.discount_amount || 0, item.taxable_amount || 0,
          item.gst_rate || 0, item.cgst_rate || 0, item.cgst_amount || 0, item.sgst_rate || 0, item.sgst_amount || 0,
          item.igst_rate || 0, item.igst_amount || 0, item.cess_rate || 0, item.cess_amount || 0, item.total_amount || 0, item.itc_eligible !== 0 ? 1 : 0, item.narration || null);
      }
      db.exec('COMMIT');
    } catch(e) { db.exec('ROLLBACK'); throw e; }
  }

  const bill = db.prepare('SELECT * FROM purchase_bills WHERE id = ?').get(billId);
  const savedItems = db.prepare('SELECT * FROM purchase_bill_items WHERE bill_id = ?').all(billId);
  res.json({ ...bill, items: savedItems });
});

router.put('/bills/:id', authenticateToken, (req, res) => {
  const db = getDb();
  const { items, ...data } = req.body;
  const fields = ['vendor_bill_number', 'bill_date', 'due_date', 'vendor_id', 'vendor_name', 'vendor_gstin', 'vendor_state_code',
    'taxable_amount', 'cgst_amount', 'sgst_amount', 'igst_amount', 'cess_amount', 'tds_amount', 'total_amount', 'paid_amount', 'balance_due',
    'status', 'notes', 'reverse_charge', 'itc_eligible'];
  const updates = fields.filter(f => data[f] !== undefined).map(f => `${f} = ?`).join(', ');
  if (updates) {
    const values = [...fields.filter(f => data[f] !== undefined).map(f => data[f]), req.params.id];
    db.prepare(`UPDATE purchase_bills SET ${updates}, updated_at = datetime('now') WHERE id = ?`).run(...values);
  }
  if (items) {
    db.prepare('DELETE FROM purchase_bill_items WHERE bill_id = ?').run(req.params.id);
    const insertItem = db.prepare(`INSERT INTO purchase_bill_items (bill_id, item_id, description, hsn_sac_code, quantity, unit, rate, discount_pct, discount_amount, taxable_amount, gst_rate, cgst_rate, cgst_amount, sgst_rate, sgst_amount, igst_rate, igst_amount, cess_rate, cess_amount, total_amount, itc_eligible, narration) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    db.exec('BEGIN');
    try {
      for (const item of items) insertItem.run(req.params.id, item.item_id || null, item.description, item.hsn_sac_code||null, item.quantity || 1, item.unit || 'NOS', item.rate || 0, item.discount_pct || 0, item.discount_amount || 0, item.taxable_amount || 0, item.gst_rate || 0, item.cgst_rate || 0, item.cgst_amount || 0, item.sgst_rate || 0, item.sgst_amount || 0, item.igst_rate || 0, item.igst_amount || 0, item.cess_rate || 0, item.cess_amount || 0, item.total_amount || 0, item.itc_eligible !== 0 ? 1 : 0, item.narration || null);
      db.exec('COMMIT');
    } catch(e) { db.exec('ROLLBACK'); throw e; }
  }
  const bill = db.prepare('SELECT * FROM purchase_bills WHERE id = ?').get(req.params.id);
  const savedItems = db.prepare('SELECT * FROM purchase_bill_items WHERE bill_id = ?').all(req.params.id);
  res.json({ ...bill, items: savedItems });
});

router.patch('/bills/:id/status', authenticateToken, (req, res) => {
  const { status, paid_amount } = req.body;
  const db = getDb();
  let updateSql = "UPDATE purchase_bills SET status = ?, updated_at = datetime('now')";
  const params = [status];
  if (paid_amount !== undefined) { updateSql += ', paid_amount = ?, balance_due = total_amount - ?'; params.push(paid_amount, paid_amount); }
  updateSql += ' WHERE id = ?';
  params.push(req.params.id);
  db.prepare(updateSql).run(...params);
  const updatedBill = db.prepare('SELECT * FROM purchase_bills WHERE id = ?').get(req.params.id);
  // Auto-post journal entry when bill is posted for the first time
  if (status === 'posted') autoPostPurchaseBill(updatedBill.company_id, updatedBill);
  res.json(updatedBill);
});

router.delete('/bills/:id', authenticateToken, (req, res) => {
  const db = getDb();
  const bill = db.prepare('SELECT * FROM purchase_bills WHERE id = ?').get(req.params.id);
  if (!bill) return res.status(404).json({ error: 'Bill not found' });
  if (bill.status === 'posted' || bill.status === 'paid') return res.status(400).json({ error: 'Cannot delete posted/paid bill' });
  db.prepare('DELETE FROM purchase_bill_items WHERE bill_id = ?').run(req.params.id);
  db.prepare('DELETE FROM purchase_bills WHERE id = ?').run(req.params.id);
  res.json({ message: 'Bill deleted' });
});

// Stats
router.get('/stats', authenticateToken, (req, res) => {
  const { company_id, from_date, to_date } = req.query;
  const db = getDb();
  const dateFilter = from_date && to_date ? ' AND bill_date BETWEEN ? AND ?' : '';
  const dateParams = from_date && to_date ? [from_date, to_date] : [];
  const totalPurchases = db.prepare(`SELECT COALESCE(SUM(total_amount),0) as total, COUNT(*) as count FROM purchase_bills WHERE company_id = ? AND status != 'cancelled'${dateFilter}`).get(company_id, ...dateParams);
  const outstanding = db.prepare(`SELECT COALESCE(SUM(balance_due),0) as total, COUNT(*) as count FROM purchase_bills WHERE company_id = ? AND status IN ('posted','overdue')`).get(company_id);
  const itcAvailable = db.prepare(`SELECT COALESCE(SUM(cgst_amount),0) as cgst, COALESCE(SUM(sgst_amount),0) as sgst, COALESCE(SUM(igst_amount),0) as igst FROM purchase_bills WHERE company_id = ? AND itc_eligible = 1 AND status != 'cancelled'${dateFilter}`).get(company_id, ...dateParams);
  res.json({ total_purchases: totalPurchases, outstanding, itc_available: itcAvailable });
});

module.exports = router;
