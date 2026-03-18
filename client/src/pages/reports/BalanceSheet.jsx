import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import api, { formatCurrency, today } from '../../utils/api';
import toast from 'react-hot-toast';
import { RefreshCw } from 'lucide-react';

export default function BalanceSheet() {
  const { currentCompany } = useApp();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [asOf, setAsOf] = useState(today());

  const load = async () => {
    if (!currentCompany) return;
    setLoading(true);
    try { setData(await api.get(`/reports/balance-sheet?company_id=${currentCompany.id}&as_of_date=${asOf}`)); }
    catch { toast.error('Failed to load'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [currentCompany?.id, asOf]);

  const Row = ({ label, amount, bold, indent, positive }) => (
    <div className={`flex justify-between py-1.5 ${indent ? 'pl-6' : ''} ${bold ? 'font-bold text-gray-900 border-t' : 'text-gray-700'}`}>
      <span className="text-sm">{label}</span>
      <span className={`tabular-nums text-sm ${bold ? 'font-bold' : ''} ${positive === true ? 'text-green-700' : positive === false ? 'text-red-700' : ''}`}>{formatCurrency(amount || 0)}</span>
    </div>
  );

  return (
    <div className="space-y-5 fade-in">
      <div className="page-header">
        <div><h1 className="page-title">Balance Sheet</h1><p className="page-subtitle">Financial position as on {asOf}</p></div>
        <div className="flex gap-2">
          <input type="date" className="input-field w-auto" value={asOf} onChange={e => setAsOf(e.target.value)} />
          <button onClick={load} className="btn-secondary btn-sm"><RefreshCw size={14} /></button>
        </div>
      </div>

      {data && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Assets */}
          <div className="card">
            <div className="card-header bg-blue-50"><h3 className="font-bold text-blue-800">ASSETS</h3></div>
            <div className="p-4">
              <p className="text-xs font-bold text-gray-500 uppercase mb-2">Current Assets</p>
              <Row label="Cash & Bank Balances" amount={data.assets?.current?.cash_and_bank} />
              <Row label="Accounts Receivable (Debtors)" amount={data.assets?.current?.accounts_receivable} />
              <Row label="GST Input Tax Credit" amount={data.assets?.current?.gst_itc} />
              <Row label="Total Current Assets" amount={data.assets?.current?.total} bold positive={true} />
              <div className="mt-4 pt-4 border-t-2">
                <Row label="TOTAL ASSETS" amount={data.assets?.total_assets} bold positive={true} />
              </div>
            </div>
          </div>

          {/* Liabilities + Equity */}
          <div className="card">
            <div className="card-header bg-red-50"><h3 className="font-bold text-red-800">LIABILITIES & EQUITY</h3></div>
            <div className="p-4">
              <p className="text-xs font-bold text-gray-500 uppercase mb-2">Current Liabilities</p>
              <Row label="Accounts Payable (Creditors)" amount={data.liabilities?.current?.accounts_payable} />
              <Row label="GST Payable" amount={data.liabilities?.current?.gst_payable} />
              <Row label="Total Current Liabilities" amount={data.liabilities?.current?.total} bold positive={false} />

              <p className="text-xs font-bold text-gray-500 uppercase mb-2 mt-4">Owner's Equity</p>
              <Row label="Retained Earnings / Net Profit" amount={data.equity?.retained_earnings} positive={data.equity?.retained_earnings >= 0} />
              <Row label="Total Equity" amount={data.equity?.total_equity} bold positive={data.equity?.total_equity >= 0} />

              <div className="mt-4 pt-4 border-t-2">
                <Row label="TOTAL LIABILITIES + EQUITY" amount={(data.liabilities?.total_liabilities || 0) + (data.equity?.total_equity || 0)} bold />
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="card p-4 bg-gray-50">
        <p className="text-xs text-gray-500">⚠️ This is a simplified balance sheet based on invoices, bills, and bank transactions. For a complete and audited balance sheet, please work with your Chartered Accountant.</p>
      </div>
    </div>
  );
}
