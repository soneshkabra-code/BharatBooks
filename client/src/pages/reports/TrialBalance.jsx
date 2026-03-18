import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import api, { formatCurrency, today, downloadExcel } from '../../utils/api';
import { useReactToPrint } from 'react-to-print';
import toast from 'react-hot-toast';
import { Printer, RefreshCw, CheckCircle, AlertTriangle, FileSpreadsheet } from 'lucide-react';

const TYPE_COLORS = { asset: 'text-blue-700', liability: 'text-orange-600', equity: 'text-purple-600', income: 'text-green-700', expense: 'text-red-600' };

export default function TrialBalance() {
  const { currentCompany } = useApp();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [asOf, setAsOf] = useState(today());
  const printRef = useRef();
  const handlePrint = useReactToPrint({ content: () => printRef.current });

  const load = async () => {
    if (!currentCompany) return;
    setLoading(true);
    try { setData(await api.get(`/accounting/trial-balance?company_id=${currentCompany.id}&as_of_date=${asOf}`)); }
    catch { toast.error('Failed to load trial balance'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [currentCompany?.id, asOf]);

  const grouped = data?.accounts?.reduce((acc, row) => {
    const t = row.type || 'other';
    if (!acc[t]) acc[t] = [];
    acc[t].push(row);
    return acc;
  }, {}) || {};

  return (
    <div className="space-y-5 fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Trial Balance</h1>
          <p className="page-subtitle">Account-wise debit-credit summary</p>
        </div>
        <div className="flex gap-2 flex-wrap items-center">
          <label className="text-sm text-gray-500">As of:</label>
          <input type="date" className="input-field w-auto" value={asOf} onChange={e => setAsOf(e.target.value)} />
          <button onClick={load} className="btn-secondary btn-sm"><RefreshCw size={14} /></button>
          <button onClick={handlePrint} className="btn-secondary btn-sm no-print"><Printer size={14} />Print</button>
          <button onClick={() => downloadExcel(`/excel/trial-balance?company_id=${currentCompany?.id}&as_of_date=${asOf}`, `TrialBalance_${asOf}.xlsx`).catch(() => toast.error('Export failed'))} className="btn-secondary btn-sm no-print"><FileSpreadsheet size={14} />Excel</button>
        </div>
      </div>

      {data && (
        <div ref={printRef} className="space-y-4">
          {/* Balance indicator */}
          <div className={`card p-4 flex items-center gap-3 ${data.balanced ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
            {data.balanced ? <CheckCircle size={20} className="text-green-600" /> : <AlertTriangle size={20} className="text-red-600" />}
            <div>
              <div className={`font-bold ${data.balanced ? 'text-green-700' : 'text-red-700'}`}>
                {data.balanced ? 'Trial Balance is Balanced ✓' : 'Trial Balance does NOT balance — difference: ' + formatCurrency(Math.abs(data.total_debit - data.total_credit))}
              </div>
              <div className="text-sm text-gray-500">As of {data.as_of}</div>
            </div>
            <div className="ml-auto flex gap-8">
              <div className="text-right"><div className="text-xs text-gray-500">Total Debit</div><div className="font-bold text-blue-700">{formatCurrency(data.total_debit)}</div></div>
              <div className="text-right"><div className="text-xs text-gray-500">Total Credit</div><div className="font-bold text-green-700">{formatCurrency(data.total_credit)}</div></div>
            </div>
          </div>

          <div className="card overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-100 border-b-2">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold text-gray-600">Account Code</th>
                  <th className="px-4 py-3 text-left font-semibold text-gray-600">Account Name</th>
                  <th className="px-4 py-3 text-left font-semibold text-gray-600">Type</th>
                  <th className="px-4 py-3 text-right font-semibold text-blue-600">Debit (Dr)</th>
                  <th className="px-4 py-3 text-right font-semibold text-green-600">Credit (Cr)</th>
                </tr>
              </thead>
              <tbody>
                {['asset', 'liability', 'equity', 'income', 'expense'].map(type => {
                  const rows = grouped[type] || [];
                  if (rows.length === 0) return null;
                  const subtotalDr = rows.reduce((s, r) => s + (r.debit || 0), 0);
                  const subtotalCr = rows.reduce((s, r) => s + (r.credit || 0), 0);
                  return (
                    <React.Fragment key={type}>
                      <tr className="bg-gray-50 border-t">
                        <td colSpan="5" className={`px-4 py-1.5 text-xs font-bold uppercase tracking-wider ${TYPE_COLORS[type]}`}>{type}</td>
                      </tr>
                      {rows.map((row, i) => (
                        <tr key={i} className="border-t border-gray-100 hover:bg-gray-50">
                          <td className="px-4 py-2 font-mono text-gray-500 text-xs">{row.code || '—'}</td>
                          <td className="px-4 py-2 text-gray-800">{row.name}</td>
                          <td className="px-4 py-2"><span className={`text-xs font-medium capitalize ${TYPE_COLORS[type]}`}>{row.type}</span></td>
                          <td className="px-4 py-2 text-right text-blue-700">{row.debit > 0 ? formatCurrency(row.debit) : '—'}</td>
                          <td className="px-4 py-2 text-right text-green-700">{row.credit > 0 ? formatCurrency(row.credit) : '—'}</td>
                        </tr>
                      ))}
                      <tr className="border-t bg-gray-50">
                        <td colSpan="3" className={`px-4 py-1.5 text-right text-xs font-bold ${TYPE_COLORS[type]}`}>Sub-total ({type})</td>
                        <td className="px-4 py-1.5 text-right text-xs font-bold text-blue-700">{subtotalDr > 0 ? formatCurrency(subtotalDr) : '—'}</td>
                        <td className="px-4 py-1.5 text-right text-xs font-bold text-green-700">{subtotalCr > 0 ? formatCurrency(subtotalCr) : '—'}</td>
                      </tr>
                    </React.Fragment>
                  );
                })}
              </tbody>
              <tfoot className="border-t-2 border-gray-400 bg-gray-100">
                <tr>
                  <td colSpan="3" className="px-4 py-3 font-bold text-gray-800 text-right text-base">GRAND TOTAL</td>
                  <td className="px-4 py-3 text-right font-bold text-blue-800 text-base">{formatCurrency(data.total_debit)}</td>
                  <td className="px-4 py-3 text-right font-bold text-green-800 text-base">{formatCurrency(data.total_credit)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {loading && !data && <div className="card p-8 text-center text-gray-400">Loading trial balance...</div>}
    </div>
  );
}
