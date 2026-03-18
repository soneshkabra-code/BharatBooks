import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import api, { formatCurrency, formatDate, getStatusBadge, currentFinancialYear } from '../../utils/api';
import toast from 'react-hot-toast';
import { Plus, Search, Filter, Download, Eye, Edit, Trash2, CheckCircle, XCircle } from 'lucide-react';

export default function Invoices() {
  const { currentCompany } = useApp();
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ search: '', status: '', from_date: currentFinancialYear().from, to_date: currentFinancialYear().to });

  const load = async () => {
    if (!currentCompany) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ company_id: currentCompany.id, ...filters });
      const data = await api.get(`/sales/invoices?${params}`);
      setInvoices(data);
    } catch (e) { toast.error('Failed to load invoices'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [currentCompany?.id, filters]);

  const markStatus = async (id, status, paidAmount) => {
    try {
      await api.patch(`/sales/invoices/${id}/status`, { status, paid_amount: paidAmount });
      toast.success(`Invoice marked as ${status}`);
      load();
    } catch (e) { toast.error('Failed to update'); }
  };

  const deleteInvoice = async (id) => {
    if (!confirm('Delete this invoice?')) return;
    try { await api.delete(`/sales/invoices/${id}`); toast.success('Deleted'); load(); }
    catch (e) { toast.error(e.error || 'Cannot delete'); }
  };

  const totals = invoices.reduce((acc, inv) => {
    acc.total += inv.total_amount || 0;
    acc.outstanding += inv.balance_due || 0;
    acc.gst += (inv.cgst_amount || 0) + (inv.sgst_amount || 0) + (inv.igst_amount || 0);
    return acc;
  }, { total: 0, outstanding: 0, gst: 0 });

  return (
    <div className="space-y-5 fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Sales Invoices</h1>
          <p className="page-subtitle">Manage your tax invoices and track payments</p>
        </div>
        <Link to="/sales/invoices/new" className="btn-primary">
          <Plus size={16} /> New Invoice
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Total Invoices', value: invoices.length, color: 'text-gray-900' },
          { label: 'Total Amount', value: formatCurrency(totals.total), color: 'text-blue-600' },
          { label: 'Outstanding', value: formatCurrency(totals.outstanding), color: 'text-yellow-600' },
          { label: 'GST Collected', value: formatCurrency(totals.gst), color: 'text-green-600' },
        ].map(s => (
          <div key={s.label} className="card p-4">
            <p className="text-xs text-gray-500 font-semibold uppercase">{s.label}</p>
            <p className={`text-xl font-bold mt-1 ${s.color}`}>{s.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="card p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-48">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input className="input-field pl-8" placeholder="Search invoice #, customer..." value={filters.search} onChange={e => setFilters(p => ({...p, search: e.target.value}))} />
        </div>
        <select className="input-field w-auto" value={filters.status} onChange={e => setFilters(p => ({...p, status: e.target.value}))}>
          <option value="">All Status</option>
          <option value="draft">Draft</option>
          <option value="posted">Posted</option>
          <option value="paid">Paid</option>
          <option value="overdue">Overdue</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <input type="date" className="input-field w-auto" value={filters.from_date} onChange={e => setFilters(p => ({...p, from_date: e.target.value}))} />
        <input type="date" className="input-field w-auto" value={filters.to_date} onChange={e => setFilters(p => ({...p, to_date: e.target.value}))} />
      </div>

      {/* Table */}
      <div className="table-container">
        <table className="table">
          <thead>
            <tr>
              <th>Invoice #</th>
              <th>Date</th>
              <th>Customer</th>
              <th>GSTIN</th>
              <th className="text-right">Amount</th>
              <th className="text-right">GST</th>
              <th className="text-right">Outstanding</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={9} className="text-center py-8"><div className="inline-block w-6 h-6 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" /></td></tr>
            ) : invoices.length === 0 ? (
              <tr><td colSpan={9} className="text-center py-12 text-gray-400">
                <p className="text-lg mb-2">No invoices found</p>
                <Link to="/sales/invoices/new" className="btn-primary inline-flex">Create First Invoice</Link>
              </td></tr>
            ) : invoices.map(inv => (
              <tr key={inv.id}>
                <td className="font-mono font-semibold text-primary-600">{inv.invoice_number}</td>
                <td className="text-gray-500 whitespace-nowrap">{formatDate(inv.invoice_date)}</td>
                <td className="font-medium max-w-xs truncate">{inv.customer_name}</td>
                <td className="font-mono text-xs text-gray-500">{inv.customer_gstin || '—'}</td>
                <td className="text-right tabular-nums font-semibold">{formatCurrency(inv.total_amount)}</td>
                <td className="text-right tabular-nums text-gray-600">{formatCurrency((inv.cgst_amount || 0) + (inv.sgst_amount || 0) + (inv.igst_amount || 0))}</td>
                <td className={`text-right tabular-nums font-semibold ${inv.balance_due > 0 ? 'text-red-600' : 'text-green-600'}`}>{formatCurrency(inv.balance_due)}</td>
                <td><span className={getStatusBadge(inv.status)}>{inv.status}</span></td>
                <td>
                  <div className="flex items-center gap-1">
                    <Link to={`/sales/invoices/${inv.id}/edit`} className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-primary-600" title="Edit">
                      <Edit size={13} />
                    </Link>
                    {inv.status === 'draft' && (
                      <button onClick={() => markStatus(inv.id, 'posted')} className="p-1.5 rounded hover:bg-blue-50 text-gray-500 hover:text-blue-600" title="Post">
                        <CheckCircle size={13} />
                      </button>
                    )}
                    {(inv.status === 'posted' || inv.status === 'overdue') && (
                      <button onClick={() => markStatus(inv.id, 'paid', inv.total_amount)} className="p-1.5 rounded hover:bg-green-50 text-gray-500 hover:text-green-600" title="Mark Paid">
                        <CheckCircle size={13} />
                      </button>
                    )}
                    {inv.status === 'draft' && (
                      <button onClick={() => deleteInvoice(inv.id)} className="p-1.5 rounded hover:bg-red-50 text-gray-500 hover:text-red-500" title="Delete">
                        <Trash2 size={13} />
                      </button>
                    )}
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
