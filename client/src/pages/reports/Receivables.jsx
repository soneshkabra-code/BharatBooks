import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import api, { formatCurrency, formatDate, today } from '../../utils/api';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { AlertTriangle, Phone, Mail } from 'lucide-react';

export default function Receivables() {
  const { currentCompany } = useApp();
  const [data, setData] = useState(null);
  const [asOf, setAsOf] = useState(today());

  useEffect(() => {
    if (!currentCompany) return;
    api.get(`/reports/outstanding-receivables?company_id=${currentCompany.id}&as_of_date=${asOf}`).then(setData);
  }, [currentCompany?.id, asOf]);

  const agingData = data ? [
    { name: 'Current', amount: data.aging?.current || 0, color: '#10b981' },
    { name: '1-30 days', amount: data.aging?.upto_30 || 0, color: '#f59e0b' },
    { name: '31-60 days', amount: data.aging?.upto_60 || 0, color: '#f97316' },
    { name: '61-90 days', amount: data.aging?.upto_90 || 0, color: '#ef4444' },
    { name: '>90 days', amount: data.aging?.above_90 || 0, color: '#7c3aed' },
  ] : [];

  return (
    <div className="space-y-5 fade-in">
      <div className="page-header">
        <div><h1 className="page-title">Outstanding Receivables</h1><p className="page-subtitle">Aging analysis of unpaid invoices</p></div>
        <input type="date" className="input-field w-auto" value={asOf} onChange={e => setAsOf(e.target.value)} />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {agingData.map(bucket => (
          <div key={bucket.name} className="card p-4 text-center" style={{ borderTop: `3px solid ${bucket.color}` }}>
            <p className="text-xs text-gray-500 font-semibold">{bucket.name}</p>
            <p className="text-lg font-bold mt-1" style={{ color: bucket.color }}>{formatCurrency(bucket.amount)}</p>
          </div>
        ))}
      </div>

      {data && agingData.some(b => b.amount > 0) && (
        <div className="card">
          <div className="card-header"><h3 className="font-bold">Aging Chart</h3><span className="font-bold text-red-600">Total Outstanding: {formatCurrency(data.total)}</span></div>
          <div className="p-4">
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={agingData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `₹${(v/1000).toFixed(0)}K`} />
                <Tooltip formatter={v => formatCurrency(v)} />
                <Bar dataKey="amount" radius={[4,4,0,0]}>
                  {agingData.map((entry, index) => <Cell key={index} fill={entry.color} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="table-container">
        <table className="table">
          <thead><tr><th>Invoice #</th><th>Customer</th><th>Invoice Date</th><th>Due Date</th><th className="text-right">Amount</th><th className="text-right">Outstanding</th><th>Overdue</th><th>Contact</th></tr></thead>
          <tbody>
            {!data?.invoices?.length ? <tr><td colSpan={8} className="text-center py-8 text-gray-400">No outstanding receivables</td></tr>
            : data.invoices.map(inv => (
              <tr key={inv.id}>
                <td className="font-mono font-semibold text-primary-600">{inv.invoice_number}</td>
                <td className="font-medium">{inv.customer_name}</td>
                <td className="text-sm text-gray-500">{formatDate(inv.invoice_date)}</td>
                <td className="text-sm text-gray-500">{formatDate(inv.due_date)}</td>
                <td className="text-right tabular-nums">{formatCurrency(inv.total_amount)}</td>
                <td className="text-right tabular-nums font-bold text-red-600">{formatCurrency(inv.balance_due)}</td>
                <td>
                  {inv.overdue_days > 0 ? (
                    <span className={`badge ${inv.overdue_days > 90 ? 'badge-red' : inv.overdue_days > 30 ? 'badge-orange' : 'badge-yellow'}`}>
                      <AlertTriangle size={10} className="mr-1" />{inv.overdue_days}d
                    </span>
                  ) : <span className="badge-green">Current</span>}
                </td>
                <td>
                  <div className="flex gap-1">
                    {inv.customer_phone && <a href={`tel:${inv.customer_phone}`} className="p-1.5 rounded hover:bg-gray-100 text-gray-400 hover:text-blue-600"><Phone size={12} /></a>}
                    {inv.customer_email && <a href={`mailto:${inv.customer_email}`} className="p-1.5 rounded hover:bg-gray-100 text-gray-400 hover:text-blue-600"><Mail size={12} /></a>}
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
