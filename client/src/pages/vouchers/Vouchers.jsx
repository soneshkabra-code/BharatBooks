import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import { useParams } from 'react-router-dom';
import api, { formatCurrency, formatDate, today, currentFinancialYear } from '../../utils/api';
import toast from 'react-hot-toast';
import { Plus, X, Edit2, Trash2, Search, RefreshCw, Printer, ArrowDownCircle, ArrowUpCircle, ArrowLeftRight, ChevronDown } from 'lucide-react';
import { useReactToPrint } from 'react-to-print';

const PAYMENT_MODES = [
  { value: 'cash',          label: 'Cash' },
  { value: 'bank_transfer', label: 'NEFT / RTGS / IMPS' },
  { value: 'cheque',        label: 'Cheque' },
  { value: 'upi',           label: 'UPI / QR' },
  { value: 'dd',            label: 'Demand Draft' },
  { value: 'other',         label: 'Other' },
];

const TYPE_META = {
  receipt: { label: 'Receipt Voucher', prefix: 'RC', color: 'text-green-700', bg: 'bg-green-50 border-green-200', badge: 'bg-green-100 text-green-800', icon: ArrowDownCircle },
  payment: { label: 'Payment Voucher', prefix: 'PV', color: 'text-red-700',   bg: 'bg-red-50 border-red-200',     badge: 'bg-red-100 text-red-800',   icon: ArrowUpCircle },
  contra:  { label: 'Contra Entry',   prefix: 'CE', color: 'text-blue-700',  bg: 'bg-blue-50 border-blue-200',   badge: 'bg-blue-100 text-blue-800', icon: ArrowLeftRight },
};

// ── Party Autocomplete ─────────────────────────────────────────────────────
function PartyPicker({ value, options, onSelect, placeholder }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState(value || '');
  const ref = useRef();

  useEffect(() => { setQ(value || ''); }, [value]);
  useEffect(() => {
    const h = e => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const filtered = options.filter(o => o.name.toLowerCase().includes(q.toLowerCase())).slice(0, 8);

  return (
    <div className="relative" ref={ref}>
      <div className="relative">
        <input className="input-field pr-7" placeholder={placeholder || 'Search party...'} value={q}
          onChange={e => { setQ(e.target.value); onSelect({ name: e.target.value, id: null }); setOpen(true); }}
          onFocus={() => setOpen(true)} />
        <ChevronDown size={13} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
      </div>
      {open && filtered.length > 0 && (
        <div className="absolute z-50 left-0 right-0 bg-white border border-gray-200 rounded-lg shadow-xl mt-0.5 max-h-48 overflow-y-auto">
          {filtered.map(o => (
            <button key={o.id} type="button" className="w-full text-left px-3 py-2 hover:bg-primary-50 text-sm border-b border-gray-50 last:border-0"
              onMouseDown={() => { onSelect(o); setQ(o.name); setOpen(false); }}>
              <div className="font-medium text-gray-800">{o.name}</div>
              {o.gstin && <div className="text-xs text-gray-400 font-mono">{o.gstin}</div>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Voucher Form Modal ─────────────────────────────────────────────────────
function VoucherForm({ type, bankAccounts, customers, vendors, invoices, bills, voucher, onSave, onClose }) {
  const meta = TYPE_META[type];
  const isReceipt = type === 'receipt';
  const isPayment = type === 'payment';
  const isContra  = type === 'contra';

  const [form, setForm] = useState({
    payment_date:     voucher?.payment_date     || today(),
    party_name:       voucher?.party_name       || '',
    party_id:         voucher?.party_id         || '',
    party_type:       voucher?.party_type       || (isReceipt ? 'customer' : isPayment ? 'vendor' : 'bank'),
    bank_account_id:  voucher?.bank_account_id  || '',
    to_bank_account_id: voucher?.to_bank_account_id || '',
    amount:           voucher?.amount           || '',
    payment_mode:     voucher?.payment_mode     || (isContra ? 'bank_transfer' : 'cash'),
    reference_number: voucher?.reference_number || '',
    notes:            voucher?.notes            || '',
    allocation_ref:   '',
  });

  const partyOptions = isReceipt ? customers : isPayment ? vendors : [];

  const handleSelectParty = (party) => {
    setForm(f => ({ ...f, party_name: party.name, party_id: party.id || '' }));
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (!form.amount || parseFloat(form.amount) <= 0) return toast.error('Amount must be greater than 0');
    if (!isContra && !form.party_name) return toast.error('Party name is required');
    if (isContra && (!form.bank_account_id || !form.to_bank_account_id)) return toast.error('Both accounts are required for contra');
    if (isContra && form.bank_account_id === form.to_bank_account_id) return toast.error('From and To accounts must be different');
    onSave({ ...form, payment_type: type });
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className={`flex items-center justify-between p-5 border-b ${meta.bg}`}>
          <div className="flex items-center gap-2">
            <meta.icon size={20} className={meta.color} />
            <h2 className={`text-lg font-bold ${meta.color}`}>{voucher ? 'Edit' : 'New'} {meta.label}</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/60"><X size={18} /></button>
        </div>
        <form onSubmit={handleSave} className="p-5 space-y-4">
          {/* Date */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="form-label">Date *</label>
              <input type="date" className="input-field" value={form.payment_date}
                onChange={e => setForm(f => ({ ...f, payment_date: e.target.value }))} required />
            </div>
            <div>
              <label className="form-label">Payment Mode</label>
              <select className="input-field" value={form.payment_mode}
                onChange={e => setForm(f => ({ ...f, payment_mode: e.target.value }))}>
                {PAYMENT_MODES.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
            </div>
          </div>

          {/* Receipt: Received From / Payment: Paid To */}
          {!isContra && (
            <div>
              <label className="form-label">{isReceipt ? 'Received From *' : 'Paid To *'}</label>
              <PartyPicker
                value={form.party_name}
                options={partyOptions}
                onSelect={handleSelectParty}
                placeholder={isReceipt ? 'Customer / Party name' : 'Vendor / Party name'}
              />
            </div>
          )}

          {/* Account Selection */}
          {!isContra ? (
            <div>
              <label className="form-label">{isReceipt ? 'Deposited In' : 'Paid From'}</label>
              <select className="input-field" value={form.bank_account_id}
                onChange={e => setForm(f => ({ ...f, bank_account_id: e.target.value }))}>
                <option value="">Cash (no bank)</option>
                {bankAccounts.map(b => (
                  <option key={b.id} value={b.id}>{b.account_name} — {b.bank_name} ({b.account_number || 'N/A'})</option>
                ))}
              </select>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="form-label">From Account *</label>
                <select className="input-field" value={form.bank_account_id}
                  onChange={e => setForm(f => ({ ...f, bank_account_id: e.target.value }))} required>
                  <option value="">-- Select --</option>
                  <option value="cash">Cash</option>
                  {bankAccounts.map(b => (
                    <option key={b.id} value={b.id}>{b.account_name} — {b.bank_name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label">To Account *</label>
                <select className="input-field" value={form.to_bank_account_id}
                  onChange={e => setForm(f => ({ ...f, to_bank_account_id: e.target.value }))} required>
                  <option value="">-- Select --</option>
                  <option value="cash">Cash</option>
                  {bankAccounts.map(b => (
                    <option key={b.id} value={b.id}>{b.account_name} — {b.bank_name}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Amount */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="form-label">Amount (₹) *</label>
              <input type="number" step="0.01" className="input-field text-lg font-bold" placeholder="0.00"
                value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} required />
            </div>
            <div>
              <label className="form-label">Reference / Cheque / UTR No.</label>
              <input className="input-field font-mono" placeholder="e.g. CHQ-001234"
                value={form.reference_number} onChange={e => setForm(f => ({ ...f, reference_number: e.target.value }))} />
            </div>
          </div>

          {/* Against invoice / bill */}
          {!isContra && (
            <div>
              <label className="form-label">{isReceipt ? 'Against Invoice' : 'Against Bill'} (optional)</label>
              <select className="input-field" value={form.allocation_ref}
                onChange={e => setForm(f => ({ ...f, allocation_ref: e.target.value, notes: f.notes || (e.target.value ? `Against ${e.target.value}` : '') }))}>
                <option value="">-- Select (optional) --</option>
                {(isReceipt ? invoices : bills).map(inv => (
                  <option key={inv.id} value={inv.invoice_number || inv.bill_number}>
                    {inv.invoice_number || inv.bill_number} — {inv.customer_name || inv.vendor_name} — {formatCurrency(inv.total_amount)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Narration */}
          <div>
            <label className="form-label">Narration / Remarks</label>
            <textarea className="input-field h-16 resize-none"
              placeholder={isReceipt ? 'e.g. Being received from customer...' : isPayment ? 'e.g. Being paid for goods purchased...' : 'e.g. Cash withdrawn for petty cash...'}
              value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t">
            <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
            <button type="submit" className={`btn-primary ${type === 'receipt' ? 'bg-green-600 hover:bg-green-700' : type === 'payment' ? 'bg-red-600 hover:bg-red-700' : ''}`}>
              Save {meta.label}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Print Receipt ──────────────────────────────────────────────────────────
function PrintVoucher({ voucher, company }) {
  if (!voucher) return null;
  const meta = TYPE_META[voucher.payment_type] || TYPE_META.receipt;
  return (
    <div className="p-8 font-mono text-sm">
      <div className="text-center mb-4">
        <div className="text-xl font-bold">{company?.name}</div>
        <div className="text-xs">{company?.address}, {company?.city} | GSTIN: {company?.gstin}</div>
        <div className="text-base font-bold mt-2 underline">{meta.label}</div>
      </div>
      <div className="grid grid-cols-2 gap-2 mb-4 text-xs">
        <div><b>Voucher No:</b> {voucher.payment_number}</div>
        <div className="text-right"><b>Date:</b> {formatDate(voucher.payment_date)}</div>
      </div>
      <div className="border-t border-b border-black py-3 mb-4 text-xs space-y-1">
        {voucher.party_name && <div><b>{voucher.payment_type === 'receipt' ? 'Received From' : 'Paid To'}:</b> {voucher.party_name}</div>}
        {voucher.account_name && <div><b>Bank Account:</b> {voucher.account_name} — {voucher.bank_name}</div>}
        {voucher.to_account_name && <div><b>To Account:</b> {voucher.to_account_name}</div>}
        {voucher.payment_mode && <div><b>Mode:</b> {PAYMENT_MODES.find(m=>m.value===voucher.payment_mode)?.label || voucher.payment_mode}</div>}
        {voucher.reference_number && <div><b>Reference:</b> {voucher.reference_number}</div>}
        {voucher.notes && <div><b>Narration:</b> {voucher.notes}</div>}
      </div>
      <div className="flex justify-between items-center border-2 border-black p-3">
        <div className="text-lg font-bold">Amount</div>
        <div className="text-2xl font-bold">₹ {parseFloat(voucher.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
      </div>
      <div className="mt-8 flex justify-between text-xs">
        <div>Received By: ________________</div>
        <div>Authorised Signatory: ________________</div>
      </div>
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────
export default function Vouchers() {
  const { currentCompany } = useApp();
  const { type: urlType } = useParams();
  const [activeType, setActiveType] = useState(urlType && TYPE_META[urlType] ? urlType : 'receipt');

  // Sync active tab when URL path changes (sidebar navigation)
  useEffect(() => {
    if (urlType && TYPE_META[urlType]) setActiveType(urlType);
  }, [urlType]);
  const [vouchers, setVouchers]     = useState([]);
  const [customers, setCustomers]   = useState([]);
  const [vendors, setVendors]       = useState([]);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [invoices, setInvoices]     = useState([]);
  const [bills, setBills]           = useState([]);
  const [loading, setLoading]       = useState(false);
  const [showForm, setShowForm]     = useState(false);
  const [editItem, setEditItem]     = useState(null);
  const [printItem, setPrintItem]   = useState(null);
  const [search, setSearch]         = useState('');
  const [dates, setDates]           = useState(currentFinancialYear());
  const printRef = useRef();
  const handlePrint = useReactToPrint({ content: () => printRef.current });

  const load = async () => {
    if (!currentCompany) return;
    setLoading(true);
    try {
      const [v, c, vd, b, inv, bls] = await Promise.all([
        api.get(`/vouchers?company_id=${currentCompany.id}&type=${activeType}&from_date=${dates.from}&to_date=${dates.to}${search ? `&search=${search}` : ''}`),
        api.get(`/masters/customers?company_id=${currentCompany.id}`),
        api.get(`/masters/vendors?company_id=${currentCompany.id}`),
        api.get(`/masters/bank-accounts?company_id=${currentCompany.id}`),
        api.get(`/sales/invoices?company_id=${currentCompany.id}&status=posted`),
        api.get(`/purchases/bills?company_id=${currentCompany.id}&status=posted`),
      ]);
      setVouchers(v);
      setCustomers(c);
      setVendors(vd);
      setBankAccounts(b);
      setInvoices(inv);
      setBills(bls);
    } catch { toast.error('Failed to load vouchers'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [currentCompany?.id, activeType, dates]);

  const handleSave = async (form) => {
    try {
      if (editItem) await api.put(`/vouchers/${editItem.id}`, { ...form, company_id: currentCompany.id });
      else          await api.post('/vouchers', { ...form, company_id: currentCompany.id });
      toast.success(`${TYPE_META[activeType].label} saved!`);
      setShowForm(false); setEditItem(null); load();
    } catch (err) { toast.error(err.error || 'Failed to save'); }
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this voucher?')) return;
    try { await api.delete(`/vouchers/${id}`); toast.success('Deleted'); load(); }
    catch { toast.error('Failed to delete'); }
  };

  const totalAmount = vouchers.reduce((s, v) => s + (v.amount || 0), 0);
  const meta = TYPE_META[activeType];

  return (
    <div className="space-y-5 fade-in">
      {/* Hidden print area */}
      <div className="hidden print:block" ref={printRef}>
        <PrintVoucher voucher={printItem} company={currentCompany} />
      </div>

      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Voucher Entry</h1>
          <p className="page-subtitle">Receipt, Payment & Contra entries — Tally-style vouchers</p>
        </div>
        <div className="flex gap-2 flex-wrap items-center">
          <input type="date" className="input-field w-auto" value={dates.from} onChange={e => setDates(p => ({...p, from: e.target.value}))} />
          <span className="text-gray-400 self-center">to</span>
          <input type="date" className="input-field w-auto" value={dates.to} onChange={e => setDates(p => ({...p, to: e.target.value}))} />
          <button onClick={() => { setEditItem(null); setShowForm(true); }} className="btn-primary btn-sm">
            <Plus size={16} /> New {meta.label}
          </button>
        </div>
      </div>

      {/* Type Tabs */}
      <div className="flex gap-2 border-b border-gray-200 pb-0">
        {Object.entries(TYPE_META).map(([type, m]) => {
          const Icon = m.icon;
          return (
            <button key={type}
              onClick={() => { setActiveType(type); setSearch(''); }}
              className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-t-lg border transition-all ${activeType === type ? `${m.badge} border-current border-b-white -mb-px` : 'text-gray-500 border-transparent hover:text-gray-800'}`}>
              <Icon size={15} />
              {m.label}
            </button>
          );
        })}
      </div>

      {/* Summary card */}
      <div className={`rounded-xl border p-4 ${meta.bg}`}>
        <div className="grid grid-cols-3 gap-4">
          <div><div className={`text-xs font-semibold uppercase tracking-wide ${meta.color}`}>Total {meta.label}s</div>
            <div className={`text-2xl font-bold mt-0.5 ${meta.color}`}>{formatCurrency(totalAmount)}</div>
          </div>
          <div><div className={`text-xs font-semibold uppercase tracking-wide ${meta.color}`}>Count</div>
            <div className={`text-2xl font-bold mt-0.5 ${meta.color}`}>{vouchers.length}</div>
          </div>
          <div><div className={`text-xs font-semibold uppercase tracking-wide ${meta.color}`}>Period</div>
            <div className={`text-sm font-semibold mt-0.5 ${meta.color}`}>{formatDate(dates.from)} – {formatDate(dates.to)}</div>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="card">
        <div className="p-4 border-b flex gap-2">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input className="input-field pl-9" placeholder={`Search ${meta.label.toLowerCase()}s...`}
              value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key==='Enter' && load()} />
          </div>
          <button onClick={load} className="btn-secondary btn-sm"><RefreshCw size={14} /></button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Date</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Voucher No</th>
                {activeType !== 'contra' && <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">{activeType === 'receipt' ? 'Received From' : 'Paid To'}</th>}
                {activeType === 'contra' && <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">From → To</th>}
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Bank / Account</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Mode</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Narration</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase">Amount</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr><td colSpan="8" className="px-4 py-8 text-center text-gray-400">Loading...</td></tr>
              ) : vouchers.length === 0 ? (
                <tr><td colSpan="8" className="px-4 py-12 text-center">
                  <meta.icon size={40} className="mx-auto text-gray-200 mb-2" />
                  <p className="text-gray-400">No {meta.label.toLowerCase()}s yet. Create your first entry.</p>
                </td></tr>
              ) : vouchers.map(v => (
                <tr key={v.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-gray-600 whitespace-nowrap">{formatDate(v.payment_date)}</td>
                  <td className="px-4 py-3 font-mono font-semibold text-primary-700">{v.payment_number}</td>
                  {activeType !== 'contra' && <td className="px-4 py-3 font-medium text-gray-800">{v.party_name || '—'}</td>}
                  {activeType === 'contra' && (
                    <td className="px-4 py-3 text-sm text-gray-600">
                      {v.account_name || 'Cash'} → {v.to_account_name || '—'}
                    </td>
                  )}
                  <td className="px-4 py-3 text-gray-500 text-xs">{v.account_name ? `${v.account_name} (${v.bank_name})` : 'Cash'}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${meta.badge}`}>
                      {PAYMENT_MODES.find(m=>m.value===v.payment_mode)?.label || v.payment_mode}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-gray-500 text-xs max-w-xs truncate">{v.notes || '—'}</td>
                  <td className={`px-4 py-3 text-right font-bold ${meta.color}`}>{formatCurrency(v.amount)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1 justify-end">
                      <button onClick={() => { setPrintItem(v); setTimeout(handlePrint, 100); }} className="p-1.5 rounded hover:bg-gray-100 text-gray-400" title="Print">
                        <Printer size={13} />
                      </button>
                      <button onClick={() => { setEditItem(v); setShowForm(true); }} className="p-1.5 rounded hover:bg-blue-50 text-blue-500">
                        <Edit2 size={13} />
                      </button>
                      <button onClick={() => handleDelete(v.id)} className="p-1.5 rounded hover:bg-red-50 text-red-500">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            {vouchers.length > 0 && (
              <tfoot className="bg-gray-50 border-t-2">
                <tr>
                  <td colSpan="7" className="px-4 py-2 font-bold text-right text-gray-700">Total</td>
                  <td className={`px-4 py-2 text-right font-bold ${meta.color}`}>{formatCurrency(totalAmount)}</td>
                  <td></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {showForm && (
        <VoucherForm
          type={activeType}
          bankAccounts={bankAccounts}
          customers={customers}
          vendors={vendors}
          invoices={invoices}
          bills={bills}
          voucher={editItem}
          onSave={handleSave}
          onClose={() => { setShowForm(false); setEditItem(null); }}
        />
      )}
    </div>
  );
}
