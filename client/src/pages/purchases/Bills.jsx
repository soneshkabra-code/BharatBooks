import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import api, { formatCurrency, formatDate, getStatusBadge, currentFinancialYear } from '../../utils/api';
import toast from 'react-hot-toast';
import { Plus, Search, CheckCircle, Edit, Trash2 } from 'lucide-react';

export default function Bills() {
  const { currentCompany } = useApp();
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ search: '', status: '', from_date: currentFinancialYear().from, to_date: currentFinancialYear().to });

  const load = async () => {
    if (!currentCompany) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ company_id: currentCompany.id, ...filters });
      setBills(await api.get(`/purchases/bills?${params}`));
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [currentCompany?.id, filters]);

  const markPaid = async (id, amount) => {
    await api.patch(`/purchases/bills/${id}/status`, { status: 'paid', paid_amount: amount });
    toast.success('Marked as paid'); load();
  };

  const deleteBill = async (id) => {
    if (!confirm('Delete this bill?')) return;
    try { await api.delete(`/purchases/bills/${id}`); toast.success('Deleted'); load(); }
    catch (e) { toast.error(e.error || 'Cannot delete'); }
  };

  const totals = bills.reduce((a, b) => ({
    total: a.total + (b.total_amount || 0),
    outstanding: a.outstanding + (b.balance_due || 0),
    itc: a.itc + (b.itc_eligible ? (b.cgst_amount + b.sgst_amount + b.igst_amount) : 0)
  }), { total: 0, outstanding: 0, itc: 0 });

  return (
    <div className="space-y-5 fade-in">
      <div className="page-header">
        <div><h1 className="page-title">Purchase Bills</h1><p className="page-subtitle">Track your expenses and ITC claims</p></div>
        <Link to="/purchases/bills/new" className="btn-primary"><Plus size={16} /> Record Purchase</Link>
      </div>

      <div className="grid grid-cols-3 gap-4">
        {[{ label: 'Total Purchases', val: formatCurrency(totals.total), c: 'text-blue-600' },
          { label: 'Outstanding Payables', val: formatCurrency(totals.outstanding), c: 'text-red-600' },
          { label: 'ITC Available', val: formatCurrency(totals.itc), c: 'text-green-600' }].map(s => (
          <div key={s.label} className="card p-4"><p className="text-xs text-gray-500 font-semibold uppercase">{s.label}</p><p className={`text-xl font-bold mt-1 ${s.c}`}>{s.val}</p></div>
        ))}
      </div>

      <div className="card p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-48">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input className="input-field pl-8" placeholder="Search vendor, bill #..." value={filters.search} onChange={e => setFilters(p => ({...p, search: e.target.value}))} />
        </div>
        <select className="input-field w-auto" value={filters.status} onChange={e => setFilters(p => ({...p, status: e.target.value}))}>
          <option value="">All Status</option>
          <option value="draft">Draft</option>
          <option value="posted">Posted</option>
          <option value="paid">Paid</option>
        </select>
        <input type="date" className="input-field w-auto" value={filters.from_date} onChange={e => setFilters(p => ({...p, from_date: e.target.value}))} />
        <input type="date" className="input-field w-auto" value={filters.to_date} onChange={e => setFilters(p => ({...p, to_date: e.target.value}))} />
      </div>

      <div className="table-container">
        <table className="table">
          <thead><tr><th>Bill #</th><th>Vendor Bill #</th><th>Date</th><th>Vendor</th><th>GSTIN</th><th className="text-right">Amount</th><th className="text-right">ITC</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={9} className="text-center py-8"><div className="inline-block w-6 h-6 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" /></td></tr>
            : bills.length === 0 ? <tr><td colSpan={9} className="text-center py-10 text-gray-400">No bills. <Link to="/purchases/bills/new" className="text-primary-600 hover:underline">Add first bill</Link></td></tr>
            : bills.map(b => (
              <tr key={b.id}>
                <td className="font-mono font-semibold text-primary-600">{b.bill_number}</td>
                <td className="font-mono text-xs text-gray-500">{b.vendor_bill_number || '—'}</td>
                <td className="text-gray-500 whitespace-nowrap">{formatDate(b.bill_date)}</td>
                <td className="font-medium">{b.vendor_name}</td>
                <td className="font-mono text-xs text-gray-500">{b.vendor_gstin || '—'}</td>
                <td className="text-right font-bold tabular-nums">{formatCurrency(b.total_amount)}</td>
                <td className="text-right tabular-nums text-green-600">{b.itc_eligible ? formatCurrency((b.cgst_amount||0)+(b.sgst_amount||0)+(b.igst_amount||0)) : '—'}</td>
                <td><span className={getStatusBadge(b.status)}>{b.status}</span></td>
                <td>
                  <div className="flex items-center gap-1">
                    <Link to={`/purchases/bills/${b.id}/edit`} className="p-1.5 rounded hover:bg-gray-100 text-gray-500"><Edit size={13} /></Link>
                    {(b.status === 'posted' || b.status === 'draft') && <button onClick={() => markPaid(b.id, b.total_amount)} className="p-1.5 rounded hover:bg-green-50 text-gray-500 hover:text-green-600" title="Mark Paid"><CheckCircle size={13} /></button>}
                    {b.status === 'draft' && <button onClick={() => deleteBill(b.id)} className="p-1.5 rounded hover:bg-red-50 text-gray-500 hover:text-red-500"><Trash2 size={13} /></button>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
