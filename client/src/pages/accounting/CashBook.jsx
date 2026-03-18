import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import api, { formatCurrency, formatDate, currentFinancialYear } from '../../utils/api';
import { useReactToPrint } from 'react-to-print';
import toast from 'react-hot-toast';
import { Printer, RefreshCw, BookOpen } from 'lucide-react';

export default function CashBook() {
  const { currentCompany } = useApp();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [dates, setDates] = useState(currentFinancialYear());
  const [paymentMode, setPaymentMode] = useState('cash');
  const printRef = useRef();
  const handlePrint = useReactToPrint({ content: () => printRef.current });

  const load = async () => {
    if (!currentCompany) return;
    setLoading(true);
    try {
      setData(await api.get(`/accounting/cash-book?company_id=${currentCompany.id}&from_date=${dates.from}&to_date=${dates.to}&payment_mode=${paymentMode}`));
    } catch { toast.error('Failed to load cash book'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [currentCompany?.id, dates, paymentMode]);

  return (
    <div className="space-y-5 fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Cash Book</h1>
          <p className="page-subtitle">All cash & bank receipts and payments</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <select className="input-field w-auto" value={paymentMode} onChange={e => setPaymentMode(e.target.value)}>
            <option value="cash">Cash Book</option>
            <option value="bank_transfer">Bank Book</option>
            <option value="cheque">Cheque Book</option>
            <option value="upi">UPI Transactions</option>
          </select>
          <input type="date" className="input-field w-auto" value={dates.from} onChange={e => setDates(p => ({ ...p, from: e.target.value }))} />
          <span className="self-center text-gray-400">to</span>
          <input type="date" className="input-field w-auto" value={dates.to} onChange={e => setDates(p => ({ ...p, to: e.target.value }))} />
          <button onClick={load} className="btn-secondary btn-sm"><RefreshCw size={14} /></button>
          <button onClick={handlePrint} className="btn-secondary btn-sm no-print"><Printer size={14} />Print</button>
        </div>
      </div>

      {data && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="card p-4 bg-gray-50">
              <div className="text-xs text-gray-500 uppercase font-semibold">Opening Balance</div>
              <div className={`text-xl font-bold mt-1 ${data.opening_balance >= 0 ? 'text-gray-800' : 'text-red-600'}`}>{formatCurrency(data.opening_balance)}</div>
            </div>
            <div className="card p-4 bg-green-50 border-green-200">
              <div className="text-xs text-green-600 uppercase font-semibold">Total Receipts</div>
              <div className="text-xl font-bold text-green-700 mt-1">{formatCurrency(data.total_receipts)}</div>
            </div>
            <div className="card p-4 bg-red-50 border-red-200">
              <div className="text-xs text-red-500 uppercase font-semibold">Total Payments</div>
              <div className="text-xl font-bold text-red-700 mt-1">{formatCurrency(data.total_payments)}</div>
            </div>
            <div className={`card p-4 ${data.closing_balance >= 0 ? 'bg-blue-50 border-blue-200' : 'bg-red-50 border-red-200'}`}>
              <div className="text-xs text-blue-600 uppercase font-semibold">Closing Balance</div>
              <div className={`text-xl font-bold mt-1 ${data.closing_balance >= 0 ? 'text-blue-700' : 'text-red-700'}`}>{formatCurrency(data.closing_balance)}</div>
            </div>
          </div>

          <div className="card" ref={printRef}>
            <div className="p-4 border-b">
              <h3 className="font-bold text-gray-800">{paymentMode === 'cash' ? 'Cash Book' : paymentMode === 'bank_transfer' ? 'Bank Book' : 'Transaction Book'} — {dates.from} to {dates.to}</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th className="px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Date</th>
                    <th className="px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Ref</th>
                    <th className="px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Particulars</th>
                    <th className="px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Type</th>
                    <th className="px-3 py-3 text-right text-xs font-semibold text-green-600 uppercase">Receipts (Dr)</th>
                    <th className="px-3 py-3 text-right text-xs font-semibold text-red-500 uppercase">Payments (Cr)</th>
                    <th className="px-3 py-3 text-right text-xs font-semibold text-gray-500 uppercase">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  <tr className="bg-gray-50 font-semibold">
                    <td className="px-3 py-2 text-gray-500" colSpan="4">Opening Balance</td>
                    <td className="px-3 py-2 text-right text-green-700">{data.opening_balance > 0 ? formatCurrency(data.opening_balance) : '—'}</td>
                    <td className="px-3 py-2 text-right text-red-600">{data.opening_balance < 0 ? formatCurrency(Math.abs(data.opening_balance)) : '—'}</td>
                    <td className="px-3 py-2 text-right font-bold">{formatCurrency(data.opening_balance)}</td>
                  </tr>
                  {loading ? (
                    <tr><td colSpan="7" className="px-4 py-6 text-center text-gray-400">Loading...</td></tr>
                  ) : data.transactions.length === 0 ? (
                    <tr><td colSpan="7" className="px-4 py-8 text-center"><BookOpen size={32} className="mx-auto text-gray-200 mb-2" /><p className="text-gray-400">No transactions in this period</p></td></tr>
                  ) : data.transactions.map((txn, idx) => (
                    <tr key={idx} className="hover:bg-gray-50">
                      <td className="px-3 py-2 text-gray-600 whitespace-nowrap">{formatDate(txn.date)}</td>
                      <td className="px-3 py-2 font-mono text-xs text-gray-500">{txn.ref}</td>
                      <td className="px-3 py-2 text-gray-800">{txn.party}</td>
                      <td className="px-3 py-2 text-gray-500 text-xs">{txn.type}</td>
                      <td className="px-3 py-2 text-right text-green-700 font-medium">{txn.receipts > 0 ? formatCurrency(txn.receipts) : '—'}</td>
                      <td className="px-3 py-2 text-right text-red-600 font-medium">{txn.payments > 0 ? formatCurrency(txn.payments) : '—'}</td>
                      <td className={`px-3 py-2 text-right font-semibold ${txn.balance >= 0 ? 'text-gray-800' : 'text-red-600'}`}>{formatCurrency(txn.balance)}</td>
                    </tr>
                  ))}
                  <tr className="bg-gray-100 font-bold border-t-2 border-gray-300">
                    <td colSpan="4" className="px-3 py-2 text-gray-700">Closing Balance</td>
                    <td className="px-3 py-2 text-right text-green-700">{formatCurrency(data.total_receipts)}</td>
                    <td className="px-3 py-2 text-right text-red-600">{formatCurrency(data.total_payments)}</td>
                    <td className={`px-3 py-2 text-right ${data.closing_balance >= 0 ? 'text-blue-700' : 'text-red-700'}`}>{formatCurrency(data.closing_balance)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
