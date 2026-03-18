import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import api, { formatCurrency, formatDate } from '../../utils/api';
import toast from 'react-hot-toast';
import { RefreshCw } from 'lucide-react';

export default function GSTR2B() {
  const { currentCompany } = useApp();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [period, setPeriod] = useState(() => {
    const now = new Date();
    const prev = now.getMonth() === 0 ? new Date(now.getFullYear()-1,11,1) : new Date(now.getFullYear(),now.getMonth()-1,1);
    return `${String(prev.getMonth()+1).padStart(2,'0')}-${prev.getFullYear()}`;
  });

  const load = async () => {
    if (!currentCompany) return;
    setLoading(true);
    try { setData(await api.get(`/gst/gstr2b?company_id=${currentCompany.id}&period=${period}`)); }
    catch (e) { toast.error('Failed to load'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [currentCompany?.id, period]);

  const [month, year] = period.split('-');

  return (
    <div className="space-y-5 fade-in">
      <div className="page-header">
        <div><h1 className="page-title">GSTR-2B</h1><p className="page-subtitle">Purchase Register & Input Tax Credit — {month}/{year}</p></div>
        <div className="flex gap-2 items-center">
          <input type="month" className="input-field w-auto" value={`${year}-${month}`} onChange={e => { const [y,m]=e.target.value.split('-'); setPeriod(`${m}-${y}`); }} />
          <button onClick={load} disabled={loading} className="btn-secondary btn-sm"><RefreshCw size={14} className={loading ? 'animate-spin':''} /></button>
        </div>
      </div>

      {/* ITC Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Total Bills', val: data?.totals?.count || 0, color: 'text-gray-900' },
          { label: 'Total Taxable', val: formatCurrency(data?.totals?.taxable||0), color: 'text-blue-600' },
          { label: 'ITC Available', val: formatCurrency(data?.totals?.itc_eligible||0), color: 'text-green-600' },
          { label: 'Total Tax Paid', val: formatCurrency((data?.totals?.igst||0)+(data?.totals?.cgst||0)+(data?.totals?.sgst||0)), color: 'text-purple-600' },
        ].map(s => (
          <div key={s.label} className="card p-4"><p className="text-xs text-gray-500 uppercase font-semibold">{s.label}</p><p className={`text-xl font-bold mt-1 ${s.color}`}>{s.val}</p></div>
        ))}
      </div>

      <div className="card">
        <div className="card-header"><h3 className="font-bold">Purchase Bills — {month}/{year}</h3><span className="text-xs text-gray-400">{data?.bills?.length || 0} bills</span></div>
        <div className="table-container">
          <table className="table">
            <thead><tr><th>Bill #</th><th>Vendor Bill #</th><th>Date</th><th>Supplier Name</th><th>GSTIN</th><th className="text-right">Taxable</th><th className="text-right">CGST</th><th className="text-right">SGST</th><th className="text-right">IGST</th><th>ITC</th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={10} className="text-center py-8"><div className="inline-block w-6 h-6 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" /></td></tr>
              : (data?.bills || []).length === 0 ? <tr><td colSpan={10} className="text-center py-8 text-gray-400">No purchase bills for this period</td></tr>
              : (data?.bills || []).map(b => (
                <tr key={b.id}>
                  <td className="font-mono text-xs font-semibold text-primary-600">{b.bill_number}</td>
                  <td className="font-mono text-xs text-gray-500">{b.vendor_bill_number||'—'}</td>
                  <td className="text-xs text-gray-500">{formatDate(b.bill_date)}</td>
                  <td className="font-medium text-sm">{b.vendor_name}</td>
                  <td className="font-mono text-xs">{b.vendor_gstin||'—'}</td>
                  <td className="text-right tabular-nums">{formatCurrency(b.taxable_amount)}</td>
                  <td className="text-right tabular-nums">{formatCurrency(b.cgst_amount)}</td>
                  <td className="text-right tabular-nums">{formatCurrency(b.sgst_amount)}</td>
                  <td className="text-right tabular-nums">{formatCurrency(b.igst_amount)}</td>
                  <td>{b.itc_eligible ? <span className="badge-green">✓ Eligible</span> : <span className="badge-red">✗ No ITC</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card p-4 bg-green-50 border-green-200">
        <p className="text-sm font-semibold text-green-800">💡 ITC Claim Tip</p>
        <p className="text-xs text-green-700 mt-1">ITC can only be claimed if: (1) Invoice appears in GSTR-2B, (2) Vendor has filed their GSTR-1, (3) Goods/Services received, (4) Tax paid to vendor. Cross-verify with your GSTR-2B on the GST Portal.</p>
      </div>
    </div>
  );
}
