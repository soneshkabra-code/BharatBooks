import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import api, { formatCurrency, formatDate, today, currentFinancialYear } from '../../utils/api';
import toast from 'react-hot-toast';
import { Plus, Edit2, Trash2, X, Search, RefreshCw, BookOpen } from 'lucide-react';

const emptyLine = () => ({ account_id: '', debit_amount: '', credit_amount: '', narration: '' });

function JournalForm({ accounts, entry, onSave, onClose }) {
  const [form, setForm] = useState({
    entry_date: entry?.entry_date || today(),
    narration: entry?.narration || '',
    reference: entry?.reference || '',
    entry_type: entry?.entry_type || 'manual',
    lines: entry?.lines?.length ? entry.lines.map(l => ({ account_id: l.account_id, debit_amount: l.debit_amount || '', credit_amount: l.credit_amount || '', narration: l.narration || '' })) : [emptyLine(), emptyLine()],
  });

  const setLine = (idx, field, val) => setForm(f => {
    const lines = [...f.lines];
    lines[idx] = { ...lines[idx], [field]: val };
    return { ...f, lines };
  });

  const addLine = () => setForm(f => ({ ...f, lines: [...f.lines, emptyLine()] }));
  const removeLine = (idx) => setForm(f => ({ ...f, lines: f.lines.filter((_, i) => i !== idx) }));

  const totalDebit = form.lines.reduce((s, l) => s + (parseFloat(l.debit_amount) || 0), 0);
  const totalCredit = form.lines.reduce((s, l) => s + (parseFloat(l.credit_amount) || 0), 0);
  const balanced = Math.abs(totalDebit - totalCredit) < 0.01;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!balanced) return toast.error('Debit and Credit totals must match');
    if (form.lines.some(l => !l.account_id)) return toast.error('All lines must have an account selected');
    onSave(form);
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b">
          <h2 className="text-lg font-bold text-gray-900">{entry ? 'Edit Journal Entry' : 'New Journal Entry'}</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100"><X size={18} /></button>
        </div>
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="p-5 space-y-4 overflow-y-auto flex-1">
            <div className="grid grid-cols-3 gap-4">
              <div><label className="form-label">Date *</label><input type="date" className="input-field" value={form.entry_date} onChange={e => setForm(f => ({ ...f, entry_date: e.target.value }))} required /></div>
              <div><label className="form-label">Reference</label><input className="input-field" placeholder="Cheque / Doc No." value={form.reference} onChange={e => setForm(f => ({ ...f, reference: e.target.value }))} /></div>
              <div><label className="form-label">Type</label>
                <select className="input-field" value={form.entry_type} onChange={e => setForm(f => ({ ...f, entry_type: e.target.value }))}>
                  <option value="manual">Manual JV</option>
                  <option value="opening">Opening Entry</option>
                  <option value="contra">Contra</option>
                  <option value="depreciation">Depreciation</option>
                  <option value="adjustment">Adjustment</option>
                </select>
              </div>
            </div>
            <div><label className="form-label">Narration</label><input className="input-field" placeholder="Brief description of this entry" value={form.narration} onChange={e => setForm(f => ({ ...f, narration: e.target.value }))} /></div>

            {/* Lines */}
            <div className="border border-gray-200 rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold text-gray-600">Account</th>
                    <th className="px-3 py-2 text-right font-semibold text-gray-600">Debit (Dr)</th>
                    <th className="px-3 py-2 text-right font-semibold text-gray-600">Credit (Cr)</th>
                    <th className="px-3 py-2 text-left font-semibold text-gray-600">Narration</th>
                    <th className="px-2 py-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {form.lines.map((line, idx) => (
                    <tr key={idx} className="border-t border-gray-100">
                      <td className="px-2 py-1.5">
                        <select className="input-field py-1 text-sm" value={line.account_id} onChange={e => setLine(idx, 'account_id', e.target.value)}>
                          <option value="">-- Select Account --</option>
                          {['asset','liability','equity','income','expense'].map(type => (
                            <optgroup key={type} label={type.charAt(0).toUpperCase() + type.slice(1)}>
                              {accounts.filter(a => (a.type || '').toLowerCase() === type).map(a => <option key={a.id} value={a.id}>{a.code} - {a.name}</option>)}
                            </optgroup>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-1.5"><input type="number" step="0.01" className="input-field py-1 text-right" value={line.debit_amount} onChange={e => { setLine(idx, 'debit_amount', e.target.value); if (e.target.value) setLine(idx, 'credit_amount', ''); }} /></td>
                      <td className="px-2 py-1.5"><input type="number" step="0.01" className="input-field py-1 text-right" value={line.credit_amount} onChange={e => { setLine(idx, 'credit_amount', e.target.value); if (e.target.value) setLine(idx, 'debit_amount', ''); }} /></td>
                      <td className="px-2 py-1.5"><input className="input-field py-1 text-sm" value={line.narration} onChange={e => setLine(idx, 'narration', e.target.value)} /></td>
                      <td className="px-2 py-1.5"><button type="button" onClick={() => removeLine(idx)} className="text-red-400 hover:text-red-600"><X size={14} /></button></td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-gray-50 border-t-2 border-gray-200">
                  <tr>
                    <td className="px-3 py-2 font-bold text-gray-700">Total</td>
                    <td className={`px-3 py-2 text-right font-bold ${balanced ? 'text-green-700' : 'text-red-600'}`}>₹{totalDebit.toFixed(2)}</td>
                    <td className={`px-3 py-2 text-right font-bold ${balanced ? 'text-green-700' : 'text-red-600'}`}>₹{totalCredit.toFixed(2)}</td>
                    <td colSpan="2"></td>
                  </tr>
                </tfoot>
              </table>
            </div>
            {!balanced && <p className="text-red-500 text-sm">⚠ Difference: ₹{Math.abs(totalDebit - totalCredit).toFixed(2)} — Entry must balance.</p>}
            <button type="button" onClick={addLine} className="btn-secondary btn-sm"><Plus size={14} />Add Line</button>
          </div>
          <div className="flex justify-end gap-3 p-4 border-t bg-gray-50">
            <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary" disabled={!balanced}>Save Journal Entry</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function JournalEntries() {
  const { currentCompany } = useApp();
  const [entries, setEntries] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editEntry, setEditEntry] = useState(null);
  const [dates, setDates] = useState(currentFinancialYear());
  const [search, setSearch] = useState('');

  const load = async () => {
    if (!currentCompany) return;
    setLoading(true);
    try {
      const [e, a] = await Promise.all([
        api.get(`/accounting/journal-entries?company_id=${currentCompany.id}&from_date=${dates.from}&to_date=${dates.to}${search ? `&search=${search}` : ''}`),
        api.get(`/accounting/accounts?company_id=${currentCompany.id}`)
      ]);
      setEntries(e);
      setAccounts(a);
    } catch { toast.error('Failed to load'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [currentCompany?.id, dates]);

  const handleSave = async (form) => {
    try {
      if (editEntry) {
        await api.put(`/accounting/journal-entries/${editEntry.id}`, { ...form, company_id: currentCompany.id });
        toast.success('Journal entry updated');
      } else {
        await api.post('/accounting/journal-entries', { ...form, company_id: currentCompany.id });
        toast.success('Journal entry posted');
      }
      setShowForm(false);
      setEditEntry(null);
      load();
    } catch (err) { toast.error(err.error || 'Failed to save'); }
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this journal entry?')) return;
    try { await api.delete(`/accounting/journal-entries/${id}`); toast.success('Deleted'); load(); }
    catch { toast.error('Failed to delete'); }
  };

  const openEdit = async (entry) => {
    try {
      const full = await api.get(`/accounting/journal-entries/${entry.id}`);
      setEditEntry(full);
      setShowForm(true);
    } catch { toast.error('Failed to load entry'); }
  };

  return (
    <div className="space-y-5 fade-in">
      <div className="page-header">
        <div><h1 className="page-title">Journal Entries</h1><p className="page-subtitle">Double-entry bookkeeping — all manual vouchers</p></div>
        <div className="flex gap-2 flex-wrap">
          <input type="date" className="input-field w-auto" value={dates.from} onChange={e => setDates(p => ({ ...p, from: e.target.value }))} />
          <span className="self-center text-gray-400">to</span>
          <input type="date" className="input-field w-auto" value={dates.to} onChange={e => setDates(p => ({ ...p, to: e.target.value }))} />
          <button onClick={load} className="btn-secondary btn-sm"><RefreshCw size={14} /></button>
          <button onClick={() => { setEditEntry(null); setShowForm(true); }} className="btn-primary btn-sm"><Plus size={16} />New Entry</button>
        </div>
      </div>

      <div className="card">
        <div className="p-4 border-b flex gap-2">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input className="input-field pl-9" placeholder="Search by entry number or narration..." value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === 'Enter' && load()} />
          </div>
          <button onClick={load} className="btn-secondary btn-sm">Search</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Date</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Entry #</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Type</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Narration</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase">Debit</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase">Credit</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr><td colSpan="7" className="px-4 py-8 text-center text-gray-400">Loading...</td></tr>
              ) : entries.length === 0 ? (
                <tr><td colSpan="7" className="px-4 py-12 text-center">
                  <BookOpen size={40} className="mx-auto text-gray-200 mb-2" />
                  <p className="text-gray-400">No journal entries found. Create your first entry.</p>
                </td></tr>
              ) : entries.map(entry => (
                <tr key={entry.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 text-gray-600">{formatDate(entry.entry_date)}</td>
                  <td className="px-4 py-3 font-mono font-semibold text-primary-700">{entry.entry_number}</td>
                  <td className="px-4 py-3"><span className="badge-gray capitalize">{entry.entry_type}</span></td>
                  <td className="px-4 py-3 text-gray-700 max-w-xs truncate">{entry.narration || '—'}</td>
                  <td className="px-4 py-3 text-right font-medium">{formatCurrency(entry.total_debit)}</td>
                  <td className="px-4 py-3 text-right font-medium">{formatCurrency(entry.total_credit)}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1 justify-end">
                      <button onClick={() => openEdit(entry)} className="p-1.5 rounded hover:bg-blue-50 text-blue-500"><Edit2 size={14} /></button>
                      <button onClick={() => handleDelete(entry.id)} className="p-1.5 rounded hover:bg-red-50 text-red-500"><Trash2 size={14} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showForm && (
        <JournalForm
          accounts={accounts}
          entry={editEntry}
          onSave={handleSave}
          onClose={() => { setShowForm(false); setEditEntry(null); }}
        />
      )}
    </div>
  );
}
