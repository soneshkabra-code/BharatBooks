const express = require('express');
const router = express.Router();
const { getDb } = require('../db/schema');
const { authenticateToken } = require('../middleware/auth');

// ─── PROFIT & LOSS ───────────────────────────────────────────────────────────
router.get('/profit-loss', authenticateToken, (req, res) => {
  const { company_id, from_date, to_date } = req.query;
  const db = getDb();

  const salesRevenue = db.prepare(`SELECT COALESCE(SUM(taxable_amount),0) as amount FROM sales_invoices WHERE company_id = ? AND invoice_date BETWEEN ? AND ? AND status IN ('posted','paid','cancelled') AND status != 'cancelled'`).get(company_id, from_date, to_date);
  const creditNotes = db.prepare(`SELECT COALESCE(SUM(taxable_amount),0) as amount FROM credit_notes WHERE company_id = ? AND note_date BETWEEN ? AND ? AND status IN ('posted','paid')`).get(company_id, from_date, to_date);
  const purchases = db.prepare(`SELECT COALESCE(SUM(taxable_amount),0) as amount FROM purchase_bills WHERE company_id = ? AND bill_date BETWEEN ? AND ? AND status IN ('posted','paid')`).get(company_id, from_date, to_date);
  const debitNotes = db.prepare(`SELECT COALESCE(SUM(taxable_amount),0) as amount FROM debit_notes WHERE company_id = ? AND note_date BETWEEN ? AND ? AND status IN ('posted','paid')`).get(company_id, from_date, to_date);

  const grossRevenue = salesRevenue.amount - creditNotes.amount;
  const cogs = purchases.amount - debitNotes.amount;
  const grossProfit = grossRevenue - cogs;

  // Expenses by category from purchase bills
  const expensesByCategory = db.prepare(`
    SELECT v.name as vendor_name, SUM(pb.taxable_amount) as amount
    FROM purchase_bills pb
    LEFT JOIN vendors v ON pb.vendor_id = v.id
    WHERE pb.company_id = ? AND pb.bill_date BETWEEN ? AND ? AND pb.status IN ('posted','paid')
    GROUP BY pb.vendor_id
    ORDER BY amount DESC
  `).all(company_id, from_date, to_date);

  // Monthly revenue trend
  const monthlyRevenue = db.prepare(`
    SELECT strftime('%Y-%m', invoice_date) as month,
           COALESCE(SUM(taxable_amount), 0) as sales,
           COALESCE(SUM(cgst_amount + sgst_amount + igst_amount), 0) as gst
    FROM sales_invoices
    WHERE company_id = ? AND invoice_date BETWEEN ? AND ? AND status IN ('posted','paid')
    GROUP BY strftime('%Y-%m', invoice_date)
    ORDER BY month
  `).all(company_id, from_date, to_date);

  const monthlyPurchase = db.prepare(`
    SELECT strftime('%Y-%m', bill_date) as month,
           COALESCE(SUM(taxable_amount), 0) as purchases
    FROM purchase_bills
    WHERE company_id = ? AND bill_date BETWEEN ? AND ? AND status IN ('posted','paid')
    GROUP BY strftime('%Y-%m', bill_date)
    ORDER BY month
  `).all(company_id, from_date, to_date);

  // GST from sales
  const gstCollected = db.prepare(`SELECT COALESCE(SUM(cgst_amount),0) as cgst, COALESCE(SUM(sgst_amount),0) as sgst, COALESCE(SUM(igst_amount),0) as igst FROM sales_invoices WHERE company_id = ? AND invoice_date BETWEEN ? AND ? AND status IN ('posted','paid')`).get(company_id, from_date, to_date);
  const itcAvailable = db.prepare(`SELECT COALESCE(SUM(cgst_amount),0) as cgst, COALESCE(SUM(sgst_amount),0) as sgst, COALESCE(SUM(igst_amount),0) as igst FROM purchase_bills WHERE company_id = ? AND bill_date BETWEEN ? AND ? AND itc_eligible = 1 AND status IN ('posted','paid')`).get(company_id, from_date, to_date);

  res.json({
    period: { from: from_date, to: to_date },
    income: {
      gross_sales: grossRevenue,
      sales_revenue: salesRevenue.amount,
      credit_notes: creditNotes.amount,
      total_income: grossRevenue
    },
    cost_of_goods: {
      purchases: cogs,
      gross_profit: grossProfit,
      gross_profit_pct: grossRevenue > 0 ? ((grossProfit / grossRevenue) * 100).toFixed(2) : 0
    },
    gst: {
      collected: gstCollected,
      itc: itcAvailable,
      net_payable: {
        cgst: Math.max(0, gstCollected.cgst - itcAvailable.cgst),
        sgst: Math.max(0, gstCollected.sgst - itcAvailable.sgst),
        igst: Math.max(0, gstCollected.igst - itcAvailable.igst)
      }
    },
    net_profit: grossProfit,
    monthly_revenue: monthlyRevenue,
    monthly_purchase: monthlyPurchase,
    expense_breakdown: expensesByCategory
  });
});

// ─── BALANCE SHEET ──────────────────────────────────────────────────────────
router.get('/balance-sheet', authenticateToken, (req, res) => {
  const { company_id, as_of_date } = req.query;
  const db = getDb();
  const date = as_of_date || new Date().toISOString().split('T')[0];

  const receivables = db.prepare(`SELECT COALESCE(SUM(balance_due),0) as amount FROM sales_invoices WHERE company_id = ? AND status IN ('posted','overdue') AND invoice_date <= ?`).get(company_id, date);
  const payables = db.prepare(`SELECT COALESCE(SUM(balance_due),0) as amount FROM purchase_bills WHERE company_id = ? AND status IN ('posted','overdue') AND bill_date <= ?`).get(company_id, date);
  const totalSales = db.prepare(`SELECT COALESCE(SUM(taxable_amount),0) as amount FROM sales_invoices WHERE company_id = ? AND invoice_date <= ? AND status IN ('posted','paid')`).get(company_id, date);
  const totalPurchases = db.prepare(`SELECT COALESCE(SUM(taxable_amount),0) as amount FROM purchase_bills WHERE company_id = ? AND bill_date <= ? AND status IN ('posted','paid')`).get(company_id, date);
  const bankBalance = db.prepare(`
    SELECT COALESCE(SUM(ba.opening_balance) + COALESCE(SUM(bt.credit) - SUM(bt.debit), 0), 0) as balance
    FROM bank_accounts ba
    LEFT JOIN bank_transactions bt ON ba.id = bt.bank_account_id AND bt.transaction_date <= ?
    WHERE ba.company_id = ? AND ba.is_active = 1
  `).get(date, company_id);

  const gstITC = db.prepare(`SELECT COALESCE(SUM(cgst_amount + sgst_amount + igst_amount),0) as amount FROM purchase_bills WHERE company_id = ? AND bill_date <= ? AND itc_eligible = 1 AND status IN ('posted','paid')`).get(company_id, date);
  const gstOutput = db.prepare(`SELECT COALESCE(SUM(cgst_amount + sgst_amount + igst_amount),0) as amount FROM sales_invoices WHERE company_id = ? AND invoice_date <= ? AND status IN ('posted','paid')`).get(company_id, date);

  const netProfit = totalSales.amount - totalPurchases.amount;

  res.json({
    as_of: date,
    assets: {
      current: {
        cash_and_bank: bankBalance.balance || 0,
        accounts_receivable: receivables.amount,
        gst_itc: gstITC.amount,
        total: (bankBalance.balance || 0) + receivables.amount + gstITC.amount
      },
      total_assets: (bankBalance.balance || 0) + receivables.amount + gstITC.amount
    },
    liabilities: {
      current: {
        accounts_payable: payables.amount,
        gst_payable: Math.max(0, gstOutput.amount - gstITC.amount),
        total: payables.amount + Math.max(0, gstOutput.amount - gstITC.amount)
      },
      total_liabilities: payables.amount + Math.max(0, gstOutput.amount - gstITC.amount)
    },
    equity: {
      retained_earnings: netProfit,
      total_equity: netProfit
    }
  });
});

// ─── OUTSTANDING RECEIVABLES ─────────────────────────────────────────────────
router.get('/outstanding-receivables', authenticateToken, (req, res) => {
  const { company_id, as_of_date } = req.query;
  const db = getDb();
  const date = as_of_date || new Date().toISOString().split('T')[0];
  const invoices = db.prepare(`
    SELECT si.*, c.name as customer_display, c.phone as customer_phone,
      CAST(julianday(?) - julianday(si.due_date) AS INTEGER) as overdue_days
    FROM sales_invoices si
    LEFT JOIN customers c ON si.customer_id = c.id
    WHERE si.company_id = ? AND si.balance_due > 0 AND si.status IN ('posted','overdue')
    ORDER BY si.due_date ASC
  `).all(date, company_id);

  // Aging buckets
  const aging = { current: 0, upto_30: 0, upto_60: 0, upto_90: 0, above_90: 0 };
  invoices.forEach(inv => {
    const days = inv.overdue_days;
    if (days <= 0) aging.current += inv.balance_due;
    else if (days <= 30) aging.upto_30 += inv.balance_due;
    else if (days <= 60) aging.upto_60 += inv.balance_due;
    else if (days <= 90) aging.upto_90 += inv.balance_due;
    else aging.above_90 += inv.balance_due;
  });

  res.json({ invoices, aging, total: invoices.reduce((s, i) => s + i.balance_due, 0) });
});

// ─── OUTSTANDING PAYABLES ────────────────────────────────────────────────────
router.get('/outstanding-payables', authenticateToken, (req, res) => {
  const { company_id, as_of_date } = req.query;
  const db = getDb();
  const date = as_of_date || new Date().toISOString().split('T')[0];
  const bills = db.prepare(`
    SELECT pb.*, v.name as vendor_display, v.phone as vendor_phone,
      CAST(julianday(?) - julianday(pb.due_date) AS INTEGER) as overdue_days
    FROM purchase_bills pb
    LEFT JOIN vendors v ON pb.vendor_id = v.id
    WHERE pb.company_id = ? AND pb.balance_due > 0 AND pb.status IN ('posted','overdue')
    ORDER BY pb.due_date ASC
  `).all(date, company_id);

  const aging = { current: 0, upto_30: 0, upto_60: 0, upto_90: 0, above_90: 0 };
  bills.forEach(bill => {
    const days = bill.overdue_days;
    if (days <= 0) aging.current += bill.balance_due;
    else if (days <= 30) aging.upto_30 += bill.balance_due;
    else if (days <= 60) aging.upto_60 += bill.balance_due;
    else if (days <= 90) aging.upto_90 += bill.balance_due;
    else aging.above_90 += bill.balance_due;
  });

  res.json({ bills, aging, total: bills.reduce((s, b) => s + b.balance_due, 0) });
});

// ─── TRIAL BALANCE (simplified) ──────────────────────────────────────────────
router.get('/trial-balance', authenticateToken, (req, res) => {
  const { company_id, as_of_date } = req.query;
  const db = getDb();
  const date = as_of_date || new Date().toISOString().split('T')[0];

  const accounts = db.prepare('SELECT * FROM accounts WHERE company_id = ? ORDER BY code').all(company_id);
  const totalSales = db.prepare(`SELECT COALESCE(SUM(taxable_amount),0) as amount FROM sales_invoices WHERE company_id = ? AND invoice_date <= ? AND status IN ('posted','paid')`).get(company_id, date);
  const totalPurchases = db.prepare(`SELECT COALESCE(SUM(taxable_amount),0) as amount FROM purchase_bills WHERE company_id = ? AND bill_date <= ? AND status IN ('posted','paid')`).get(company_id, date);
  const receivables = db.prepare(`SELECT COALESCE(SUM(balance_due),0) as amount FROM sales_invoices WHERE company_id = ? AND status IN ('posted','overdue') AND invoice_date <= ?`).get(company_id, date);
  const payables = db.prepare(`SELECT COALESCE(SUM(balance_due),0) as amount FROM purchase_bills WHERE company_id = ? AND status IN ('posted','overdue') AND bill_date <= ?`).get(company_id, date);
  const bankBalance = db.prepare(`SELECT COALESCE(SUM(opening_balance),0) as balance FROM bank_accounts WHERE company_id = ? AND is_active = 1`).get(company_id);
  const bankTxns = db.prepare(`SELECT COALESCE(SUM(credit),0) - COALESCE(SUM(debit),0) as net FROM bank_transactions WHERE company_id = ? AND transaction_date <= ?`).get(company_id, date);

  const trialBalance = [
    { account: 'Cash & Bank', debit: (bankBalance.balance + (bankTxns.net || 0)), credit: 0 },
    { account: 'Accounts Receivable', debit: receivables.amount, credit: 0 },
    { account: 'Sales Revenue', debit: 0, credit: totalSales.amount },
    { account: 'Cost of Goods Sold / Purchases', debit: totalPurchases.amount, credit: 0 },
    { account: 'Accounts Payable', debit: 0, credit: payables.amount },
  ];

  const totalDebit = trialBalance.reduce((s, row) => s + row.debit, 0);
  const totalCredit = trialBalance.reduce((s, row) => s + row.credit, 0);

  res.json({ accounts: trialBalance, total_debit: totalDebit, total_credit: totalCredit, as_of: date });
});

// ─── SALES REGISTER ─────────────────────────────────────────────────────────
router.get('/sales-register', authenticateToken, (req, res) => {
  const { company_id, from_date, to_date } = req.query;
  const db = getDb();
  const invoices = db.prepare(`
    SELECT si.id, si.invoice_number, si.invoice_date, si.customer_name,
           si.taxable_amount, si.cgst_amount, si.sgst_amount, si.igst_amount,
           si.total_amount, si.status,
           c.gstin as customer_gstin
    FROM sales_invoices si
    LEFT JOIN customers c ON si.customer_id = c.id
    WHERE si.company_id = ?
      AND si.status != 'cancelled'
      ${from_date ? "AND si.invoice_date >= '" + from_date + "'" : ''}
      ${to_date ? "AND si.invoice_date <= '" + to_date + "'" : ''}
    ORDER BY si.invoice_date ASC, si.id ASC
  `).all(company_id);
  res.json(invoices);
});

// ─── PURCHASE REGISTER ──────────────────────────────────────────────────────
router.get('/purchase-register', authenticateToken, (req, res) => {
  const { company_id, from_date, to_date } = req.query;
  const db = getDb();
  const bills = db.prepare(`
    SELECT pb.id, pb.bill_number, pb.bill_date, pb.vendor_name,
           pb.taxable_amount, pb.cgst_amount, pb.sgst_amount, pb.igst_amount,
           pb.total_amount, pb.status,
           v.gstin as vendor_gstin
    FROM purchase_bills pb
    LEFT JOIN vendors v ON pb.vendor_id = v.id
    WHERE pb.company_id = ?
      AND pb.status != 'cancelled'
      ${from_date ? "AND pb.bill_date >= '" + from_date + "'" : ''}
      ${to_date ? "AND pb.bill_date <= '" + to_date + "'" : ''}
    ORDER BY pb.bill_date ASC, pb.id ASC
  `).all(company_id);
  res.json(bills);
});

// ─── CUSTOMER LEDGER ────────────────────────────────────────────────────────
router.get('/customer-ledger', authenticateToken, (req, res) => {
  const { company_id, customer_id, from_date, to_date } = req.query;
  const db = getDb();

  // Sales invoices for this customer
  let invSql = `SELECT 'Sales Invoice' as type, invoice_number as number, invoice_date as date, total_amount as debit, 0 as credit, status FROM sales_invoices WHERE company_id = ? AND customer_id = ? AND status != 'cancelled'`;
  const invParams = [company_id, customer_id];
  if (from_date) { invSql += ' AND invoice_date >= ?'; invParams.push(from_date); }
  if (to_date)   { invSql += ' AND invoice_date <= ?'; invParams.push(to_date); }

  // Receipt vouchers for this customer (matched by party_id or party_name via customer lookup)
  const customer = db.prepare('SELECT name FROM customers WHERE id = ?').get(customer_id);
  let rcptSql = `SELECT 'Receipt' as type, payment_number as number, payment_date as date, 0 as debit, amount as credit, status FROM payments WHERE company_id = ? AND payment_type = 'receipt' AND (party_id = ? OR party_name = ?)`;
  const rcptParams = [company_id, customer_id, customer?.name || ''];
  if (from_date) { rcptSql += ' AND payment_date >= ?'; rcptParams.push(from_date); }
  if (to_date)   { rcptSql += ' AND payment_date <= ?'; rcptParams.push(to_date); }

  // Credit notes
  let cnSql = `SELECT 'Credit Note' as type, note_number as number, note_date as date, 0 as debit, total_amount as credit, status FROM credit_notes WHERE company_id = ? AND customer_id = ?`;
  const cnParams = [company_id, customer_id];
  if (from_date) { cnSql += ' AND note_date >= ?'; cnParams.push(from_date); }
  if (to_date)   { cnSql += ' AND note_date <= ?'; cnParams.push(to_date); }

  const invoices = db.prepare(invSql).all(...invParams);
  const receipts = db.prepare(rcptSql).all(...rcptParams);
  const creditNotes = db.prepare(cnSql).all(...cnParams);

  // Combine and sort by date
  const all = [...invoices, ...receipts, ...creditNotes].sort((a, b) => a.date.localeCompare(b.date));

  // Compute running balance (Dr = invoices, Cr = receipts/credit notes)
  let balance = 0;
  const ledger = all.map(row => {
    balance += (row.debit || 0) - (row.credit || 0);
    return { ...row, balance };
  });

  res.json(ledger);
});

// ─── VENDOR LEDGER ──────────────────────────────────────────────────────────
router.get('/vendor-ledger', authenticateToken, (req, res) => {
  const { company_id, vendor_id, from_date, to_date } = req.query;
  const db = getDb();

  // Purchase bills for this vendor
  let billSql = `SELECT 'Purchase Bill' as type, bill_number as number, bill_date as date, 0 as debit, total_amount as credit, status FROM purchase_bills WHERE company_id = ? AND vendor_id = ? AND status != 'cancelled'`;
  const billParams = [company_id, vendor_id];
  if (from_date) { billSql += ' AND bill_date >= ?'; billParams.push(from_date); }
  if (to_date)   { billSql += ' AND bill_date <= ?'; billParams.push(to_date); }

  // Payment vouchers for this vendor
  const vendor = db.prepare('SELECT name FROM vendors WHERE id = ?').get(vendor_id);
  let pmtSql = `SELECT 'Payment' as type, payment_number as number, payment_date as date, amount as debit, 0 as credit, status FROM payments WHERE company_id = ? AND payment_type = 'payment' AND (party_id = ? OR party_name = ?)`;
  const pmtParams = [company_id, vendor_id, vendor?.name || ''];
  if (from_date) { pmtSql += ' AND payment_date >= ?'; pmtParams.push(from_date); }
  if (to_date)   { pmtSql += ' AND payment_date <= ?'; pmtParams.push(to_date); }

  const bills = db.prepare(billSql).all(...billParams);
  const payments = db.prepare(pmtSql).all(...pmtParams);

  // Combine and sort by date
  const all = [...bills, ...payments].sort((a, b) => a.date.localeCompare(b.date));

  // Compute running balance (Cr = bills, Dr = payments)
  let balance = 0;
  const ledger = all.map(row => {
    balance += (row.credit || 0) - (row.debit || 0);
    return { ...row, balance };
  });

  res.json(ledger);
});

// ─── DASHBOARD SUMMARY ───────────────────────────────────────────────────────
router.get('/dashboard', authenticateToken, (req, res) => {
  const { company_id } = req.query;
  const db = getDb();
  const now = new Date();
  const thisMonthStart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  const today = now.toISOString().split('T')[0];
  const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString().split('T')[0];
  const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0).toISOString().split('T')[0];

  // This month stats
  const thisMonthSales = db.prepare(`SELECT COALESCE(SUM(total_amount),0) as amount, COUNT(*) as count FROM sales_invoices WHERE company_id = ? AND invoice_date BETWEEN ? AND ? AND status != 'cancelled'`).get(company_id, thisMonthStart, today);
  const thisMonthPurchases = db.prepare(`SELECT COALESCE(SUM(total_amount),0) as amount FROM purchase_bills WHERE company_id = ? AND bill_date BETWEEN ? AND ? AND status != 'cancelled'`).get(company_id, thisMonthStart, today);
  const outstanding = db.prepare(`SELECT COALESCE(SUM(balance_due),0) as amount, COUNT(*) as count FROM sales_invoices WHERE company_id = ? AND balance_due > 0 AND status IN ('posted','overdue')`).get(company_id);
  const overdue = db.prepare(`SELECT COALESCE(SUM(balance_due),0) as amount, COUNT(*) as count FROM sales_invoices WHERE company_id = ? AND balance_due > 0 AND due_date < ? AND status IN ('posted','overdue')`).get(company_id, today);
  const payables = db.prepare(`SELECT COALESCE(SUM(balance_due),0) as amount FROM purchase_bills WHERE company_id = ? AND balance_due > 0 AND status IN ('posted','overdue')`).get(company_id);

  // GST liability
  const gstLiability = db.prepare(`SELECT COALESCE(SUM(cgst_amount),0) as cgst, COALESCE(SUM(sgst_amount),0) as sgst, COALESCE(SUM(igst_amount),0) as igst FROM sales_invoices WHERE company_id = ? AND invoice_date BETWEEN ? AND ? AND status IN ('posted','paid')`).get(company_id, thisMonthStart, today);
  const gstITC = db.prepare(`SELECT COALESCE(SUM(cgst_amount),0) as cgst, COALESCE(SUM(sgst_amount),0) as sgst, COALESCE(SUM(igst_amount),0) as igst FROM purchase_bills WHERE company_id = ? AND bill_date BETWEEN ? AND ? AND itc_eligible = 1 AND status IN ('posted','paid')`).get(company_id, thisMonthStart, today);

  // Bank balance
  const bankBalance = db.prepare(`
    SELECT COALESCE(SUM(ba.opening_balance), 0) + COALESCE((SELECT SUM(credit) - SUM(debit) FROM bank_transactions WHERE company_id = ?), 0) as balance
    FROM bank_accounts ba WHERE ba.company_id = ? AND ba.is_active = 1
  `).get(company_id, company_id);

  // Monthly trend (last 6 months)
  const monthlyTrend = db.prepare(`
    SELECT strftime('%Y-%m', invoice_date) as month,
           COALESCE(SUM(total_amount), 0) as sales
    FROM sales_invoices WHERE company_id = ? AND invoice_date >= date('now', '-6 months') AND status != 'cancelled'
    GROUP BY strftime('%Y-%m', invoice_date)
    ORDER BY month
  `).all(company_id);

  // Top 5 customers by revenue
  const topCustomers = db.prepare(`
    SELECT customer_name, COALESCE(SUM(total_amount), 0) as total_revenue, COUNT(*) as invoice_count
    FROM sales_invoices WHERE company_id = ? AND status != 'cancelled'
    GROUP BY customer_name ORDER BY total_revenue DESC LIMIT 5
  `).all(company_id);

  // Recent invoices
  const recentInvoices = db.prepare(`SELECT * FROM sales_invoices WHERE company_id = ? ORDER BY id DESC LIMIT 5`).all(company_id);

  res.json({
    stats: {
      this_month_sales: thisMonthSales,
      this_month_purchases: thisMonthPurchases,
      outstanding_receivables: outstanding,
      overdue_receivables: overdue,
      outstanding_payables: payables,
      bank_balance: bankBalance.balance || 0,
      gst_payable: {
        cgst: Math.max(0, gstLiability.cgst - gstITC.cgst),
        sgst: Math.max(0, gstLiability.sgst - gstITC.sgst),
        igst: Math.max(0, gstLiability.igst - gstITC.igst),
        total: Math.max(0, (gstLiability.cgst + gstLiability.sgst + gstLiability.igst) - (gstITC.cgst + gstITC.sgst + gstITC.igst))
      }
    },
    monthly_trend: monthlyTrend,
    top_customers: topCustomers,
    recent_invoices: recentInvoices
  });
});

module.exports = router;
