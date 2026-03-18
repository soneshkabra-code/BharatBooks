import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import api, { formatCurrency, formatDate, today } from '../../utils/api';
import { AlertTriangle, Phone } from 'lucide-react';

export default function Payables() {
  const { currentCompany } = useApp();
  const [data, setData] = useState(null);
  const [asOf, setAsOf] = useState(today());

  useEffect(() => {
    if (!currentCompany) return;
    api.get(`/reports/outstanding-payables?company_id=${currentCompany.id}&as_of_date=${asOf}`).then(setData);
  }, [currentCompany?.id, asOf]);

  const agingData = data ? [
    { name: 'Current', amount: data.aging?.current || 0 },
    { name: '1-30 days', amount: data.aging?.upto_30 || 0 },
    { name: '31-60 days', amount: data.aging?.upto_60 || 0 },
    { name: '61-90 days', amount: data.aging?.upto_90 || 0 },
    { name: '>90 days', amount: data.aging?.above_90 || 0 },
  ] : [];

  return (
    <div className="space-y-5 fade-in">
      <div className="page-header">
        <div><h1 className="page-title">Outstanding Payables</h1><p className="page-subtitle">Vendor bills pending payment</p></div>
        <input type="date" className="input-field w-auto" value={asOf} onChange={e => setAsOf(e.target.value)} />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {agingData.map((b, i) => {
          const colors = ['text-green-600', 'text-yellow-600', 'text-orange-600', 'text-red-600', 'text-purple-600'];
          const borders = ['border-green-500', 'border-yellow-500', 'border-orange-500', 'border-red-500', 'border-purple-500'];
          return (
            <div key={b.name} className={`card p-4 text-center border-t-4 ${borders[i]}`}>
              <p className="text-xs text-gray-500 font-semibold">{b.name}</p>
              <p className={`text-lg font-bold mt-1 ${colors[i]}`}>{formatCurrency(b.amount)}</p>
            </div>
          );
        })}
      </div>

      <div className="table-container">
        <table className="table">
          <thead><tr><th>Bill #</th><th>Vendor</th><th>Bill Date</th><th>Due Date</th><th className="text-right">Total</th><th className="text-right">Outstanding</th><th>Overdue</th></tr></thead>
          <tbody>
            {!data?.bills?.length ? <tr><td colSpan={7} className="text-center py-8 text-gray-400">No outstanding payables</td></tr>
            : data.bills.map(b => (
              <tr key={b.id}>
                <td className="font-mono font-semibold text-primary-600">{b.bill_number}</td>
                <td className="font-medium">{b.vendor_name}</td>
                <td className="text-sm text-gray-500">{formatDate(b.bill_date)}</td>
                <td className="text-sm text-gray-500">{formatDate(b.due_date)}</td>
                <td className="text-right tabular-nums">{formatCurrency(b.total_amount)}</td>
                <td className="text-right tabular-nums font-bold text-red-600">{formatCurrency(b.balance_due)}</td>
                <td>
                  {b.overdue_days > 0 ? <span className={`badge ${b.overdue_days > 90 ? 'badge-red' : 'badge-yellow'}`}><AlertTriangle size={10} className="mr-1" />{b.overdue_days}d</span>
                  : <span className="badge-green">Current</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
