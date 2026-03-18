import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import api, { formatCurrency, formatDate, currentFinancialYear, downloadExcel } from '../../utils/api';
import { useReactToPrint } from 'react-to-print';
import toast from 'react-hot-toast';
import { Printer, RefreshCw, BookOpen, Search, FileSpreadsheet } from 'lucide-react';

export default function Ledger() {
  const { currentCompany } = useApp();
  const [data, setData] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedAccount, setSelectedAccount] = useState('');
  const [ledgerType, setLedgerType] = useState('account'); // 'account' | 'customer' | 'vendor'
  const [dates, setDates] = useState(currentFinancialYear());
  const printRef = useRef();
  const handlePrint = useReactToPrint({ content: () => printRef.current });

  const loadMasters = async () => {
    if (!currentCompany) return;
    try {
      const [a, c, v] = await Promise.all([
        api.get(`/accounting/accounts?company_id=${currentCompany.id}`),
        api.get(`/masters/customers?company_id=${currentCompany.id}`),
        api.get(`/masters/vendors?company_id=${currentCompany.id}`)
      ]);
      setAccounts(a);
      setCustomers(c);
      setVendors(v);
    } catch {}
  };

  useEffect(() => { loadMasters(); }, [currentCompany?.id]);

  const load = async () => {
    if (!currentCompany || !selectedAccount) return;
    setLoading(true);
    try {
      if (ledgerType === 'account') {
        setData(await api.get(`/accounting/ledger?company_id=${currentCompany.id}&account_id=${selectedAccount}&from_date=${dates.from}&to_date=${dates.to}`));
      } else if (ledgerType === 'customer') {
        const rows = await api.get(`/reports/customer-ledger?company_id=${currentCompany.id}&customer_id=${selectedAccount}&from_date=${dates.from}&to_date=${dates.to}`);
        setData({ type: 'customer', transactions: rows });
      } else {
        const rows = await api.get(`/reports/vendor-ledger?company_id=${currentCompany.id}&vendor_id=${selectedAccount}&from_date=${dates.from}&to_date=${dates.to}`);
        setData({ type: 'vendor', transactions: rows });
      }
    } catch { toast.error('Failed to load ledger'); }
    finally { setLoading(false); }
  };

  useEffect(() => { if (selectedAccount) load(); else setData(null); }, [selectedAccount, dates]);

  const accountName = ledgerType === 'account'
    ? accounts.find(a => a.id == selectedAccount)?.name
    : ledgerType === 'customer'
    ? customers.find(c => c.id == selectedAccount)?.name
    : vendors.find(v => v.id == selectedAccount)?.name;

  return (
    <div className="space-y-5 fade-in">
      <div className="page-header">
        <div><h1 className="page-title">Ledger</h1><p className="page-subtitle">Account-wise or party-wise ledger with running balance</p></div>
        <div className="flex gap-2 flex-wrap items-center">
          <input type="date" className="input-field w-auto" value={dates.from} onChange={e => setDates(p => ({ ...p, from: e.target.value }))} />
          <span className="self-center text-gray-400">to</span>
          <input type="date" className="input-field w-auto" value={dates.to} onChange={e => setDates(p => ({ ...p, to: e.target.value }))} />
          {selectedAccount && <button onClick={handlePrint} className="btn-secondary btn-sm no-print"><Printer size={14} />Print</button>}
          {selectedAccount && ledgerType === 'account' && <button onClick={() => downloadExcel(`/excel/ledger?company_id=${currentCompany?.id}&account_id=${selectedAccount}&from_date=${dates.from}&to_date=${dates.to}`, `Ledger_${accountName || selectedAccount}_${dates.from}.xlsx`).catch(() => toast.error('Export failed'))} className="btn-secondary btn-sm no-print"><FileSpreadsheet size={14} />Excel</button>}
        </div>
      </div>

      <div className="card p-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="form-label">Ledger Type</label>
            <div className="flex gap-2">
              {[['account', 'Account Ledger'], ['customer', 'Customer Ledger'], ['vendor', 'Vendor Ledger']].map(([val, label]) => (
                <button key={val} onClick={() => { setLedgerType(val); setSelectedAccount(''); setData(null); }}
                  className={`px-3 py-2 rounded-lg text-sm font-medium border transition-colors ${ledgerType === val ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-gray-600 border-gray-200 hover:border-primary-400'}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="form-label">Select {ledgerType === 'account' ? 'Account' : ledgerType === 'customer' ? 'Customer' : 'Vendor'}</label>
            <select className="input-field" value={selectedAccount} onChange={e => setSelectedAccount(e.target.value)}>
              <option value="">-- Select --</option>
              {ledgerType === 'account' && ['asset','liability','equity','income','expense'].map(type => (
                <optgroup key={type} label={type.charAt(0).toUpperCase() + type.slice(1)}>
                  {accounts.filter(a => (a.type || '').toLowerCase() === type).map(a => <option key={a.id} value={a.id}>{a.code} - {a.name}</option>)}
                </optgroup>
              ))}
              {ledgerType === 'customer' && customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              {ledgerType === 'vendor' && vendors.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
          </div>
        </div>
      </div>

      {!selectedAccount ? (
        <div className="card p-12 text-center">
          <BookOpen size={48} className="mx-auto text-gray-200 mb-3" />
          <p className="text-gray-400">Select a ledger account or party to view transactions</p>
        </div>
      ) : (
        <div className="card" ref={printRef}>
          <div className="p-4 border-b">
            <h3 className="font-bold text-gray-900 text-lg">{accountName}</h3>
            {data && ledgerType === 'account' && (
              <div className="flex gap-6 mt-1 text-sm">
                <span className="text-gray-500">Opening Balance: <span className={`font-semibold ${data.opening_balance >= 0 ? 'text-gray-800' : 'text-red-600'}`}>{formatCurrency(data.opening_balance)}</span></span>
                <span className="text-gray-500">Closing Balance: <span className={`font-semibold ${data.closing_balance >= 0 ? 'text-gray-800' : 'text-red-600'}`}>{formatCurrency(data.closing_balance)}</span></span>
              </div>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Date</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Voucher</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Particulars</th>
                  {ledgerType === 'account' ? (
                    <>
                      <th className="px-4 py-3 text-right text-xs font-semibold text-blue-600 uppercase">Debit</th>
                      <th className="px-4 py-3 text-right text-xs font-semibold text-green-600 uppercase">Credit</th>
                    </>
                  ) : (
                    <>
                      <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase">Debit</th>
                      <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase">Credit</th>
                    </>
                  )}
                  <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  <tr><td colSpan="7" className="px-4 py-8 text-center text-gray-400">Loading...</td></tr>
                ) : ledgerType === 'account' ? (
                  <>
                    <tr className="bg-gray-50 font-semibold">
                      <td colSpan="3" className="px-4 py-2 text-gray-500">Opening Balance</td>
                      <td className="px-4 py-2 text-right text-blue-700">{data?.opening_balance > 0 ? formatCurrency(data.opening_balance) : '—'}</td>
                      <td className="px-4 py-2 text-right text-green-700">{data?.opening_balance < 0 ? formatCurrency(Math.abs(data.opening_balance)) : '—'}</td>
                      <td className="px-4 py-2 text-right font-bold">{formatCurrency(data?.opening_balance || 0)}</td>
                    </tr>
                    {data?.transactions?.length === 0 ? (
                      <tr><td colSpan="7" className="px-4 py-6 text-center text-gray-400">No transactions in this period</td></tr>
                    ) : data?.transactions?.map((txn, i) => (
                      <tr key={i} className="hover:bg-gray-50">
                        <td className="px-4 py-2 text-gray-600">{formatDate(txn.date)}</td>
                        <td className="px-4 py-2 font-mono text-xs text-primary-700">{txn.voucher_no}</td>
                        <td className="px-4 py-2 text-gray-700">{txn.narration || txn.line_narration || '—'}</td>
                        <td className="px-4 py-2 text-right text-blue-700">{txn.debit_amount > 0 ? formatCurrency(txn.debit_amount) : '—'}</td>
                        <td className="px-4 py-2 text-right text-green-700">{txn.credit_amount > 0 ? formatCurrency(txn.credit_amount) : '—'}</td>
                        <td className={`px-4 py-2 text-right font-semibold ${txn.balance >= 0 ? 'text-gray-800' : 'text-red-600'}`}>{formatCurrency(txn.balance)}</td>
                      </tr>
                    ))}
                    <tr className="bg-gray-50 font-bold border-t-2">
                      <td colSpan="3" className="px-4 py-2 text-right text-gray-700">Closing Balance</td>
                      <td className="px-4 py-2 text-right text-blue-700">{formatCurrency(data?.transactions?.reduce((s, t) => s + (t.debit_amount || 0), 0) || 0)}</td>
                      <td className="px-4 py-2 text-right text-green-700">{formatCurrency(data?.transactions?.reduce((s, t) => s + (t.credit_amount || 0), 0) || 0)}</td>
                      <td className={`px-4 py-2 text-right ${(data?.closing_balance || 0) >= 0 ? 'text-gray-900' : 'text-red-700'}`}>{formatCurrency(data?.closing_balance || 0)}</td>
                    </tr>
                  </>
                ) : (
                  // Customer / Vendor ledger
                  data?.transactions?.length === 0 ? (
                    <tr><td colSpan="7" className="px-4 py-6 text-center text-gray-400">No transactions</td></tr>
                  ) : data?.transactions?.map((txn, i) => (
                    <tr key={i} className="hover:bg-gray-50">
                      <td className="px-4 py-2 text-gray-600">{formatDate(txn.date)}</td>
                      <td className="px-4 py-2 font-mono text-primary-700">{txn.number}</td>
                      <td className="px-4 py-2 text-gray-700">{txn.type}</td>
                      <td className="px-4 py-2 text-right text-blue-700">{txn.debit > 0 ? formatCurrency(txn.debit) : '—'}</td>
                      <td className="px-4 py-2 text-right text-green-700">{txn.credit > 0 ? formatCurrency(txn.credit) : '—'}</td>
                      <td className={`px-4 py-2 text-right font-semibold ${(txn.balance || 0) >= 0 ? 'text-gray-800' : 'text-red-600'}`}>{formatCurrency(txn.balance || 0)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
