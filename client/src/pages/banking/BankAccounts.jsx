import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import api, { formatCurrency } from '../../utils/api';
import toast from 'react-hot-toast';
import { Plus, X, Landmark, Edit } from 'lucide-react';

export default function BankAccounts() {
  const { currentCompany } = useApp();
  const [accounts, setAccounts] = useState([]);
  const [balances, setBalances] = useState({ accounts: [], total_balance: 0 });
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ account_name: '', bank_name: '', account_number: '', ifsc_code: '', branch: '', account_type: 'current', opening_balance: 0, opening_date: '' });
  const [saving, setSaving] = useState(false);

  const load = async () => {
    if (!currentCompany) return;
    const [accs, bals] = await Promise.all([
      api.get(`/masters/bank-accounts?company_id=${currentCompany.id}`),
      api.get(`/banking/balance?company_id=${currentCompany.id}`)
    ]);
    setAccounts(accs);
    setBalances(bals);
  };

  useEffect(() => { load(); }, [currentCompany?.id]);

  const openAdd = () => { setEditing(null); setForm({ account_name: '', bank_name: '', account_number: '', ifsc_code: '', branch: '', account_type: 'current', opening_balance: 0, opening_date: '' }); setShowModal(true); };
  const openEdit = (acc) => { setEditing(acc.id); setForm({ account_name: acc.account_name, bank_name: acc.bank_name || '', account_number: acc.account_number || '', ifsc_code: acc.ifsc_code || '', branch: acc.branch || '', account_type: acc.account_type || 'current', opening_balance: acc.opening_balance || 0, opening_date: acc.opening_date || '' }); setShowModal(true); };

  const handleSave = async () => {
    if (!form.account_name) return toast.error('Account name required');
    setSaving(true);
    try {
      if (editing) await api.put(`/masters/bank-accounts/${editing}`, form);
      else await api.post('/masters/bank-accounts', { company_id: currentCompany.id, ...form });
      toast.success(editing ? 'Account updated' : 'Account added');
      setShowModal(false); load();
    } catch (e) { toast.error('Failed to save'); }
    finally { setSaving(false); }
  };

  const getBalance = (id) => {
    const b = balances.accounts?.find(a => a.id === id);
    return b?.current_balance || 0;
  };

  return (
    <div className="space-y-5 fade-in">
      <div className="page-header">
        <div><h1 className="page-title">Bank Accounts</h1><p className="page-subtitle">Manage all your bank accounts</p></div>
        <button onClick={openAdd} className="btn-primary"><Plus size={16} /> Add Bank Account</button>
      </div>

      <div className="card p-5 bg-gradient-to-r from-green-600 to-emerald-600 text-white">
        <p className="text-sm opacity-80">Total Bank Balance</p>
        <p className="text-4xl font-bold mt-1">{formatCurrency(balances.total_balance || 0)}</p>
        <p className="text-sm opacity-70 mt-1">{accounts.length} bank account(s)</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {accounts.map(acc => (
          <div key={acc.id} className="card p-5">
            <div className="flex items-start justify-between mb-3">
              <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center">
                <Landmark size={18} className="text-blue-600" />
              </div>
              <button onClick={() => openEdit(acc)} className="p-1.5 rounded hover:bg-gray-100 text-gray-400"><Edit size={14} /></button>
            </div>
            <p className="font-bold text-gray-900">{acc.account_name}</p>
            <p className="text-sm text-gray-500">{acc.bank_name}</p>
            {acc.account_number && <p className="text-xs font-mono text-gray-400 mt-1">xxxx {acc.account_number.slice(-4)}</p>}
            <p className="text-xs text-gray-400">{acc.account_type?.toUpperCase()} | IFSC: {acc.ifsc_code || '—'}</p>
            <div className="mt-3 pt-3 border-t border-gray-100">
              <p className="text-xs text-gray-500">Current Balance</p>
              <p className={`text-xl font-bold ${getBalance(acc.id) >= 0 ? 'text-green-600' : 'text-red-600'}`}>{formatCurrency(getBalance(acc.id))}</p>
            </div>
          </div>
        ))}
        {accounts.length === 0 && (
          <div className="col-span-3 text-center py-12 text-gray-400">
            <Landmark size={32} className="mx-auto mb-2 opacity-30" />
            <p>No bank accounts yet</p>
            <button onClick={openAdd} className="btn-primary btn-sm mt-3">Add Bank Account</button>
          </div>
        )}
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal max-w-lg" onClick={e => e.stopPropagation()}>
            <div className="p-6">
              <div className="flex justify-between mb-5"><h3 className="text-lg font-bold">{editing ? 'Edit' : 'Add'} Bank Account</h3><button onClick={() => setShowModal(false)}><X size={18} /></button></div>
              <div className="space-y-4">
                <div><label className="label">Account Name *</label><input className="input-field" placeholder="e.g. HDFC Current Account" value={form.account_name} onChange={e => setForm(p=>({...p,account_name:e.target.value}))} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><label className="label">Bank Name</label><input className="input-field" placeholder="HDFC Bank" value={form.bank_name} onChange={e => setForm(p=>({...p,bank_name:e.target.value}))} /></div>
                  <div><label className="label">Account Type</label>
                    <select className="input-field" value={form.account_type} onChange={e => setForm(p=>({...p,account_type:e.target.value}))}>
                      <option value="current">Current Account</option>
                      <option value="savings">Savings Account</option>
                      <option value="cc">Cash Credit</option>
                      <option value="od">Overdraft</option>
                    </select>
                  </div>
                  <div><label className="label">Account Number</label><input className="input-field font-mono" value={form.account_number} onChange={e => setForm(p=>({...p,account_number:e.target.value}))} /></div>
                  <div><label className="label">IFSC Code</label><input className="input-field font-mono uppercase" maxLength={11} value={form.ifsc_code} onChange={e => setForm(p=>({...p,ifsc_code:e.target.value.toUpperCase()}))} /></div>
                  <div><label className="label">Branch</label><input className="input-field" value={form.branch} onChange={e => setForm(p=>({...p,branch:e.target.value}))} /></div>
                  <div><label className="label">Opening Balance (₹)</label><input type="number" className="input-field" value={form.opening_balance} onChange={e => setForm(p=>({...p,opening_balance:parseFloat(e.target.value)||0}))} /></div>
                </div>
              </div>
              <div className="flex gap-3 mt-5">
                <button onClick={() => setShowModal(false)} className="btn-secondary flex-1">Cancel</button>
                <button onClick={handleSave} disabled={saving} className="btn-primary flex-1">{editing ? 'Update' : 'Add Account'}</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
