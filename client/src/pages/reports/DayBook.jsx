import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import api, { formatCurrency, formatDate, today, downloadExcel } from '../../utils/api';
import { useReactToPrint } from 'react-to-print';
import toast from 'react-hot-toast';
import { Printer, RefreshCw, BookOpen, FileSpreadsheet } from 'lucide-react';

const VOUCHER_COLORS = {
  'Sales Invoice': 'badge-green', 'Purchase Bill': 'badge-blue', 'Credit Note': 'badge-yellow',
  'Expense': 'badge-red', 'Other Income': 'badge-purple', 'Journal Entry': 'badge-gray',
};

export default function DayBook() {
  const { currentCompany } = useApp();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [dates, setDates] = useState({ from: today(), to: today() });
  const printRef = useRef();
  const handlePrint = useReactToPrint({ content: () => printRef.current });

  const load = async () => {
    if (!currentCompany) return;
    setLoading(true);
    try { setData(await api.get(`/accounting/day-book?company_id=${currentCompany.id}&from_date=${dates.from}&to_date=${dates.to}`)); }
    catch { toast.error('Failed to load day book'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [currentCompany?.id, dates]);

  const total = data?.transactions?.reduce((s, t) => s + (t.amount || 0), 0) || 0;

  return (
    <div className="space-y-5 fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Day Book</h1>
          <p className="page-subtitle">All transactions for a date range — like Tally Day Book</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <input type="date" className="input-field w-auto" value={dates.from} onChange={e => setDates(p => ({ ...p, from: e.target.value }))} />
          <span className="self-center text-gray-400">to</span>
          <input type="date" className="input-field w-auto" value={dates.to} onChange={e => setDates(p => ({ ...p, to: e.target.value }))} />
          <button onClick={load} className="btn-secondary btn-sm"><RefreshCw size={14} /></button>
          <button onClick={handlePrint} className="btn-secondary btn-sm no-print"><Printer size={14} />Print</button>
          <button onClick={() => downloadExcel(`/excel/day-book?company_id=${currentCompany?.id}&from_date=${dates.from}&to_date=${dates.to}`, `DayBook_${dates.from}_${dates.to}.xlsx`).catch(() => toast.error('Export failed'))} className="btn-secondary btn-sm no-print"><FileSpreadsheet size={14} />Excel</button>
        </div>
      </div>

      {data && (
        <div className="card p-3 bg-blue-50 border-blue-200 flex gap-6 text-sm">
          <div><span className="text-blue-500">Period:</span> <span className="font-semibold">{dates.from} to {dates.to}</span></div>
          <div><span className="text-blue-500">Total Transactions:</span> <span className="font-semibold">{data.total}</span></div>
          <div><span className="text-blue-500">Total Value:</span> <span className="font-bold text-blue-800">{formatCurrency(total)}</span></div>
        </div>
      )}

      <div className="card" ref={printRef}>
        {data?.transactions?.length > 0 && (
          <div className="p-3 border-b print-only">
            <h2 className="font-bold text-lg">{currentCompany?.name} — Day Book ({dates.from} to {dates.to})</h2>
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Date</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Voucher No.</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Type</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Party / Description</th>
                <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase">Amount</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr><td colSpan="6" className="px-4 py-8 text-center text-gray-400">Loading...</td></tr>
              ) : !data || data.transactions.length === 0 ? (
                <tr><td colSpan="6" className="px-4 py-12 text-center">
                  <BookOpen size={40} className="mx-auto text-gray-200 mb-2" />
                  <p className="text-gray-400">No transactions found for this period.</p>
                </td></tr>
              ) : data.transactions.map((txn, idx) => (
                <tr key={idx} className="hover:bg-gray-50">
                  <td className="px-4 py-2 text-gray-600 whitespace-nowrap">{formatDate(txn.date)}</td>
                  <td className="px-4 py-2 font-mono text-primary-700 font-semibold">{txn.voucher_no || '—'}</td>
                  <td className="px-4 py-2"><span className={`badge ${VOUCHER_COLORS[txn.voucher_type] || 'badge-gray'} text-xs`}>{txn.voucher_type}</span></td>
                  <td className="px-4 py-2 text-gray-800 max-w-xs truncate">{txn.party}</td>
                  <td className="px-4 py-2 text-right font-semibold text-gray-900">{formatCurrency(txn.amount)}</td>
                  <td className="px-4 py-2"><span className="text-xs text-gray-500 capitalize">{txn.status}</span></td>
                </tr>
              ))}
            </tbody>
            {data?.transactions?.length > 0 && (
              <tfoot className="bg-gray-50 border-t-2 font-bold">
                <tr>
                  <td colSpan="4" className="px-4 py-2 text-right">Total</td>
                  <td className="px-4 py-2 text-right text-gray-900">{formatCurrency(total)}</td>
                  <td></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
