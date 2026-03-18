import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import api, { formatCurrency, formatDate } from '../../utils/api';
import toast from 'react-hot-toast';
import { Upload, BarChart3, Tag, CheckCircle, AlertTriangle } from 'lucide-react';

const CATEGORIES = ['Sales Receipt', 'Interest Income', 'Dividend', 'Salary', 'Rent', 'Electricity', 'Telephone / Internet', 'Bank Charges', 'GST Payment', 'TDS Payment', 'Professional Fees', 'Insurance', 'Vendor Payment', 'Fuel', 'Travel', 'Food & Entertainment', 'EMI / Loan', 'Investment', 'Cash Withdrawal', 'Cash Deposit', 'Cheque', 'Transfer Out', 'Transfer In', 'Uncategorized'];

export default function BankStatement() {
  const { currentCompany } = useApp();
  const [bankAccounts, setBankAccounts] = useState([]);
  const [selectedAccount, setSelectedAccount] = useState('');
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [result, setResult] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    if (!currentCompany) return;
    api.get(`/masters/bank-accounts?company_id=${currentCompany.id}`).then(accounts => {
      setBankAccounts(accounts);
      if (accounts.length) setSelectedAccount(accounts[0].id);
    });
  }, [currentCompany?.id]);

  const handleUpload = async () => {
    if (!file || !selectedAccount) return toast.error('Select file and bank account');
    setUploading(true);
    setResult(null);
    try {
      const formData = new FormData();
      formData.append('statement', file);
      formData.append('company_id', currentCompany.id);
      formData.append('bank_account_id', selectedAccount);
      const res = await fetch('/api/banking/upload-statement', {
        method: 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
        body: formData
      });
      const data = await res.json();
      if (!res.ok) throw data;
      setResult(data);
      setTransactions(data.transactions || []);
      setSummary(data.summary);
      toast.success(data.message);
    } catch (e) { toast.error(e.error || e.message || 'Upload failed'); }
    finally { setUploading(false); }
  };

  const updateCategory = async (txnId, category) => {
    await api.put(`/banking/transactions/${txnId}`, { category });
    setTransactions(prev => prev.map(t => t.id === txnId ? { ...t, category } : t));
  };

  const sortedCategories = summary ? Object.entries(summary.categories || {}).sort((a, b) => (b[1].credits + b[1].debits) - (a[1].credits + a[1].debits)) : [];

  return (
    <div className="space-y-6 fade-in">
      <div className="page-header">
        <div><h1 className="page-title">Bank Statement Analysis</h1><p className="page-subtitle">Upload CSV/Excel statement — auto-categorization with AI</p></div>
      </div>

      {/* Upload Card */}
      <div className="card">
        <div className="card-header"><h3 className="font-bold flex items-center gap-2"><Upload size={18} />Upload Bank Statement</h3></div>
        <div className="p-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
            <div>
              <label className="label">Bank Account *</label>
              <select className="input-field" value={selectedAccount} onChange={e => setSelectedAccount(e.target.value)}>
                {bankAccounts.length === 0 ? <option>No bank accounts — add one first</option>
                : bankAccounts.map(a => <option key={a.id} value={a.id}>{a.account_name} — {a.bank_name}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="label">Statement File (CSV / XLSX / XLS) *</label>
              <input type="file" accept=".csv,.xlsx,.xls" className="input-field" onChange={e => setFile(e.target.files[0])} />
            </div>
          </div>

          {file && (
            <div className="mb-4 p-3 bg-blue-50 rounded-lg flex items-center gap-3">
              <BarChart3 size={18} className="text-blue-600" />
              <div className="flex-1">
                <p className="text-sm font-semibold text-blue-800">{file.name}</p>
                <p className="text-xs text-blue-600">{(file.size / 1024).toFixed(1)} KB — Ready to analyze</p>
              </div>
            </div>
          )}

          <button onClick={handleUpload} disabled={!file || !selectedAccount || uploading} className="btn-primary btn-lg">
            {uploading ? <><div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Analyzing...</> : <><Upload size={18} /> Upload & Analyze</>}
          </button>

          <div className="mt-4 p-3 bg-gray-50 rounded-lg">
            <p className="text-xs font-semibold text-gray-600 mb-2">Supported bank statement formats:</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-gray-500">
              {['SBI', 'HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Kotak Bank', 'Yes Bank', 'PNB', 'BOI', 'Canara Bank', 'Union Bank', 'IndusInd', 'Any CSV/Excel'].map(b => (
                <div key={b} className="flex items-center gap-1"><CheckCircle size={10} className="text-green-500" />{b}</div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Results */}
      {result && (
        <>
          {/* Upload Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { l: 'Imported', v: result.imported, c: 'text-green-600' },
              { l: 'Total Credits', v: formatCurrency(summary?.total_credits||0), c: 'text-blue-600' },
              { l: 'Total Debits', v: formatCurrency(summary?.total_debits||0), c: 'text-red-600' },
              { l: 'Net Flow', v: formatCurrency(summary?.net_flow||0), c: summary?.net_flow >= 0 ? 'text-green-600' : 'text-red-600' },
            ].map(s => <div key={s.l} className="card p-4"><p className="text-xs text-gray-500 uppercase font-semibold">{s.l}</p><p className={`text-xl font-bold mt-1 ${s.c}`}>{s.v}</p></div>)}
          </div>

          {/* Category Summary */}
          {sortedCategories.length > 0 && (
            <div className="card">
              <div className="card-header"><h3 className="font-bold flex items-center gap-2"><Tag size={16} />Auto-Categorized Transactions</h3></div>
              <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                {sortedCategories.slice(0, 12).map(([cat, data]) => (
                  <div key={cat} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <div>
                      <p className="text-sm font-semibold text-gray-800">{cat}</p>
                      <p className="text-xs text-gray-500">{data.count} transactions</p>
                    </div>
                    <div className="text-right">
                      {data.credits > 0 && <p className="text-xs text-green-600 font-medium">+{formatCurrency(data.credits)}</p>}
                      {data.debits > 0 && <p className="text-xs text-red-600 font-medium">-{formatCurrency(data.debits)}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Transaction Table */}
          <div className="card">
            <div className="card-header"><h3 className="font-bold">Imported Transactions</h3><span className="text-xs text-gray-400">{transactions.length} transactions</span></div>
            <div className="table-container">
              <table className="table">
                <thead><tr><th>Date</th><th>Description</th><th>Reference</th><th className="text-right">Credit</th><th className="text-right">Debit</th><th className="text-right">Balance</th><th>Category</th></tr></thead>
                <tbody>
                  {transactions.slice(0, 100).map((txn, i) => (
                    <tr key={txn.id || i}>
                      <td className="whitespace-nowrap text-xs">{formatDate(txn.transaction_date)}</td>
                      <td className="max-w-xs">
                        <p className="text-xs text-gray-700 truncate">{txn.description}</p>
                        {txn.reference && <p className="text-xs text-gray-400 font-mono">{txn.reference}</p>}
                      </td>
                      <td className="font-mono text-xs text-gray-400">{txn.reference}</td>
                      <td className="text-right tabular-nums text-green-600 font-medium">{txn.credit > 0 ? formatCurrency(txn.credit) : ''}</td>
                      <td className="text-right tabular-nums text-red-600 font-medium">{txn.debit > 0 ? formatCurrency(txn.debit) : ''}</td>
                      <td className="text-right tabular-nums text-xs">{txn.balance ? formatCurrency(txn.balance) : ''}</td>
                      <td>
                        <select className="text-xs border border-gray-200 rounded px-1 py-0.5 w-36 bg-white"
                          value={txn.category || ''} onChange={e => updateCategory(txn.id, e.target.value)}>
                          {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </td>
                    </tr>
                  ))}
                  {transactions.length > 100 && <tr><td colSpan={7} className="text-center py-2 text-xs text-gray-400">Showing 100 of {transactions.length} transactions. Go to Banking → Transactions to see all.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>

          {result.duplicates > 0 && (
            <div className="card p-4 bg-yellow-50 border-yellow-200 flex items-center gap-3">
              <AlertTriangle size={18} className="text-yellow-600" />
              <p className="text-sm text-yellow-800">{result.duplicates} duplicate transactions were skipped (already exist in your records)</p>
            </div>
          )}
        </>
      )}

      {/* Help */}
      <div className="card p-4 bg-blue-50 border-blue-200">
        <h4 className="font-semibold text-blue-800 mb-2">💡 How to export bank statement</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-blue-700">
          {[
            ['SBI NetBanking', 'Account Summary → Download → CSV/Excel'],
            ['HDFC NetBanking', 'View Statement → Download → Excel'],
            ['ICICI NetBanking', 'Account Statement → Download → XLS'],
            ['Axis NetBanking', 'Account Summary → Download Statement → CSV'],
          ].map(([bank, steps]) => <div key={bank}><span className="font-bold">{bank}:</span> {steps}</div>)}
        </div>
      </div>
    </div>
  );
}
