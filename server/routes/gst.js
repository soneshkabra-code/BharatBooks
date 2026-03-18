const express = require('express');
const router = express.Router();
const { getDb } = require('../db/schema');
const { authenticateToken } = require('../middleware/auth');
const { calculateGSTR1Summary, calculateGSTR3BSummary, getSupplyType, TDS_SECTIONS } = require('../utils/gst');

// ─── GSTR-1 ──────────────────────────────────────────────────────────────────
router.get('/gstr1', authenticateToken, (req, res) => {
  const { company_id, period, from_date, to_date } = req.query;
  const db = getDb();

  let fromDate = from_date, toDate = to_date;
  if (period && !from_date) {
    const [month, year] = period.split('-');
    fromDate = `${year}-${month}-01`;
    const lastDay = new Date(parseInt(year), parseInt(month), 0).getDate();
    toDate = `${year}-${month}-${lastDay}`;
  }

  const invoices = db.prepare(`
    SELECT si.*, c.gstin as cust_gstin FROM sales_invoices si
    LEFT JOIN customers c ON si.customer_id = c.id
    WHERE si.company_id = ? AND si.invoice_date BETWEEN ? AND ? AND si.status IN ('posted','paid')
    ORDER BY si.invoice_date
  `).all(company_id, fromDate, toDate);

  const creditNotes = db.prepare(`
    SELECT * FROM credit_notes WHERE company_id = ? AND note_date BETWEEN ? AND ? AND status IN ('posted','paid')
  `).all(company_id, fromDate, toDate);

  // Build B2B section
  const b2b = {};
  const b2bLarge = {};
  const b2cs = { taxable: 0, igst: 0, cgst: 0, sgst: 0, cess: 0, count: 0 };
  const exp = [];
  const nilRated = { inter: { nil: 0, exempt: 0, non_gst: 0 }, intra: { nil: 0, exempt: 0, non_gst: 0 } };

  for (const inv of invoices) {
    const supplyType = getSupplyType(inv);
    if (supplyType === 'B2B') {
      const gstin = inv.customer_gstin;
      if (!b2b[gstin]) b2b[gstin] = { gstin, trade_name: inv.customer_name, invoices: [] };
      b2b[gstin].invoices.push({
        invoice_number: inv.invoice_number,
        invoice_date: inv.invoice_date,
        invoice_value: inv.total_amount,
        place_of_supply: inv.place_of_supply || inv.customer_state_code,
        reverse_charge: inv.reverse_charge ? 'Y' : 'N',
        invoice_type: 'R',
        taxable_value: inv.taxable_amount,
        igst: inv.igst_amount,
        cgst: inv.cgst_amount,
        sgst: inv.sgst_amount,
        cess: inv.cess_amount
      });
    } else if (supplyType === 'B2CL') {
      const pos = inv.place_of_supply || inv.customer_state_code;
      if (!b2bLarge[pos]) b2bLarge[pos] = { pos, invoices: [] };
      b2bLarge[pos].invoices.push({
        invoice_number: inv.invoice_number,
        invoice_date: inv.invoice_date,
        invoice_value: inv.total_amount,
        taxable_value: inv.taxable_amount,
        igst: inv.igst_amount,
        cess: inv.cess_amount
      });
    } else {
      b2cs.count++;
      b2cs.taxable += inv.taxable_amount;
      b2cs.igst += inv.igst_amount;
      b2cs.cgst += inv.cgst_amount;
      b2cs.sgst += inv.sgst_amount;
      b2cs.cess += inv.cess_amount;
    }
  }

  // HSN Summary
  const hsnSummary = db.prepare(`
    SELECT sii.hsn_sac_code, sii.description, sii.unit,
      SUM(sii.quantity) as total_qty,
      SUM(sii.taxable_amount) as total_taxable,
      SUM(sii.igst_amount) as total_igst,
      SUM(sii.cgst_amount) as total_cgst,
      SUM(sii.sgst_amount) as total_sgst,
      SUM(sii.cess_amount) as total_cess
    FROM sales_invoice_items sii
    JOIN sales_invoices si ON sii.invoice_id = si.id
    WHERE si.company_id = ? AND si.invoice_date BETWEEN ? AND ? AND si.status IN ('posted','paid')
    GROUP BY sii.hsn_sac_code
  `).all(company_id, fromDate, toDate);

  // CDNR (Credit/Debit Notes for Registered)
  const cdnr = {};
  for (const cn of creditNotes) {
    if (cn.customer_gstin) {
      const gstin = cn.customer_gstin;
      if (!cdnr[gstin]) cdnr[gstin] = { gstin, notes: [] };
      cdnr[gstin].notes.push({
        note_type: 'C',
        note_number: cn.note_number,
        note_date: cn.note_date,
        invoice_number: cn.invoice_number,
        note_supply_type: 'R',
        note_value: cn.total_amount,
        place_of_supply: cn.place_of_supply,
        reverse_charge: 'N',
        taxable_value: cn.taxable_amount,
        igst: cn.igst_amount,
        cgst: cn.cgst_amount,
        sgst: cn.sgst_amount,
        cess: cn.cess_amount
      });
    }
  }

  // Summary totals
  const totals = {
    b2b_count: Object.values(b2b).reduce((s, g) => s + g.invoices.length, 0),
    b2b_taxable: Object.values(b2b).reduce((s, g) => s + g.invoices.reduce((ss, i) => ss + i.taxable_value, 0), 0),
    b2b_tax: Object.values(b2b).reduce((s, g) => s + g.invoices.reduce((ss, i) => ss + i.igst + i.cgst + i.sgst, 0), 0),
    b2cs_taxable: b2cs.taxable,
    b2cs_tax: b2cs.cgst + b2cs.sgst + b2cs.igst,
    total_invoices: invoices.length,
    total_taxable: invoices.reduce((s, i) => s + i.taxable_amount, 0),
    total_igst: invoices.reduce((s, i) => s + i.igst_amount, 0),
    total_cgst: invoices.reduce((s, i) => s + i.cgst_amount, 0),
    total_sgst: invoices.reduce((s, i) => s + i.sgst_amount, 0),
    total_cess: invoices.reduce((s, i) => s + i.cess_amount, 0),
  };

  res.json({
    period: { from: fromDate, to: toDate },
    b2b: Object.values(b2b),
    b2cl: Object.values(b2bLarge),
    b2cs,
    cdnr: Object.values(cdnr),
    exp,
    hsn: hsnSummary,
    nil_rated: nilRated,
    totals
  });
});

// ─── GSTR-3B ─────────────────────────────────────────────────────────────────
router.get('/gstr3b', authenticateToken, (req, res) => {
  const { company_id, period, from_date, to_date } = req.query;
  const db = getDb();

  let fromDate = from_date, toDate = to_date;
  if (period && !from_date) {
    const [month, year] = period.split('-');
    fromDate = `${year}-${month}-01`;
    const lastDay = new Date(parseInt(year), parseInt(month), 0).getDate();
    toDate = `${year}-${month}-${lastDay}`;
  }

  const invoices = db.prepare(`SELECT * FROM sales_invoices WHERE company_id = ? AND invoice_date BETWEEN ? AND ? AND status IN ('posted','paid')`).all(company_id, fromDate, toDate);
  const bills = db.prepare(`SELECT * FROM purchase_bills WHERE company_id = ? AND bill_date BETWEEN ? AND ? AND status IN ('posted','paid')`).all(company_id, fromDate, toDate);
  const creditNotes = db.prepare(`SELECT * FROM credit_notes WHERE company_id = ? AND note_date BETWEEN ? AND ? AND status IN ('posted','paid')`).all(company_id, fromDate, toDate);
  const debitNotes = db.prepare(`SELECT * FROM debit_notes WHERE company_id = ? AND note_date BETWEEN ? AND ? AND status IN ('posted','paid')`).all(company_id, fromDate, toDate);

  const summary = calculateGSTR3BSummary(invoices, bills, creditNotes, debitNotes);

  // Section 3.1 - Outward supplies
  const section31 = {
    a: { desc: 'Outward taxable supplies (other than zero rated, nil rated, exempted)', ...summary.outward_taxable },
    b: { desc: 'Outward taxable supplies (zero rated)', ...summary.outward_zero_rated },
    c: { desc: 'Other outward supplies (nil rated, exempted)', taxable: summary.outward_nil_exempt.taxable },
    d: { desc: 'Inward supplies liable to reverse charge', ...summary.inward_rcm },
    e: { desc: 'Non-GST outward supplies', taxable: 0 }
  };

  // Section 4 - Eligible ITC
  const section4 = {
    a: {
      i: { desc: 'Import of goods', ...summary.itc.import_goods },
      ii: { desc: 'Import of services', ...summary.itc.import_services },
      iii: { desc: 'Inward supplies liable to reverse charge', ...summary.itc.rcm },
      iv: { desc: 'Inward supplies from ISD', igst: 0, cgst: 0, sgst: 0, cess: 0 },
      v: { desc: 'All other ITC', ...summary.itc.others }
    },
    b: { desc: 'ITC reversed', ...summary.itc_reversal },
    c: { desc: 'Net ITC available', ...summary.net_itc }
  };

  // Section 5 - Values exempt from tax
  const section5 = { desc: 'From composition taxable persons, exempt, nil, non-GST inward supplies', inter: 0, intra: 0 };

  // Section 6 - Payment of tax
  const section6 = {
    igst: { tax_payable: summary.tax_payable.igst, paid_itc: 0, paid_cash: summary.tax_payable.igst, interest: 0, late_fee: 0 },
    cgst: { tax_payable: summary.tax_payable.cgst, paid_itc: 0, paid_cash: summary.tax_payable.cgst, interest: 0, late_fee: 0 },
    sgst: { tax_payable: summary.tax_payable.sgst, paid_itc: 0, paid_cash: summary.tax_payable.sgst, interest: 0, late_fee: 0 },
    cess: { tax_payable: summary.tax_payable.cess, paid_itc: 0, paid_cash: summary.tax_payable.cess, interest: 0, late_fee: 0 }
  };

  res.json({
    period: { from: fromDate, to: toDate },
    section_31: section31,
    section_4: section4,
    section_5: section5,
    section_6: section6,
    summary
  });
});

// ─── GSTR-2B (Purchase Register) ────────────────────────────────────────────
router.get('/gstr2b', authenticateToken, (req, res) => {
  const { company_id, from_date, to_date, period } = req.query;
  const db = getDb();

  let fromDate = from_date, toDate = to_date;
  if (period && !from_date) {
    const [month, year] = period.split('-');
    fromDate = `${year}-${month}-01`;
    const lastDay = new Date(parseInt(year), parseInt(month), 0).getDate();
    toDate = `${year}-${month}-${lastDay}`;
  }

  const bills = db.prepare(`
    SELECT pb.*, v.gstin as vendor_gstin_master FROM purchase_bills pb
    LEFT JOIN vendors v ON pb.vendor_id = v.id
    WHERE pb.company_id = ? AND pb.bill_date BETWEEN ? AND ? AND pb.status IN ('posted','paid')
    ORDER BY pb.bill_date
  `).all(company_id, fromDate, toDate);

  const totals = {
    count: bills.length,
    taxable: bills.reduce((s, b) => s + b.taxable_amount, 0),
    igst: bills.reduce((s, b) => s + b.igst_amount, 0),
    cgst: bills.reduce((s, b) => s + b.cgst_amount, 0),
    sgst: bills.reduce((s, b) => s + b.sgst_amount, 0),
    cess: bills.reduce((s, b) => s + b.cess_amount, 0),
    itc_eligible: bills.filter(b => b.itc_eligible).reduce((s, b) => s + b.cgst_amount + b.sgst_amount + b.igst_amount, 0)
  };

  res.json({ period: { from: fromDate, to: toDate }, bills, totals });
});

// ─── TDS ─────────────────────────────────────────────────────────────────────
router.get('/tds', authenticateToken, (req, res) => {
  const { company_id, quarter, from_date, to_date } = req.query;
  const db = getDb();
  let sql = 'SELECT * FROM tds_entries WHERE company_id = ?';
  const params = [company_id];
  if (quarter) { sql += ' AND quarter = ?'; params.push(quarter); }
  if (from_date) { sql += ' AND entry_date >= ?'; params.push(from_date); }
  if (to_date) { sql += ' AND entry_date <= ?'; params.push(to_date); }
  sql += ' ORDER BY entry_date DESC';
  const entries = db.prepare(sql).all(...params);
  const totals = entries.reduce((s, e) => ({ gross: s.gross + e.gross_amount, tds: s.tds + e.net_tds }), { gross: 0, tds: 0 });
  res.json({ entries, totals, sections: TDS_SECTIONS });
});

router.post('/tds', authenticateToken, (req, res) => {
  const db = getDb();
  const { company_id, entry_date, document_type, document_id, deductee_name, deductee_pan, tds_section, nature_of_payment,
    gross_amount, tds_rate, tds_amount, surcharge, education_cess, net_tds, payment_date, challan_number, bsr_code, acknowledgement_number, quarter } = req.body;
  const result = db.prepare(`
    INSERT INTO tds_entries (company_id, entry_date, document_type, document_id, deductee_name, deductee_pan, tds_section,
      nature_of_payment, gross_amount, tds_rate, tds_amount, surcharge, education_cess, net_tds, payment_date, challan_number,
      bsr_code, acknowledgement_number, quarter)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(company_id, entry_date, document_type||null, document_id||null, deductee_name, deductee_pan||null, tds_section, nature_of_payment||null,
    gross_amount, tds_rate, tds_amount || (gross_amount * tds_rate / 100), surcharge || 0, education_cess || 0,
    net_tds || (gross_amount * tds_rate / 100), payment_date||null, challan_number||null, bsr_code||null, acknowledgement_number||null, quarter||null);
  res.json(db.prepare('SELECT * FROM tds_entries WHERE id = ?').get(result.lastInsertRowid));
});

// ─── GST Summary for Dashboard ───────────────────────────────────────────────
router.get('/summary', authenticateToken, (req, res) => {
  const { company_id, from_date, to_date } = req.query;
  const db = getDb();
  const dateFilter = from_date && to_date ? 'AND invoice_date BETWEEN ? AND ?' : '';
  const dateParams = from_date && to_date ? [from_date, to_date] : [];

  const salesGST = db.prepare(`
    SELECT COALESCE(SUM(cgst_amount),0) as cgst, COALESCE(SUM(sgst_amount),0) as sgst,
           COALESCE(SUM(igst_amount),0) as igst, COALESCE(SUM(cess_amount),0) as cess,
           COALESCE(SUM(taxable_amount),0) as taxable
    FROM sales_invoices WHERE company_id = ? AND status IN ('posted','paid') ${dateFilter}
  `).get(company_id, ...dateParams);

  const purchaseGST = db.prepare(`
    SELECT COALESCE(SUM(cgst_amount),0) as cgst, COALESCE(SUM(sgst_amount),0) as sgst,
           COALESCE(SUM(igst_amount),0) as igst, COALESCE(SUM(cess_amount),0) as cess,
           COALESCE(SUM(taxable_amount),0) as taxable
    FROM purchase_bills WHERE company_id = ? AND status IN ('posted','paid') AND itc_eligible = 1 ${from_date && to_date ? 'AND bill_date BETWEEN ? AND ?' : ''}
  `).get(company_id, ...dateParams);

  const netPayable = {
    cgst: Math.max(0, salesGST.cgst - purchaseGST.cgst),
    sgst: Math.max(0, salesGST.sgst - purchaseGST.sgst),
    igst: Math.max(0, salesGST.igst - purchaseGST.igst),
    cess: Math.max(0, salesGST.cess - purchaseGST.cess)
  };

  res.json({
    output_tax: salesGST,
    input_tax_credit: purchaseGST,
    net_payable: netPayable,
    total_payable: netPayable.cgst + netPayable.sgst + netPayable.igst + netPayable.cess
  });
});

// GST Return filing status
router.get('/filing-status', authenticateToken, (req, res) => {
  const { company_id } = req.query;
  const db = getDb();
  const filings = db.prepare('SELECT * FROM gst_return_filings WHERE company_id = ? ORDER BY period DESC LIMIT 24').all(company_id);
  res.json(filings);
});

router.post('/filing-status', authenticateToken, (req, res) => {
  const { company_id, return_type, period, status, filed_date, arn_number, notes } = req.body;
  const db = getDb();
  const existing = db.prepare('SELECT id FROM gst_return_filings WHERE company_id = ? AND return_type = ? AND period = ?').get(company_id, return_type, period);
  if (existing) {
    db.prepare('UPDATE gst_return_filings SET status = ?, filed_date = ?, arn_number = ?, notes = ? WHERE id = ?').run(status, filed_date||null, arn_number||null, notes||null, existing.id);
    return res.json(db.prepare('SELECT * FROM gst_return_filings WHERE id = ?').get(existing.id));
  }
  const result = db.prepare('INSERT INTO gst_return_filings (company_id, return_type, period, status, filed_date, arn_number, notes) VALUES (?, ?, ?, ?, ?, ?, ?)').run(company_id, return_type, period, status, filed_date||null, arn_number||null, notes||null);
  res.json(db.prepare('SELECT * FROM gst_return_filings WHERE id = ?').get(result.lastInsertRowid));
});

module.exports = router;
