import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import api, { formatCurrency, downloadExcel } from '../../utils/api';
import toast from 'react-hot-toast';
import { Download, RefreshCw, FileSpreadsheet } from 'lucide-react';

function Section({ title, data, isInter }) {
  return (
    <div className="card mb-4">
      <div className="card-header"><h3 className="font-bold text-gray-900">{title}</h3></div>
      <div className="p-4">
        <table className="table">
          <thead><tr><th>Description</th><th className="text-right">Taxable</th><th className="text-right">CGST</th><th className="text-right">SGST</th><th className="text-right">IGST</th><th className="text-right">Cess</th></tr></thead>
          <tbody>
            {Object.entries(data).map(([key, val]) => (
              <tr key={key}>
                <td className="text-sm">{val.desc || key.toUpperCase()}</td>
                <td className="text-right tabular-nums">{formatCurrency(val.taxable || 0)}</td>
                <td className="text-right tabular-nums">{formatCurrency(val.cgst || 0)}</td>
                <td className="text-right tabular-nums">{formatCurrency(val.sgst || 0)}</td>
                <td className="text-right tabular-nums">{formatCurrency(val.igst || 0)}</td>
                <td className="text-right tabular-nums">{formatCurrency(val.cess || 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function GSTR3B() {
  const { currentCompany } = useApp();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [period, setPeriod] = useState(() => {
    const now = new Date();
    const m = now.getMonth(); // current month
    const prev = m === 0 ? new Date(now.getFullYear() - 1, 11, 1) : new Date(now.getFullYear(), m - 1, 1);
    return `${String(prev.getMonth() + 1).padStart(2, '0')}-${prev.getFullYear()}`;
  });

  const load = async () => {
    if (!currentCompany) return;
    setLoading(true);
    try {
      const result = await api.get(`/gst/gstr3b?company_id=${currentCompany.id}&period=${period}`);
      setData(result);
    } catch (e) { toast.error('Failed to load GSTR-3B'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [currentCompany?.id, period]);

  const [month, year] = period.split('-');
  const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const periodLabel = `${months[parseInt(month)-1]} ${year}`;

  const summary = data?.summary || {};
  const tax = data?.section_6 || {};

  return (
    <div className="space-y-5 fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">GSTR-3B</h1>
          <p className="page-subtitle">Monthly GST Summary Return — {periodLabel}</p>
        </div>
        <div className="flex gap-2 items-center">
          <input type="month" className="input-field w-auto" value={`${year}-${month}`} onChange={e => { const [y,m] = e.target.value.split('-'); setPeriod(`${m}-${y}`); }} />
          <button onClick={load} disabled={loading} className="btn-secondary btn-sm"><RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh</button>
          <button onClick={() => downloadExcel(`/excel/gstr3b?company_id=${currentCompany?.id}&period=${period}`, `GSTR3B_${period}.xlsx`).catch(() => toast.error('Export failed'))} className="btn-secondary btn-sm"><FileSpreadsheet size={14} />Excel</button>
        </div>
      </div>

      {/* GSTIN Header */}
      <div className="bg-gradient-to-r from-orange-500 to-red-500 rounded-xl p-5 text-white">
        <div className="flex flex-wrap justify-between gap-4">
          <div>
            <p className="text-sm opacity-80">GSTIN</p>
            <p className="text-xl font-bold font-mono">{currentCompany?.gstin || 'Not Set'}</p>
            <p className="text-sm opacity-80 mt-1">{currentCompany?.name}</p>
          </div>
          <div className="text-right">
            <p className="text-sm opacity-80">Tax Period</p>
            <p className="text-xl font-bold">{periodLabel}</p>
            <p className="text-sm opacity-80">Monthly Return</p>
          </div>
        </div>
      </div>

      {data && (
        <>
          {/* Section 3.1 */}
          <div className="card">
            <div className="card-header">
              <h3 className="font-bold text-gray-900">3.1 Details of Outward Supplies and Inward Supplies Liable to Reverse Charge</h3>
            </div>
            <div className="p-4">
              <table className="table">
                <thead><tr><th>Nature of Supplies</th><th className="text-right">Total Taxable Value</th><th className="text-right">CGST</th><th className="text-right">SGST/UTGST</th><th className="text-right">IGST</th><th className="text-right">Cess</th></tr></thead>
                <tbody>
                  {[
                    { key: 'a', label: '(a) Outward taxable supplies (other than zero rated, nil rated, exempted)' },
                    { key: 'b', label: '(b) Outward taxable supplies (zero rated)' },
                    { key: 'c', label: '(c) Other outward supplies (nil rated, exempted)' },
                    { key: 'd', label: '(d) Inward supplies (liable to reverse charge)' },
                    { key: 'e', label: '(e) Non-GST outward supplies' },
                  ].map(row => {
                    const d = data.section_31?.[row.key] || {};
                    return (
                      <tr key={row.key}>
                        <td className="text-xs">{row.label}</td>
                        <td className="text-right tabular-nums font-medium">{formatCurrency(d.taxable || 0)}</td>
                        <td className="text-right tabular-nums">{formatCurrency(d.cgst || 0)}</td>
                        <td className="text-right tabular-nums">{formatCurrency(d.sgst || 0)}</td>
                        <td className="text-right tabular-nums">{formatCurrency(d.igst || 0)}</td>
                        <td className="text-right tabular-nums">{formatCurrency(d.cess || 0)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 4 - ITC */}
          <div className="card">
            <div className="card-header"><h3 className="font-bold text-gray-900">4. Eligible ITC</h3></div>
            <div className="p-4">
              <table className="table">
                <thead><tr><th>Details</th><th className="text-right">IGST</th><th className="text-right">CGST</th><th className="text-right">SGST</th><th className="text-right">Cess</th></tr></thead>
                <tbody>
                  {[
                    { label: '(A)(v) All other ITC', d: data.section_4?.a?.v || {} },
                    { label: '(A)(iii) Inward supplies liable to RCM', d: data.section_4?.a?.iii || {} },
                    { label: '(C) Net ITC Available', d: data.section_4?.c || {}, bold: true },
                  ].map(row => (
                    <tr key={row.label} className={row.bold ? 'font-bold bg-green-50' : ''}>
                      <td className={row.bold ? 'font-bold' : ''}>{row.label}</td>
                      <td className="text-right tabular-nums">{formatCurrency(row.d.igst || 0)}</td>
                      <td className="text-right tabular-nums">{formatCurrency(row.d.cgst || 0)}</td>
                      <td className="text-right tabular-nums">{formatCurrency(row.d.sgst || 0)}</td>
                      <td className="text-right tabular-nums">{formatCurrency(row.d.cess || 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 6 - Tax Payable */}
          <div className="card">
            <div className="card-header"><h3 className="font-bold text-gray-900">6.1 Payment of Tax</h3></div>
            <div className="p-4">
              <table className="table">
                <thead><tr><th>Tax</th><th className="text-right">Tax Payable</th><th className="text-right">Paid Through ITC</th><th className="text-right">Paid Through Cash</th><th className="text-right">Interest</th></tr></thead>
                <tbody>
                  {[['IGST', tax.igst || {}], ['CGST', tax.cgst || {}], ['SGST', tax.sgst || {}], ['Cess', tax.cess || {}]].map(([label, d]) => (
                    <tr key={label}>
                      <td className="font-semibold">{label}</td>
                      <td className="text-right tabular-nums font-bold">{formatCurrency(d.tax_payable || 0)}</td>
                      <td className="text-right tabular-nums text-green-600">{formatCurrency(d.paid_itc || 0)}</td>
                      <td className="text-right tabular-nums text-blue-600">{formatCurrency(d.paid_cash || 0)}</td>
                      <td className="text-right tabular-nums text-red-600">{formatCurrency(d.interest || 0)}</td>
                    </tr>
                  ))}
                  <tr className="bg-orange-50 font-bold">
                    <td>Total Tax Payable</td>
                    <td className="text-right tabular-nums text-orange-700">{formatCurrency(Object.values(tax).reduce((s, d) => s + (d?.tax_payable || 0), 0))}</td>
                    <td colSpan={3}></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Summary Box */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: 'Output Tax', value: (summary.outward_taxable?.cgst||0)+(summary.outward_taxable?.sgst||0)+(summary.outward_taxable?.igst||0), color: 'text-blue-600' },
              { label: 'ITC Available', value: (summary.net_itc?.cgst||0)+(summary.net_itc?.sgst||0)+(summary.net_itc?.igst||0), color: 'text-green-600' },
              { label: 'Net Tax Payable', value: (summary.tax_payable?.cgst||0)+(summary.tax_payable?.sgst||0)+(summary.tax_payable?.igst||0), color: 'text-orange-600' },
              { label: 'Taxable Turnover', value: summary.outward_taxable?.taxable||0, color: 'text-purple-600' },
            ].map(s => (
              <div key={s.label} className="card p-4">
                <p className="text-xs text-gray-500 uppercase font-semibold">{s.label}</p>
                <p className={`text-xl font-bold mt-1 ${s.color}`}>{formatCurrency(s.value)}</p>
              </div>
            ))}
          </div>

          <div className="card p-4 bg-amber-50 border-amber-200">
            <p className="text-sm font-semibold text-amber-800">⚠️ Important: File GSTR-3B by 20th of next month</p>
            <p className="text-xs text-amber-700 mt-1">Late fee: ₹50/day (₹20/day for nil return). Interest @ 18% per annum on tax due.</p>
            <a href="https://www.gst.gov.in" target="_blank" rel="noopener noreferrer" className="text-xs text-primary-600 hover:underline mt-1 block">→ File on GST Portal (gst.gov.in)</a>
          </div>
        </>
      )}
    </div>
  );
}
