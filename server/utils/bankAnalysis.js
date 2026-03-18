// Bank Statement Analysis & Auto-categorization

const xlsx = require('xlsx');
const csv = require('csv-parser');
const fs = require('fs');
const path = require('path');

// Transaction categories and keywords for auto-categorization
const CATEGORY_RULES = [
  // Income
  { category: 'Sales Receipt', keywords: ['sale', 'invoice', 'payment received', 'receipt', 'neft cr', 'imps cr', 'upi cr'] },
  { category: 'Interest Income', keywords: ['interest credit', 'int cr', 'interest earned', 'fd interest', 'savings interest'] },
  // Expenses
  { category: 'Salary', keywords: ['salary', 'sal cr', 'payroll', 'wages', 'remuneration'] },
  { category: 'Rent', keywords: ['rent', 'lease', 'maintenance'] },
  { category: 'Electricity', keywords: ['electricity', 'electric', 'bescom', 'mseb', 'tata power', 'adani electric', 'wesco'] },
  { category: 'Telephone / Internet', keywords: ['airtel', 'jio', 'vodafone', 'bsnl', 'act fiber', 'telephone', 'broadband', 'mobile recharge'] },
  { category: 'Bank Charges', keywords: ['bank charges', 'service charge', 'annual fee', 'processing fee', 'gsm charge', 'demat', 'locker fee'] },
  { category: 'GST Payment', keywords: ['gst', 'gstin', 'cbic', 'tax payment'] },
  { category: 'TDS Payment', keywords: ['tds', 'income tax', 'nsdl', 'oltas', 'self assessment', 'advance tax'] },
  { category: 'Professional Fees', keywords: ['ca fee', 'consultancy', 'professional', 'legal', 'audit', 'advisory'] },
  { category: 'Insurance', keywords: ['insurance', 'lic', 'premium', 'policy', 'icici prudential', 'hdfc life', 'max life'] },
  { category: 'Vendor Payment', keywords: ['vendor', 'supplier', 'purchase', 'material'] },
  { category: 'Fuel', keywords: ['petrol', 'diesel', 'fuel', 'hp petroleum', 'indian oil', 'bharat petroleum'] },
  { category: 'Travel', keywords: ['travel', 'ticket', 'railway', 'irctc', 'airline', 'indigo', 'air india', 'spicejet', 'bus ticket'] },
  { category: 'Food & Entertainment', keywords: ['restaurant', 'hotel', 'food', 'zomato', 'swiggy', 'cafe'] },
  { category: 'EMI / Loan', keywords: ['emi', 'loan', 'installment', 'home loan', 'car loan', 'equated monthly'] },
  { category: 'Dividend', keywords: ['dividend', 'div cr'] },
  { category: 'Investment', keywords: ['mutual fund', 'sip', 'stock', 'shares', 'equity', 'demat', 'nse', 'bse', 'zerodha', 'groww'] },
  { category: 'Cash Withdrawal', keywords: ['atm', 'cash withdrawal', 'atw'] },
  { category: 'Cash Deposit', keywords: ['cash deposit', 'cash cr'] },
  { category: 'Cheque', keywords: ['chq', 'cheque', 'clg'] },
  { category: 'Transfer Out', keywords: ['neft dr', 'rtgs dr', 'imps dr', 'upi dr', 'transfer debit'] },
  { category: 'Transfer In', keywords: ['neft cr', 'rtgs cr', 'imps cr', 'transfer credit'] },
];

function categorizeTransaction(description) {
  if (!description) return 'Uncategorized';
  const desc = description.toLowerCase();
  for (const rule of CATEGORY_RULES) {
    if (rule.keywords.some(kw => desc.includes(kw.toLowerCase()))) {
      return rule.category;
    }
  }
  return 'Uncategorized';
}

function parseAmount(val) {
  if (val === null || val === undefined || val === '') return 0;
  const str = String(val).replace(/[,\s₹Rs]/gi, '').trim();
  const num = parseFloat(str);
  return isNaN(num) ? 0 : num;
}

function parseDate(val) {
  if (!val) return null;
  // Handle Excel serial dates
  if (typeof val === 'number' && val > 40000) {
    const d = xlsx.SSF.parse_date_code(val);
    if (d) return `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;
  }
  const str = String(val).trim();
  // DD-MM-YYYY or DD/MM/YYYY
  const ddmmyyyy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (ddmmyyyy) {
    const [_, d, m, y] = ddmmyyyy;
    const year = y.length === 2 ? '20' + y : y;
    return `${year}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  // Try standard parse
  const parsed = new Date(str);
  if (!isNaN(parsed)) {
    return parsed.toISOString().split('T')[0];
  }
  return null;
}

function detectColumnMapping(headers) {
  const mapping = {};
  const lower = headers.map(h => (h || '').toString().toLowerCase().trim());

  const findCol = (patterns) => {
    for (const pat of patterns) {
      const idx = lower.findIndex(h => h.includes(pat));
      if (idx !== -1) return headers[idx];
    }
    return null;
  };

  mapping.date = findCol(['txn date', 'transaction date', 'value date', 'date', 'posted date']);
  mapping.valueDate = findCol(['value date', 'val date']);
  mapping.description = findCol(['description', 'narration', 'particulars', 'transaction details', 'remarks', 'details']);
  mapping.reference = findCol(['reference', 'ref no', 'chq', 'cheque', 'utr', 'transaction id']);
  mapping.debit = findCol(['debit', 'withdrawal', 'dr', 'debit amount', 'withdrawals']);
  mapping.credit = findCol(['credit', 'deposit', 'cr', 'credit amount', 'deposits']);
  mapping.balance = findCol(['balance', 'running balance', 'closing balance', 'bal']);
  mapping.amount = findCol(['amount']);

  return mapping;
}

async function parseExcelStatement(filePath) {
  const transactions = [];
  try {
    const workbook = xlsx.readFile(filePath, { cellDates: false });
    const sheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[sheetName];
    const rows = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: '' });

    if (rows.length === 0) return transactions;

    // Find header row (usually within first 10 rows)
    let headerRowIdx = 0;
    for (let i = 0; i < Math.min(15, rows.length); i++) {
      const row = rows[i];
      const rowStr = row.join(' ').toLowerCase();
      if (rowStr.includes('date') && (rowStr.includes('debit') || rowStr.includes('credit') || rowStr.includes('amount') || rowStr.includes('narration'))) {
        headerRowIdx = i;
        break;
      }
    }

    const headers = rows[headerRowIdx].map(h => String(h || '').trim());
    const mapping = detectColumnMapping(headers);

    for (let i = headerRowIdx + 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.every(cell => !cell)) continue;

      const getVal = (col) => col ? row[headers.indexOf(col)] : '';

      const dateStr = getVal(mapping.date);
      const parsedDate = parseDate(dateStr);
      if (!parsedDate) continue;

      let debit = 0, credit = 0;
      if (mapping.debit && mapping.credit) {
        debit = parseAmount(getVal(mapping.debit));
        credit = parseAmount(getVal(mapping.credit));
      } else if (mapping.amount) {
        const amt = parseAmount(getVal(mapping.amount));
        const desc = String(getVal(mapping.description) || '').toLowerCase();
        if (desc.includes('dr') || desc.includes('debit') || desc.includes('withdrawal')) {
          debit = Math.abs(amt);
        } else {
          credit = Math.abs(amt);
        }
      }

      const description = String(getVal(mapping.description) || '').trim();
      const reference = String(getVal(mapping.reference) || '').trim();
      const balance = parseAmount(getVal(mapping.balance));

      if (debit === 0 && credit === 0) continue;

      transactions.push({
        transaction_date: parsedDate,
        value_date: parseDate(getVal(mapping.valueDate)) || parsedDate,
        description,
        reference,
        debit,
        credit,
        balance,
        category: categorizeTransaction(description),
        transaction_type: debit > 0 ? 'debit' : 'credit'
      });
    }
  } catch (err) {
    console.error('Error parsing Excel statement:', err);
  }
  return transactions;
}

async function parseCSVStatement(filePath) {
  return new Promise((resolve, reject) => {
    const transactions = [];
    const rows = [];
    fs.createReadStream(filePath)
      .pipe(csv({ skipLines: 0 }))
      .on('data', row => rows.push(row))
      .on('end', () => {
        const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
        const mapping = detectColumnMapping(headers);
        for (const row of rows) {
          const getVal = (col) => col ? (row[col] || '') : '';
          const dateStr = getVal(mapping.date);
          const parsedDate = parseDate(dateStr);
          if (!parsedDate) continue;
          const debit = parseAmount(getVal(mapping.debit));
          const credit = parseAmount(getVal(mapping.credit));
          if (debit === 0 && credit === 0) continue;
          const description = String(getVal(mapping.description)).trim();
          transactions.push({
            transaction_date: parsedDate,
            value_date: parseDate(getVal(mapping.valueDate)) || parsedDate,
            description,
            reference: String(getVal(mapping.reference)).trim(),
            debit,
            credit,
            balance: parseAmount(getVal(mapping.balance)),
            category: categorizeTransaction(description),
            transaction_type: debit > 0 ? 'debit' : 'credit'
          });
        }
        resolve(transactions);
      })
      .on('error', reject);
  });
}

async function parseBankStatement(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.csv') {
    return parseCSVStatement(filePath);
  } else if (['.xlsx', '.xls', '.ods'].includes(ext)) {
    return parseExcelStatement(filePath);
  }
  throw new Error('Unsupported file format. Use CSV, XLSX or XLS.');
}

function generateBankSummary(transactions) {
  const summary = {
    total_credits: 0,
    total_debits: 0,
    net_flow: 0,
    transaction_count: transactions.length,
    categories: {},
    monthly_flow: {}
  };

  transactions.forEach(txn => {
    summary.total_credits += txn.credit || 0;
    summary.total_debits += txn.debit || 0;

    // Category summary
    const cat = txn.category || 'Uncategorized';
    if (!summary.categories[cat]) {
      summary.categories[cat] = { credits: 0, debits: 0, count: 0 };
    }
    summary.categories[cat].credits += txn.credit || 0;
    summary.categories[cat].debits += txn.debit || 0;
    summary.categories[cat].count++;

    // Monthly summary
    if (txn.transaction_date) {
      const month = txn.transaction_date.substring(0, 7);
      if (!summary.monthly_flow[month]) {
        summary.monthly_flow[month] = { credits: 0, debits: 0 };
      }
      summary.monthly_flow[month].credits += txn.credit || 0;
      summary.monthly_flow[month].debits += txn.debit || 0;
    }
  });

  summary.net_flow = summary.total_credits - summary.total_debits;
  return summary;
}

module.exports = {
  parseBankStatement,
  categorizeTransaction,
  generateBankSummary,
  CATEGORY_RULES
};
