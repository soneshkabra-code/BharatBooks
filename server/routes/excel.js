const express = require('express');
const router = express.Router();
const XLSX = require('xlsx');
const { getDb } = require('../db/schema');
const { authenticateToken } = require('../middleware/auth');

function send(res, wb, filename) {
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buf);
}

function dateRange(period, from_date, to_date) {
  let fd = from_date, td = to_date;
  if (period && !from_date) {
    const [month, year] = period.split('-');
    fd = `${year}-${String(month).padStart(2,'0')}-01`;
    const lastDay = new Date(parseInt(year), parseInt(month), 0).getDate();
    td = `${year}-${String(month).padStart(2,'0')}-${String(lastDay).padStart(2,'0')}`;
  }
  if (!fd) fd = `${new Date().getFullYear()}-04-01`;
  if (!td) td = new Date().toISOString().split('T')[0];
  return { fd, td };
}

// ─── GSTR-1 EXCEL (as per gst.gov.in template) ───────────────────────────────
router.get('/gstr1', authenticateToken, (req, res) => {
  const { company_id, period, from_date, to_date } = req.query;
  const { fd, td } = dateRange(period, from_date, to_date);
  const db = getDb();
  const co = db.prepare('SELECT * FROM companies WHERE id=?').get(company_id);
  const invoices = db.prepare(
    `SELECT * FROM sales_invoices WHERE company_id=? AND invoice_date BETWEEN ? AND ? AND status IN ('posted','paid') ORDER BY invoice_date, invoice_number`
  ).all(company_id, fd, td);
  const cns = db.prepare(
    `SELECT * FROM credit_notes WHERE company_id=? AND note_date BETWEEN ? AND ? ORDER BY note_date`
  ).all(company_id, fd, td);

  const wb = XLSX.utils.book_new();

  // B2B — Invoice-wise taxable supplies to registered taxpayers
  const b2bRows = [
    ['GSTIN of Recipient','Receiver Name','Invoice Number','Invoice Date','Invoice Value (₹)',
     'Place of Supply','Reverse Charge','Invoice Type','E-Commerce GSTIN',
     'Rate (%)','Taxable Value (₹)','Integrated Tax (₹)','Central Tax (₹)','State/UT Tax (₹)','CESS (₹)']
  ];
  const b2bLargeRows = [
    ['Place of Supply','Invoice Number','Invoice Date','Invoice Value (₹)',
     'Rate (%)','Taxable Value (₹)','Integrated Tax (₹)','CESS (₹)','E-Commerce GSTIN']
  ];
  for (const inv of invoices) {
    if (inv.customer_gstin) {
      b2bRows.push([
        inv.customer_gstin, inv.customer_name, inv.invoice_number, inv.invoice_date,
        inv.total_amount, inv.place_of_supply || inv.customer_state_code || '',
        inv.reverse_charge ? 'Y' : 'N', 'R', '',
        '', inv.taxable_amount,
        inv.igst_amount || 0, inv.cgst_amount || 0, inv.sgst_amount || 0, inv.cess_amount || 0
      ]);
    } else if (inv.is_inter_state && inv.total_amount >= 250000) {
      b2bLargeRows.push([
        inv.place_of_supply || '', inv.invoice_number, inv.invoice_date, inv.total_amount,
        '', inv.taxable_amount, inv.igst_amount || 0, inv.cess_amount || 0, ''
      ]);
    }
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(b2bRows), 'B2B');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(b2bLargeRows), 'B2CL');

  // B2CS — Small consumer invoices (no GSTIN, intra-state OR inter-state < 2.5L)
  const b2csMap = {};
  for (const inv of invoices) {
    if (inv.customer_gstin || (inv.is_inter_state && inv.total_amount >= 250000)) continue;
    const pos = inv.place_of_supply || inv.customer_state_code || 'Unknown';
    const type = inv.is_inter_state ? 'INTER' : 'INTRA';
    const key = `${type}|${pos}`;
    if (!b2csMap[key]) b2csMap[key] = { type, pos, taxable: 0, igst: 0, cgst: 0, sgst: 0, cess: 0 };
    b2csMap[key].taxable += inv.taxable_amount || 0;
    b2csMap[key].igst   += inv.igst_amount  || 0;
    b2csMap[key].cgst   += inv.cgst_amount  || 0;
    b2csMap[key].sgst   += inv.sgst_amount  || 0;
    b2csMap[key].cess   += inv.cess_amount  || 0;
  }
  const b2csRows = [['Type','Place of Supply','Applicable % of Tax Rate','Rate (%)','Taxable Value (₹)','Integrated Tax (₹)','Central Tax (₹)','State/UT Tax (₹)','CESS (₹)','E-Commerce GSTIN']];
  for (const k of Object.values(b2csMap))
    b2csRows.push([k.type, k.pos, '', '', k.taxable, k.igst, k.cgst, k.sgst, k.cess, '']);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(b2csRows), 'B2CS');

  // CDNR — Credit/Debit notes to registered taxpayers
  const cdnrRows = [
    ['GSTIN of Recipient','Receiver Name','Note/Refund Voucher Number','Note/Refund Voucher Date',
     'Note Type','Place of Supply','Reverse Charge','Note Supply Type','Note Value (₹)',
     'Rate (%)','Taxable Value (₹)','Integrated Tax (₹)','Central Tax (₹)','State/UT Tax (₹)','CESS (₹)']
  ];
  for (const cn of cns) {
    if (!cn.customer_gstin) continue;
    cdnrRows.push([
      cn.customer_gstin, cn.customer_name, cn.note_number, cn.note_date,
      'C', cn.place_of_supply || '', 'N', 'R', cn.total_amount, '',
      cn.taxable_amount, cn.igst_amount || 0, cn.cgst_amount || 0, cn.sgst_amount || 0, cn.cess_amount || 0
    ]);
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(cdnrRows), 'CDNR');

  // CDNUR — Credit/Debit notes to unregistered taxpayers
  const cdnurRows = [
    ['UR Type','Note/Refund Voucher Number','Note/Refund Voucher Date','Note Type',
     'Place of Supply','Note Value (₹)','Rate (%)','Taxable Value (₹)',
     'Integrated Tax (₹)','CESS (₹)']
  ];
  for (const cn of cns) {
    if (cn.customer_gstin) continue;
    cdnurRows.push([
      'B2CL', cn.note_number, cn.note_date, 'C',
      cn.place_of_supply || '', cn.total_amount, '',
      cn.taxable_amount, cn.igst_amount || 0, cn.cess_amount || 0
    ]);
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(cdnurRows), 'CDNUR');

  // EXEMP — Nil rated/Exempt/Non-GST supplies
  const exRows = [
    ['Description','Inter-State Supplies (₹)','Intra-State Supplies (₹)'],
    ['Nil Rated Supplies', 0, 0],
    ['Exempted (other than nil rated/non-GST)', 0, 0],
    ['Non-GST Supplies', 0, 0]
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(exRows), 'EXEMP');

  // DOCS — Document Series
  const docsRows = [
    ['Nature of Document','Sr. No. From','Sr. No. To','Total Number','Cancelled']
  ];
  if (invoices.length > 0) {
    const sorted = [...invoices].sort((a,b) => a.invoice_number.localeCompare(b.invoice_number));
    docsRows.push(['Invoices for Outward Supply', sorted[0].invoice_number, sorted[sorted.length-1].invoice_number, invoices.length, 0]);
  }
  if (cns.length > 0) {
    const sorted = [...cns].sort((a,b) => a.note_number.localeCompare(b.note_number));
    docsRows.push(['Credit Notes', sorted[0].note_number, sorted[sorted.length-1].note_number, cns.length, 0]);
  }
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(docsRows), 'DOCS');

  send(res, wb, `GSTR1_${co?.gstin || 'COMPANY'}_${fd}_${td}.xlsx`);
});

// ─── GSTR-3B EXCEL ────────────────────────────────────────────────────────────
router.get('/gstr3b', authenticateToken, (req, res) => {
  const { company_id, period, from_date, to_date } = req.query;
  const { fd, td } = dateRange(period, from_date, to_date);
  const db = getDb();
  const co = db.prepare('SELECT * FROM companies WHERE id=?').get(company_id);
  const invs = db.prepare(`SELECT * FROM sales_invoices WHERE company_id=? AND invoice_date BETWEEN ? AND ? AND status IN ('posted','paid')`).all(company_id, fd, td);
  const bills = db.prepare(`SELECT * FROM purchase_bills WHERE company_id=? AND bill_date BETWEEN ? AND ? AND status IN ('posted','paid')`).all(company_id, fd, td);

  const sum = (arr, field) => arr.reduce((s, r) => s + (r[field] || 0), 0);

  const out = {
    taxable: sum(invs,'taxable_amount'), igst: sum(invs,'igst_amount'),
    cgst: sum(invs,'cgst_amount'), sgst: sum(invs,'sgst_amount'), cess: sum(invs,'cess_amount')
  };
  const itc = {
    taxable: sum(bills,'taxable_amount'), igst: sum(bills,'igst_amount'),
    cgst: sum(bills,'cgst_amount'), sgst: sum(bills,'sgst_amount'), cess: sum(bills,'cess_amount')
  };

  const netIgst = Math.max(0, out.igst - itc.igst);
  const netCgst = Math.max(0, out.cgst - itc.cgst);
  const netSgst = Math.max(0, out.sgst - itc.sgst);

  const wb = XLSX.utils.book_new();
  const rows = [
    [`FORM GSTR-3B`],
    [`Year: ${td.split('-')[0]}    Tax Period: ${fd} to ${td}`],
    [`GSTIN: ${co?.gstin || ''}    Legal Name: ${co?.legal_name || co?.name || ''}`],
    [],
    ['3.1 DETAILS OF OUTWARD SUPPLIES AND INWARD SUPPLIES LIABLE TO REVERSE CHARGE'],
    ['Nature of Supplies','Total Taxable Value (₹)','Integrated Tax (₹)','Central Tax (₹)','State/UT Tax (₹)','Cess (₹)'],
    ['(a) Outward taxable supplies (other than zero/nil/exempt)', out.taxable, out.igst, out.cgst, out.sgst, out.cess],
    ['(b) Outward taxable supplies (zero rated)', 0, 0, 0, 0, 0],
    ['(c) Other outward supplies (nil rated, exempted)', 0, 0, 0, 0, 0],
    ['(d) Inward supplies (liable to reverse charge)', 0, 0, 0, 0, 0],
    ['(e) Non-GST outward supplies', 0, '', '', '', ''],
    [],
    ['3.2 OF THE SUPPLIES SHOWN IN 3.1(a), DETAILS OF INTER-STATE SUPPLIES'],
    ['Place of Supply (State/UT)','Total Taxable Value (₹)','Amount of Integrated Tax (₹)'],
    ['(Unregistered Persons)', 0, 0],
    ['(Composition Taxable Persons)', 0, 0],
    ['(UIN Holders)', 0, 0],
    [],
    ['4. ELIGIBLE ITC'],
    ['Details','Integrated Tax (₹)','Central Tax (₹)','State/UT Tax (₹)','Cess (₹)'],
    ['(A) ITC Available', '','','',''],
    ['  (1) Import of goods', 0, 0, 0, 0],
    ['  (2) Import of services', 0, 0, 0, 0],
    ['  (3) Inward supplies liable to reverse charge', 0, 0, 0, 0],
    ['  (4) Inward supplies from ISD', 0, 0, 0, 0],
    ['  (5) All other ITC', itc.igst, itc.cgst, itc.sgst, itc.cess],
    ['(B) ITC Reversed', '','','',''],
    ['  (1) As per rules 42 & 43 of CGST Rules', 0, 0, 0, 0],
    ['  (2) Others', 0, 0, 0, 0],
    ['(C) Net ITC Available [(A)-(B)]', itc.igst, itc.cgst, itc.sgst, itc.cess],
    [],
    ['5. VALUES OF EXEMPT, NIL-RATED AND NON-GST INWARD SUPPLIES'],
    ['Nature of Supplies','Inter-State (₹)','Intra-State (₹)'],
    ['From a supplier under composition scheme, exempt and nil rated supply', 0, 0],
    ['Non-GST supply', 0, 0],
    [],
    ['5.1 INTEREST AND LATE FEE PAYABLE'],
    ['Description','Integrated Tax (₹)','Central Tax (₹)','State/UT Tax (₹)','Cess (₹)'],
    ['Interest', 0, 0, 0, 0],
    ['Late Fee', 0, 0, 0, 0],
    [],
    ['NET TAX PAYABLE / REFUNDABLE'],
    ['Tax Head','Tax Payable (₹)','Paid through ITC (₹)','Tax Paid in Cash (₹)'],
    ['Integrated Tax (IGST)', out.igst, itc.igst, netIgst],
    ['Central Tax (CGST)', out.cgst, itc.cgst, netCgst],
    ['State/UT Tax (SGST/UTGST)', out.sgst, itc.sgst, netSgst],
    ['CESS', out.cess, itc.cess, Math.max(0, out.cess - itc.cess)],
    [],
    [`Generated by BharatBooks on ${new Date().toLocaleDateString('en-IN')}`]
  ];

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 55 }, { wch: 22 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(wb, ws, 'GSTR-3B');
  send(res, wb, `GSTR3B_${co?.gstin || 'COMPANY'}_${fd}_${td}.xlsx`);
});

// ─── SALES REGISTER ───────────────────────────────────────────────────────────
router.get('/sales-register', authenticateToken, (req, res) => {
  const { company_id, from_date, to_date } = req.query;
  const { fd, td } = dateRange(null, from_date, to_date);
  const db = getDb();
  const co = db.prepare('SELECT * FROM companies WHERE id=?').get(company_id);
  const rows_data = db.prepare(`SELECT * FROM sales_invoices WHERE company_id=? AND invoice_date BETWEEN ? AND ? ORDER BY invoice_date, invoice_number`).all(company_id, fd, td);

  const wb = XLSX.utils.book_new();
  const header = [[co?.name || ''], [`Sales Register: ${fd} to ${td}   GSTIN: ${co?.gstin || ''}`], [],
    ['Date','Invoice No','Customer Name','GSTIN','Supply Type','Place of Supply','Taxable Amt','CGST','SGST','IGST','CESS','Total Amount','Status']];
  const tot = { taxable:0, cgst:0, sgst:0, igst:0, cess:0, total:0 };
  const dataRows = rows_data.map(r => {
    tot.taxable += r.taxable_amount||0; tot.cgst += r.cgst_amount||0; tot.sgst += r.sgst_amount||0;
    tot.igst += r.igst_amount||0; tot.cess += r.cess_amount||0; tot.total += r.total_amount||0;
    return [r.invoice_date, r.invoice_number, r.customer_name, r.customer_gstin||'', r.supply_type||'', r.place_of_supply||'', r.taxable_amount||0, r.cgst_amount||0, r.sgst_amount||0, r.igst_amount||0, r.cess_amount||0, r.total_amount||0, r.status];
  });
  const rows = [...header, ...dataRows, [], ['','TOTAL','','','','',tot.taxable, tot.cgst, tot.sgst, tot.igst, tot.cess, tot.total, '']];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [12,15,35,18,10,15,16,12,12,12,10,16,10].map(w=>({wch:w}));
  XLSX.utils.book_append_sheet(wb, ws, 'Sales Register');
  send(res, wb, `SalesRegister_${fd}_${td}.xlsx`);
});

// ─── PURCHASE REGISTER ────────────────────────────────────────────────────────
router.get('/purchase-register', authenticateToken, (req, res) => {
  const { company_id, from_date, to_date } = req.query;
  const { fd, td } = dateRange(null, from_date, to_date);
  const db = getDb();
  const co = db.prepare('SELECT * FROM companies WHERE id=?').get(company_id);
  const rows_data = db.prepare(`SELECT * FROM purchase_bills WHERE company_id=? AND bill_date BETWEEN ? AND ? ORDER BY bill_date, bill_number`).all(company_id, fd, td);

  const wb = XLSX.utils.book_new();
  const header = [[co?.name || ''], [`Purchase Register: ${fd} to ${td}   GSTIN: ${co?.gstin || ''}`], [],
    ['Date','Bill No','Vendor Name','Vendor GSTIN','Place of Supply','Taxable Amt','CGST','SGST','IGST','CESS','Total Amount','ITC Eligible','Status']];
  const tot = { taxable:0, cgst:0, sgst:0, igst:0, cess:0, total:0 };
  const dataRows = rows_data.map(r => {
    tot.taxable += r.taxable_amount||0; tot.cgst += r.cgst_amount||0; tot.sgst += r.sgst_amount||0;
    tot.igst += r.igst_amount||0; tot.cess += r.cess_amount||0; tot.total += r.total_amount||0;
    return [r.bill_date, r.bill_number, r.vendor_name, r.vendor_gstin||'', r.place_of_supply||'', r.taxable_amount||0, r.cgst_amount||0, r.sgst_amount||0, r.igst_amount||0, r.cess_amount||0, r.total_amount||0, r.itc_eligible?'Yes':'No', r.status];
  });
  const rows = [...header, ...dataRows, [], ['','TOTAL','','','',tot.taxable, tot.cgst, tot.sgst, tot.igst, tot.cess, tot.total,'','']];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Purchase Register');
  send(res, wb, `PurchaseRegister_${fd}_${td}.xlsx`);
});

// ─── DAY BOOK EXCEL ───────────────────────────────────────────────────────────
router.get('/day-book', authenticateToken, (req, res) => {
  const { company_id, from_date, to_date } = req.query;
  const { fd, td } = dateRange(null, from_date, to_date);
  const db = getDb();
  const co = db.prepare('SELECT * FROM companies WHERE id=?').get(company_id);

  const sales    = db.prepare(`SELECT invoice_date as date, invoice_number as no, 'Sales Invoice' as type, customer_name as party, total_amount as amount, status FROM sales_invoices WHERE company_id=? AND invoice_date BETWEEN ? AND ? ORDER BY invoice_date`).all(company_id, fd, td);
  const purchases= db.prepare(`SELECT bill_date as date, bill_number as no, 'Purchase Bill' as type, vendor_name as party, total_amount as amount, status FROM purchase_bills WHERE company_id=? AND bill_date BETWEEN ? AND ? ORDER BY bill_date`).all(company_id, fd, td);
  const expenses = db.prepare(`SELECT expense_date as date, COALESCE(reference,'EXP-'||id) as no, 'Expense' as type, COALESCE(party_name,description,'') as party, total_amount as amount, status FROM expenses WHERE company_id=? AND expense_date BETWEEN ? AND ? ORDER BY expense_date`).all(company_id, fd, td);
  const income   = db.prepare(`SELECT income_date as date, COALESCE(reference,'INC-'||id) as no, 'Other Income' as type, COALESCE(party_name,description,'') as party, total_amount as amount, status FROM income WHERE company_id=? AND income_date BETWEEN ? AND ? ORDER BY income_date`).all(company_id, fd, td);
  const vouchers = db.prepare(`SELECT payment_date as date, payment_number as no, payment_type as type, COALESCE(party_name,'') as party, amount, status FROM payments WHERE company_id=? AND payment_date BETWEEN ? AND ? ORDER BY payment_date`).all(company_id, fd, td);
  const journals = db.prepare(`SELECT entry_date as date, entry_number as no, COALESCE(entry_type,'Journal') as type, COALESCE(narration,'') as party, total_debit as amount, status FROM journal_entries WHERE company_id=? AND entry_date BETWEEN ? AND ? ORDER BY entry_date`).all(company_id, fd, td);

  const all = [...sales, ...purchases, ...expenses, ...income, ...vouchers, ...journals].sort((a, b) => a.date.localeCompare(b.date));

  const wb = XLSX.utils.book_new();
  const rows = [
    [co?.name || ''], [`Day Book: ${fd} to ${td}   GSTIN: ${co?.gstin || ''}`],
    [],
    ['Date','Voucher No','Type','Party / Description','Amount (₹)','Status'],
    ...all.map(r => [r.date, r.no, r.type, r.party, r.amount || 0, r.status || '']),
    [],
    ['','','','TOTAL', all.reduce((s,r) => s + (r.amount||0), 0), '']
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [12,15,18,40,16,10].map(w=>({wch:w}));
  XLSX.utils.book_append_sheet(wb, ws, 'Day Book');
  send(res, wb, `DayBook_${fd}_${td}.xlsx`);
});

// ─── TRIAL BALANCE EXCEL ──────────────────────────────────────────────────────
router.get('/trial-balance', authenticateToken, (req, res) => {
  const { company_id, as_of_date } = req.query;
  const date = as_of_date || new Date().toISOString().split('T')[0];
  const db = getDb();
  const co = db.prepare('SELECT * FROM companies WHERE id=?').get(company_id);
  const accounts = db.prepare('SELECT * FROM accounts WHERE company_id=? ORDER BY type, code').all(company_id);

  const wb = XLSX.utils.book_new();
  const rows = [
    [co?.name || ''], [`Trial Balance as on ${date}   GSTIN: ${co?.gstin || ''}`],
    [],
    ['Account Code','Account Name','Account Type','Debit (Dr) ₹','Credit (Cr) ₹']
  ];

  let totDr = 0, totCr = 0;
  for (const acc of accounts) {
    const dr = db.prepare(`SELECT COALESCE(SUM(jel.debit),0) as amt FROM journal_entry_lines jel JOIN journal_entries je ON jel.entry_id=je.id WHERE jel.account_id=? AND je.company_id=? AND je.entry_date<=?`).get(acc.id, company_id, date).amt;
    const cr = db.prepare(`SELECT COALESCE(SUM(jel.credit),0) as amt FROM journal_entry_lines jel JOIN journal_entries je ON jel.entry_id=je.id WHERE jel.account_id=? AND je.company_id=? AND je.entry_date<=?`).get(acc.id, company_id, date).amt;
    const netDr = (acc.opening_balance || 0) + dr;
    if (netDr === 0 && cr === 0) continue;
    rows.push([acc.code || '', acc.name, acc.type, netDr || '', cr || '']);
    totDr += netDr; totCr += cr;
  }
  rows.push([], ['', 'GRAND TOTAL', '', totDr, totCr]);
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [12,35,14,18,18].map(w=>({wch:w}));
  XLSX.utils.book_append_sheet(wb, ws, 'Trial Balance');
  send(res, wb, `TrialBalance_${date}.xlsx`);
});

// ─── LEDGER EXCEL ─────────────────────────────────────────────────────────────
router.get('/ledger', authenticateToken, (req, res) => {
  const { company_id, account_id, from_date, to_date } = req.query;
  if (!account_id) return res.status(400).json({ error: 'account_id required' });
  const { fd, td } = dateRange(null, from_date, to_date);
  const db = getDb();
  const co  = db.prepare('SELECT * FROM companies WHERE id=?').get(company_id);
  const acc = db.prepare('SELECT * FROM accounts WHERE id=?').get(account_id);
  if (!acc) return res.status(404).json({ error: 'Account not found' });

  const lines = db.prepare(`
    SELECT je.entry_date, je.entry_number, je.narration, jel.debit, jel.credit, jel.narration as ln
    FROM journal_entry_lines jel JOIN journal_entries je ON jel.entry_id=je.id
    WHERE jel.account_id=? AND je.company_id=? AND je.entry_date BETWEEN ? AND ?
    ORDER BY je.entry_date, je.id
  `).all(account_id, company_id, fd, td);

  let balance = acc.opening_balance || 0;
  const wb = XLSX.utils.book_new();
  const rows = [
    [co?.name || ''], [`Ledger: ${acc.name}   Period: ${fd} to ${td}`], [],
    ['Date','Voucher No','Particulars','Debit (Dr) ₹','Credit (Cr) ₹','Balance ₹'],
    ['', '', 'Opening Balance', balance > 0 ? balance : '', balance < 0 ? Math.abs(balance) : '', balance]
  ];
  for (const l of lines) {
    balance += (l.debit||0) - (l.credit||0);
    rows.push([l.entry_date, l.entry_number, l.narration || l.ln || '', l.debit||'', l.credit||'', balance]);
  }
  rows.push([], ['', '', 'Closing Balance', '', '', balance]);
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [12,15,40,16,16,18].map(w=>({wch:w}));
  XLSX.utils.book_append_sheet(wb, ws, 'Ledger');
  send(res, wb, `Ledger_${acc.name.replace(/\s+/g,'_')}_${fd}_${td}.xlsx`);
});

module.exports = router;
