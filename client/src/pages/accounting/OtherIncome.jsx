import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import api, { formatCurrency, formatDate, today, currentFinancialYear } from '../../utils/api';
import toast from 'react-hot-toast';
import { Plus, Edit2, Trash2, X, Search, RefreshCw, TrendingUp } from 'lucide-react';

const PAYMENT_MODES = ['cash', 'bank_transfer', 'cheque', 'upi', 'credit_card', 'other'];

function IncomeForm({ accounts, banks, income, onSave, onClose }) {
  const [form, setForm] = useState({
    income_date: income?.income_date || today(),
    description: income?.description || '',
    amount: income?.amount || '',
    gst_amount: income?.gst_amount || '',
    total_amount: income?.total_amount || '',
    income_type: income?.income_type || 'indirect',
    payment_mode: income?.payment_mode || 'cash',
    account_id: income?.account_id || '',
    party_name: income?.party_name || '',
    reference: income?.reference || '',
    bank_account_id: income?.bank_account_id || '',
    notes: income?.notes || '',
  });

  const calcTotal = (amount, gst) => ((parseFloat(amount) || 0) + (parseFloat(gst) || 0)).toFixed(2);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.description || !form.amount) return toast.error('Description and amount are required');
    onSave({ ...form, total_amount: form.total_amount || calcTotal(form.amount, form.gst_amount) });
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg">
        <div className="flex items-center justify-between p-5 border-b">
          <h2 className="text-lg font-bold text-gray-900">{income ? 'Edit Income Entry' : 'Record Other Income'}</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100"><X size={18} /></button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div><label className="form-label">Date *</label><input type="date" className="input-field" value={form.income_date} onChange={e => setForm(f => ({ ...f, income_date: e.target.value }))} required /></div>
            <div><label className="form-label">Income Type</label>
              <select className="input-field" value={form.income_type} onChange={e => setForm(f => ({ ...f, income_type: e.target.value }))}>
                <option value="indirect">Indirect Income</option>
                <option value="interest">Interest Income</option>
                <option value="rental">Rental Income</option>
                <option value="commission">Commission</option>
                <option value="discount">Discount Received</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>
          <div><label className="form-label">Description *</label><input className="input-field" placeholder="e.g. Interest from bank, Rent received" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} required /></div>
          <div className="grid grid-cols-3 gap-3">
            <div><label className="form-label">Amount *</label><input type="number" step="0.01" className="input-field" value={form.amount} onChange={e => { const a = e.target.value; setForm(f => ({ ...f, amount: a, total_amount: calcTotal(a, f.gst_amount) })); }} required /></div>
            <div><label className="form-label">GST Amount</label><input type="number" step="0.01" className="input-field" value={form.gst_amount} onChange={e => { const g = e.target.value; setForm(f => ({ ...f, gst_amount: g, total_amount: calcTotal(f.amount, g) })); }} /></div>
            <div><label className="form-label">Total</label><input type="number" step="0.01" className="input-field bg-gray-50" value={form.total_amount} readOnly /></div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="form-label">Payment Mode</label>
              <select className="input-field" value={form.payment_mode} onChange={e => setForm(f => ({ ...f, payment_mode: e.target.value }))}>
                {PAYMENT_MODES.map(m => <option key={m} value={m}>{m.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase())}</option>)}
              </select>
            </div>
            {(form.payment_mode === 'bank_transfer' || form.payment_mode === 'cheque') && (
              <div><label className="form-label">Bank Account</label>
                <select className="input-field" value={form.bank_account_id} onChange={e => setForm(f => ({ ...f, bank_account_id: e.target.value }))}>
                  <option value="">-- Select Bank --</option>
                  {banks.map(b => <option key={b.id} value={b.id}>{b.account_name} ({b.bank_name})</option>)}
                </select>
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="form-label">Party / Payer</label><input className="input-field" placeholder="Customer / Party name" value={form.party_name} onChange={e => setForm(f => ({ ...f, party_name: e.target.value }))} /></div>
            <div><label className="form-label">Reference</label><input className="input-field" value={form.reference} onChange={e => setForm(f => ({ ...f, reference: e.target.value }))} /></div>
          </div>
          <div><label className="form-label">Ledger Account</label>
            <select className="input-field" value={form.account_id} onChange={e => setForm(f => ({ ...f, account_id: e.target.value }))}>
              <option value="">-- Select Account (optional) --</option>
              {accounts.filter(a => a.type === 'income').map(a => <option key={a.id} value={a.id}>{a.code} - {a.name}</option>)}
            </select>
          </div>
          <div><label className="form-label">Notes</label><textarea className="input-field h-16 resize-none" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} /></div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save Income</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function OtherIncome() {
  const { currentCompany } = useApp();
  const [incomes, setIncomes] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [banks, setBanks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [dates, setDates] = useState(currentFinancialYear());
  const [search, setSearch] = useState('');

  const load = async () => {
    if (!currentCompany) return;
    setLoading(true);
    try {
      const [i, a, b] = await Promise.all([
        api.get(`/accounting/income?company_id=${currentCompany.id}&from_date=${dates.from}&to_date=${dates.to}${search ? `&search=${search}` : ''}`),
        api.get(`/accounting/accounts?company_id=${currentCompany.id}`),
        api.get(`/masters/bank-accounts?company_id=${currentCompany.id}`)
      ]);
      setIncomes(i);
      setAccounts(a);
      setBanks(b);
    } catch { toast.error('Failed to load'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [currentCompany?.id, dates]);

  const handleSave = async (form) => {
    try {
      if (editItem) { await api.put(`/accounting/income/${editItem.id}`, { ...form, company_id: currentCompany.id }); toast.success('Income updated'); }
      else { await api.post('/accounting/income', { ...form, company_id: currentCompany.id }); toast.success('Income recorded'); }
      setShowForm(false); setEditItem(null); load();
    } catch (err) { toast.error(err.error || 'Failed to save'); }
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this income entry?')) return;
    try { await api.delete(`/accounting/income/${id}`); toast.success('Deleted'); load(); }
    catch { toast.error('Failed to delete'); }
  };

  const total = incomes.reduce((s, i) => s + (i.total_amount || 0), 0);

  return (
    <div className="space-y-5 fade-in">
      <div className="page-header">
        <div><h1 className="page-title">Other Income</h1><p className="page-subtitle">Non-sales income — interest, rent, commission, etc.</p></div>
        <div className="flex gap-2 flex-wrap">
          <input type="date" className="input-field w-auto" value={dates.from} onChange={e => setDates(p => ({ ...p, from: e.target.value }))} />
          <span className="self-center text-gray-400">to</span>
          <input type="date" className="input-field w-auto" value={dates.to} onChange={e => setDates(p => ({ ...p, to: e.target.value }))} />
          <button onClick={() => { setEditItem(null); setShowForm(true); }} className="btn-primary btn-sm"><Plus size={16} />Add Income</button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card p-4 bg-green-50 border-green-200">
          <div className="text-xs text-green-600 font-semibold uppercase tracking-wide">Total Other Income</div>
          <div className="text-2xl font-bold text-green-700 mt-1">{formatCurrency(total)}</div>
          <div className="text-xs text-green-500">{incomes.length} entries</div>
        </div>
      </div>

      <div className="card">
        <div className="p-4 border-b flex gap-2">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input className="input-field pl-9" placeholder="Search income entries..." value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === 'Enter' && load()} />
          </div>
          <button onClick={load} className="btn-secondary btn-sm"><RefreshCw size={14} /></button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                {['Date', 'Description', 'Party', 'Type', 'Mode', 'Amount', ''].map(h => (
                  <th key={h} className={`px-4 py-3 text-xs font-semibold text-gray-500 uppercase ${h === 'Amount' ? 'text-right' : 'text-left'}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? <tr><td colSpan="7" className="px-4 py-8 text-center text-gray-400">Loading...</td></tr>
              : incomes.length === 0 ? <tr><td colSpan="7" className="px-4 py-12 text-center"><TrendingUp size={40} className="mx-auto text-gray-200 mb-2" /><p className="text-gray-400">No other income entries yet.</p></td></tr>
              : incomes.map(inc => (
                <tr key={inc.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-gray-600">{formatDate(inc.income_date)}</td>
                  <td className="px-4 py-3 font-medium">{inc.description}</td>
                  <td className="px-4 py-3 text-gray-600">{inc.party_name || '—'}</td>
                  <td className="px-4 py-3"><span className="badge-green capitalize">{inc.income_type?.replace('_', ' ')}</span></td>
                  <td className="px-4 py-3 text-gray-500 capitalize">{inc.payment_mode?.replace('_', ' ')}</td>
                  <td className="px-4 py-3 text-right font-semibold text-green-700">{formatCurrency(inc.total_amount)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1 justify-end">
                      <button onClick={() => { setEditItem(inc); setShowForm(true); }} className="p-1.5 rounded hover:bg-blue-50 text-blue-500"><Edit2 size={14} /></button>
                      <button onClick={() => handleDelete(inc.id)} className="p-1.5 rounded hover:bg-red-50 text-red-500"><Trash2 size={14} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            {incomes.length > 0 && (
              <tfoot className="bg-gray-50 border-t-2">
                <tr>
                  <td colSpan="5" className="px-4 py-2 font-bold text-right text-gray-700">Total</td>
                  <td className="px-4 py-2 text-right font-bold text-green-700">{formatCurrency(total)}</td>
                  <td></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {showForm && <IncomeForm accounts={accounts} banks={banks} income={editItem} onSave={handleSave} onClose={() => { setShowForm(false); setEditItem(null); }} />}
    </div>
  );
}
