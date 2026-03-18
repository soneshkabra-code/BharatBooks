import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import api, { formatCurrency, formatDate, thisMonthRange } from '../../utils/api';
import { Search } from 'lucide-react';

const CATEGORIES = ['All', 'Sales Receipt', 'Interest Income', 'Salary', 'Rent', 'Electricity', 'Telephone / Internet', 'Bank Charges', 'GST Payment', 'TDS Payment', 'Professional Fees', 'Vendor Payment', 'Fuel', 'Travel', 'EMI / Loan', 'Transfer Out', 'Transfer In', 'Uncategorized'];

export default function BankTransactions() {
  const { currentCompany } = useApp();
  const [transactions, setTransactions] = useState([]);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ bank_account_id: '', category: '', search: '', ...thisMonthRange() });
  const [summary, setSummary] = useState(null);

  const load = async () => {
    if (!currentCompany) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ company_id: currentCompany.id });
      if (filters.bank_account_id) params.set('bank_account_id', filters.bank_account_id);
      if (filters.category && filters.category !== 'All') params.set('category', filters.category);
      if (filters.search) params.set('search', filters.search);
      if (filters.from) params.set('from_date', filters.from);
      if (filters.to) params.set('to_date', filters.to);
      const [txns, sum] = await Promise.all([
        api.get(`/banking/transactions?${params}`),
        api.get(`/banking/summary?${params}`)
      ]);
      setTransactions(txns);
      setSummary(sum);
    } finally { setLoading(false); }
  };

  useEffect(() => {
    if (!currentCompany) return;
    api.get(`/masters/bank-accounts?company_id=${currentCompany.id}`).then(setBankAccounts);
  }, [currentCompany?.id]);

  useEffect(() => { load(); }, [currentCompany?.id, filters]);

  return (
    <div className="space-y-5 fade-in">
      <div className="page-header">
        <div><h1 className="page-title">Bank Transactions</h1><p className="page-subtitle">All bank transactions with auto-categorization</p></div>
      </div>

      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { l: 'Total Credits', v: formatCurrency(summary.total_credits||0), c: 'text-green-600' },
            { l: 'Total Debits', v: formatCurrency(summary.total_debits||0), c: 'text-red-600' },
            { l: 'Net Flow', v: formatCurrency(summary.net_flow||0), c: summary.net_flow >= 0 ? 'text-green-600' : 'text-red-600' },
            { l: 'Transactions', v: summary.transaction_count || 0, c: 'text-blue-600' },
          ].map(s => <div key={s.l} className="card p-4"><p className="text-xs text-gray-500 uppercase font-semibold">{s.l}</p><p className={`text-xl font-bold mt-1 ${s.c}`}>{s.v}</p></div>)}
        </div>
      )}

      <div className="card p-4 flex flex-wrap gap-3">
        <select className="input-field w-auto" value={filters.bank_account_id} onChange={e => setFilters(p=>({...p,bank_account_id:e.target.value}))}>
          <option value="">All Accounts</option>
          {bankAccounts.map(a => <option key={a.id} value={a.id}>{a.account_name}</option>)}
        </select>
        <select className="input-field w-auto" value={filters.category} onChange={e => setFilters(p=>({...p,category:e.target.value}))}>
          {CATEGORIES.map(c => <option key={c}>{c}</option>)}
        </select>
        <input type="date" className="input-field w-auto" value={filters.from} onChange={e => setFilters(p=>({...p,from:e.target.value}))} />
        <input type="date" className="input-field w-auto" value={filters.to} onChange={e => setFilters(p=>({...p,to:e.target.value}))} />
        <div className="relative flex-1 min-w-40">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input className="input-field pl-8" placeholder="Search..." value={filters.search} onChange={e => setFilters(p=>({...p,search:e.target.value}))} />
        </div>
      </div>

      <div className="table-container">
        <table className="table">
          <thead><tr><th>Date</th><th>Description</th><th>Account</th><th>Reference</th><th className="text-right">Credit</th><th className="text-right">Debit</th><th className="text-right">Balance</th><th>Category</th><th>Reconciled</th></tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={9} className="text-center py-8"><div className="inline-block w-6 h-6 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" /></td></tr>
            : transactions.length === 0 ? <tr><td colSpan={9} className="text-center py-10 text-gray-400">No transactions found. Upload a bank statement to get started.</td></tr>
            : transactions.map(txn => (
              <tr key={txn.id}>
                <td className="whitespace-nowrap text-sm">{formatDate(txn.transaction_date)}</td>
                <td className="max-w-xs"><p className="text-sm truncate">{txn.description}</p></td>
                <td className="text-xs text-gray-500">{txn.account_name}</td>
                <td className="font-mono text-xs text-gray-400">{txn.reference||'—'}</td>
                <td className="text-right tabular-nums text-green-600 font-medium">{txn.credit > 0 ? formatCurrency(txn.credit) : ''}</td>
                <td className="text-right tabular-nums text-red-600 font-medium">{txn.debit > 0 ? formatCurrency(txn.debit) : ''}</td>
                <td className="text-right tabular-nums text-xs text-gray-500">{txn.balance ? formatCurrency(txn.balance) : ''}</td>
                <td>
                  <select className="text-xs border border-gray-200 rounded px-1 py-0.5 w-32"
                    value={txn.category || ''} onChange={e => { api.put(`/banking/transactions/${txn.id}`, { category: e.target.value }); setTransactions(prev => prev.map(t => t.id === txn.id ? {...t, category: e.target.value} : t)); }}>
                    {CATEGORIES.slice(1).map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </td>
                <td>{txn.is_reconciled ? <span className="badge-green">✓</span> : <span className="badge-gray">Pending</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
