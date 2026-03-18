// GST Utility Functions for India

const STATE_CODES = {
  '01': 'Jammu & Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab',
  '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana',
  '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh',
  '10': 'Bihar', '11': 'Sikkim', '12': 'Arunachal Pradesh',
  '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram',
  '16': 'Tripura', '17': 'Meghalaya', '18': 'Assam',
  '19': 'West Bengal', '20': 'Jharkhand', '21': 'Odisha',
  '22': 'Chhattisgarh', '23': 'Madhya Pradesh', '24': 'Gujarat',
  '25': 'Daman & Diu', '26': 'Dadra & Nagar Haveli', '27': 'Maharashtra',
  '28': 'Andhra Pradesh (Old)', '29': 'Karnataka', '30': 'Goa',
  '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu',
  '34': 'Puducherry', '35': 'Andaman & Nicobar Islands', '36': 'Telangana',
  '37': 'Andhra Pradesh', '38': 'Ladakh', '97': 'Other Territory',
  '99': 'Centre Jurisdiction'
};

const TDS_SECTIONS = [
  { section: '192', description: 'Salaries', rate: 0, threshold: 250000 },
  { section: '193', description: 'Interest on Securities', rate: 10, threshold: 5000 },
  { section: '194', description: 'Dividend', rate: 10, threshold: 5000 },
  { section: '194A', description: 'Interest other than securities', rate: 10, threshold: 40000 },
  { section: '194B', description: 'Winnings from lottery', rate: 30, threshold: 10000 },
  { section: '194BB', description: 'Winnings from horse race', rate: 30, threshold: 10000 },
  { section: '194C', description: 'Payment to contractors', rate: 1, threshold: 30000 },
  { section: '194D', description: 'Insurance commission', rate: 5, threshold: 15000 },
  { section: '194DA', description: 'Payment of life insurance policy', rate: 5, threshold: 100000 },
  { section: '194E', description: 'Payments to non-resident sportsmen', rate: 20, threshold: 0 },
  { section: '194G', description: 'Commission on lottery tickets', rate: 5, threshold: 15000 },
  { section: '194H', description: 'Commission or brokerage', rate: 5, threshold: 15000 },
  { section: '194I', description: 'Rent', rate: 10, threshold: 240000 },
  { section: '194IA', description: 'Payment on transfer of immovable property', rate: 1, threshold: 5000000 },
  { section: '194IB', description: 'Rent by individuals/HUF', rate: 5, threshold: 50000 },
  { section: '194IC', description: 'Payment under joint development agreement', rate: 10, threshold: 0 },
  { section: '194J', description: 'Professional/Technical fees', rate: 10, threshold: 30000 },
  { section: '194K', description: 'Income from mutual fund units', rate: 10, threshold: 5000 },
  { section: '194LA', description: 'Payment of compensation on acquisition of property', rate: 10, threshold: 250000 },
  { section: '194LBA', description: 'Business trust distributions', rate: 10, threshold: 0 },
  { section: '194N', description: 'Cash withdrawal from bank', rate: 2, threshold: 2000000 },
  { section: '194O', description: 'Payment by e-commerce operator', rate: 1, threshold: 0 },
  { section: '194Q', description: 'Purchase of goods', rate: 0.1, threshold: 5000000 },
  { section: '194R', description: 'Perquisite/benefit to business', rate: 10, threshold: 20000 },
  { section: '194S', description: 'Payment for virtual digital assets', rate: 1, threshold: 50000 },
  { section: '206C', description: 'Tax collected at source', rate: 1, threshold: 0 },
];

const GST_RATES = [0, 0.1, 0.25, 1, 1.5, 3, 5, 6, 7.5, 12, 18, 28];

function validateGSTIN(gstin) {
  if (!gstin) return false;
  const gstinRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
  return gstinRegex.test(gstin.toUpperCase());
}

function validatePAN(pan) {
  if (!pan) return false;
  const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
  return panRegex.test(pan.toUpperCase());
}

function getStateCodeFromGSTIN(gstin) {
  if (!gstin || gstin.length < 2) return null;
  return gstin.substring(0, 2);
}

function getStateNameFromCode(code) {
  return STATE_CODES[code] || 'Unknown';
}

function isInterState(sellerStateCode, buyerStateCode) {
  return sellerStateCode !== buyerStateCode;
}

function calculateGST(taxableAmount, gstRate, interState = false) {
  const totalGST = (taxableAmount * gstRate) / 100;
  if (interState) {
    return { cgst: 0, sgst: 0, igst: totalGST, total: totalGST };
  } else {
    return { cgst: totalGST / 2, sgst: totalGST / 2, igst: 0, total: totalGST };
  }
}

function getGSTRPeriod(date, frequency = 'monthly') {
  const d = new Date(date);
  if (frequency === 'monthly') {
    return `${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
  } else {
    const month = d.getMonth() + 1;
    const year = d.getFullYear();
    if (month >= 4 && month <= 6) return `Q1-${year}`;
    if (month >= 7 && month <= 9) return `Q2-${year}`;
    if (month >= 10 && month <= 12) return `Q3-${year}`;
    return `Q4-${year}`;
  }
}

function getSupplyType(invoice) {
  if (!invoice.customer_gstin || invoice.customer_gstin === '') {
    const amount = invoice.total_amount;
    if (invoice.is_inter_state) {
      return amount >= 250000 ? 'B2CL' : 'B2CS'; // Large vs Small inter-state B2C
    }
    return 'B2CS'; // Intra-state B2C
  }
  return 'B2B';
}

function calculateGSTR1Summary(invoices, creditNotes) {
  const summary = {
    b2b: { taxable: 0, igst: 0, cgst: 0, sgst: 0, cess: 0, count: 0, invoices: [] },
    b2cl: { taxable: 0, igst: 0, cess: 0, count: 0, invoices: [] },
    b2cs: { taxable: 0, igst: 0, cgst: 0, sgst: 0, cess: 0, count: 0 },
    cdnr: { taxable: 0, igst: 0, cgst: 0, sgst: 0, cess: 0, count: 0, notes: [] },
    cdnur: { taxable: 0, igst: 0, cess: 0, count: 0, notes: [] },
    exp: { taxable: 0, igst: 0, count: 0, invoices: [] },
    nil: { nil_rated: 0, exempted: 0, non_gst: 0 },
    hsn: {},
    docs: { invoices: 0, credit_notes: 0, debit_notes: 0 }
  };

  invoices.forEach(inv => {
    if (inv.status !== 'posted' && inv.status !== 'paid') return;
    const type = getSupplyType(inv);
    if (type === 'B2B') {
      summary.b2b.count++;
      summary.b2b.taxable += inv.taxable_amount;
      summary.b2b.igst += inv.igst_amount;
      summary.b2b.cgst += inv.cgst_amount;
      summary.b2b.sgst += inv.sgst_amount;
      summary.b2b.cess += inv.cess_amount;
    } else if (type === 'B2CL') {
      summary.b2cl.count++;
      summary.b2cl.taxable += inv.taxable_amount;
      summary.b2cl.igst += inv.igst_amount;
      summary.b2cl.cess += inv.cess_amount;
    } else {
      summary.b2cs.count++;
      summary.b2cs.taxable += inv.taxable_amount;
      summary.b2cs.igst += inv.igst_amount;
      summary.b2cs.cgst += inv.cgst_amount;
      summary.b2cs.sgst += inv.sgst_amount;
      summary.b2cs.cess += inv.cess_amount;
    }
    summary.docs.invoices++;
  });

  creditNotes.forEach(cn => {
    if (cn.customer_gstin) {
      summary.cdnr.count++;
      summary.cdnr.taxable += cn.taxable_amount;
      summary.cdnr.igst += cn.igst_amount;
      summary.cdnr.cgst += cn.cgst_amount;
      summary.cdnr.sgst += cn.sgst_amount;
    } else {
      summary.cdnur.count++;
      summary.cdnur.taxable += cn.taxable_amount;
      summary.cdnur.igst += cn.igst_amount;
    }
    summary.docs.credit_notes++;
  });

  return summary;
}

function calculateGSTR3BSummary(invoices, bills, creditNotes, debitNotes) {
  const summary = {
    outward_taxable: { igst: 0, cgst: 0, sgst: 0, cess: 0, taxable: 0 },
    outward_zero_rated: { igst: 0, taxable: 0 },
    outward_nil_exempt: { taxable: 0 },
    inward_rcm: { igst: 0, cgst: 0, sgst: 0, cess: 0, taxable: 0 },
    itc: {
      import_goods: { igst: 0, cess: 0 },
      import_services: { igst: 0, cess: 0 },
      rcm: { igst: 0, cgst: 0, sgst: 0, cess: 0 },
      others: { igst: 0, cgst: 0, sgst: 0, cess: 0 }
    },
    itc_reversal: { rule_42_43: { igst: 0, cgst: 0, sgst: 0, cess: 0 }, others: { igst: 0, cgst: 0, sgst: 0, cess: 0 } },
    net_itc: { igst: 0, cgst: 0, sgst: 0, cess: 0 },
    tax_payable: { igst: 0, cgst: 0, sgst: 0, cess: 0 },
    tax_paid: { igst: 0, cgst: 0, sgst: 0, cess: 0 },
    interest: { igst: 0, cgst: 0, sgst: 0, cess: 0 },
    late_fee: { cgst: 0, sgst: 0 }
  };

  invoices.forEach(inv => {
    if (inv.status !== 'posted' && inv.status !== 'paid') return;
    summary.outward_taxable.taxable += inv.taxable_amount;
    summary.outward_taxable.igst += inv.igst_amount;
    summary.outward_taxable.cgst += inv.cgst_amount;
    summary.outward_taxable.sgst += inv.sgst_amount;
    summary.outward_taxable.cess += inv.cess_amount;
  });

  bills.forEach(bill => {
    if (bill.status !== 'posted' && bill.status !== 'paid') return;
    if (bill.itc_eligible) {
      summary.itc.others.igst += bill.igst_amount;
      summary.itc.others.cgst += bill.cgst_amount;
      summary.itc.others.sgst += bill.sgst_amount;
      summary.itc.others.cess += bill.cess_amount;
    }
    if (bill.reverse_charge) {
      summary.inward_rcm.igst += bill.igst_amount;
      summary.inward_rcm.cgst += bill.cgst_amount;
      summary.inward_rcm.sgst += bill.sgst_amount;
      summary.inward_rcm.taxable += bill.taxable_amount;
    }
  });

  // Net ITC
  summary.net_itc.igst = summary.itc.others.igst + summary.itc.rcm.igst;
  summary.net_itc.cgst = summary.itc.others.cgst + summary.itc.rcm.cgst;
  summary.net_itc.sgst = summary.itc.others.sgst + summary.itc.rcm.sgst;
  summary.net_itc.cess = summary.itc.others.cess + summary.itc.rcm.cess;

  // Tax payable
  summary.tax_payable.igst = Math.max(0, summary.outward_taxable.igst - summary.net_itc.igst);
  summary.tax_payable.cgst = Math.max(0, summary.outward_taxable.cgst - summary.net_itc.cgst);
  summary.tax_payable.sgst = Math.max(0, summary.outward_taxable.sgst - summary.net_itc.sgst);
  summary.tax_payable.cess = Math.max(0, summary.outward_taxable.cess - summary.net_itc.cess);

  return summary;
}

module.exports = {
  STATE_CODES,
  TDS_SECTIONS,
  GST_RATES,
  validateGSTIN,
  validatePAN,
  getStateCodeFromGSTIN,
  getStateNameFromCode,
  isInterState,
  calculateGST,
  getGSTRPeriod,
  getSupplyType,
  calculateGSTR1Summary,
  calculateGSTR3BSummary
};
