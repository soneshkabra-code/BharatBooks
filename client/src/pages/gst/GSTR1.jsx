import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import api, { formatCurrency, formatDate, downloadExcel } from '../../utils/api';
import toast from 'react-hot-toast';
import { RefreshCw, Download, FileSpreadsheet } from 'lucide-react';

const TABS = ['B2B', 'B2C Large', 'B2C Small', 'CDNR', 'HSN Summary', 'Summary'];

export default function GSTR1() {
  const { currentCompany } = useApp();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState('B2B');
  const [period, setPeriod] = useState(() => {
    const now = new Date();
    const prev = now.getMonth() === 0 ? new Date(now.getFullYear()-1, 11, 1) : new Date(now.getFullYear(), now.getMonth()-1, 1);
    return `${String(prev.getMonth()+1).padStart(2,'0')}-${prev.getFullYear()}`;
  });

  const load = async () => {
    if (!currentCompany) return;
    setLoading(true);
    try {
      setData(await api.get(`/gst/gstr1?company_id=${currentCompany.id}&period=${period}`));
    } catch (e) { toast.error('Failed to load'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [currentCompany?.id, period]);

  const [month, year] = period.split('-');
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  return (
    <div className="space-y-5 fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">GSTR-1</h1>
          <p className="page-subtitle">Outward Supplies Return — {months[parseInt(month)-1]} {year}</p>
        </div>
        <div className="flex gap-2 items-center">
          <input type="month" className="input-field w-auto" value={`${year}-${month}`} onChange={e => { const [y,m] = e.target.value.split('-'); setPeriod(`${m}-${y}`); }} />
          <button onClick={load} disabled={loading} className="btn-secondary btn-sm"><RefreshCw size={14} className={loading ? 'animate-spin':''} /></button>
          <button onClick={() => downloadExcel(`/excel/gstr1?company_id=${currentCompany?.id}&period=${period}`, `GSTR1_${period}.xlsx`).catch(() => toast.error('Export failed'))} className="btn-secondary btn-sm"><FileSpreadsheet size={14} />Excel</button>
        </div>
      </div>

      {/* Header card */}
      <div className="bg-gradient-to-r from-blue-700 to-blue-900 rounded-xl p-5 text-white">
        <div className="flex flex-wrap justify-between gap-4">
          <div><p className="text-xs opacity-70">GSTIN</p><p className="font-bold font-mono text-lg">{currentCompany?.gstin || 'Not Set'}</p><p className="text-sm opacity-70">{currentCompany?.name}</p></div>
          <div className="grid grid-cols-3 gap-6 text-center">
            {[['B2B Invoices', data?.totals?.b2b_count || 0], ['Total Taxable', formatCurrency(data?.totals?.total_taxable || 0)], ['Total Tax', formatCurrency((data?.totals?.total_igst||0)+(data?.totals?.total_cgst||0)+(data?.totals?.total_sgst||0))]].map(([l, v]) => (
              <div key={l}><p className="text-xs opacity-70">{l}</p><p className="font-bold text-lg">{v}</p></div>
            ))}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <div className="flex gap-0 overflow-x-auto">
          {TABS.map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)} className={`tab whitespace-nowrap ${activeTab === tab ? 'active' : ''}`}>{tab}</button>
          ))}
        </div>
      </div>

      {data && (
        <>
          {activeTab === 'B2B' && (
            <div className="card">
              <div className="card-header"><h3 className="font-bold">B2B - Invoices (Registered Persons)</h3><span className="text-xs text-gray-400">{data.b2b?.reduce((s,g) => s+g.invoices?.length,0) || 0} invoices</span></div>
              <div className="table-container">
                <table className="table">
                  <thead><tr><th>Recipient GSTIN</th><th>Recipient Name</th><th>Invoice #</th><th>Date</th><th>Value</th><th>POS</th><th className="text-right">Taxable</th><th className="text-right">CGST</th><th className="text-right">SGST</th><th className="text-right">IGST</th></tr></thead>
                  <tbody>
                    {(data.b2b || []).length === 0 ? <tr><td colSpan={10} className="text-center py-6 text-gray-400">No B2B invoices</td></tr>
                    : (data.b2b || []).flatMap(g => g.invoices.map((inv, i) => (
                      <tr key={`${g.gstin}-${i}`}>
                        {i === 0 && <td rowSpan={g.invoices.length} className="font-mono text-xs font-semibold text-primary-600">{g.gstin}</td>}
                        {i === 0 && <td rowSpan={g.invoices.length} className="font-medium">{g.trade_name}</td>}
                        <td className="font-mono text-xs">{inv.invoice_number}</td>
                        <td className="text-xs text-gray-500">{formatDate(inv.invoice_date)}</td>
                        <td className="tabular-nums text-xs">{formatCurrency(inv.invoice_value)}</td>
                        <td className="text-xs font-mono">{inv.place_of_supply}</td>
                        <td className="text-right tabular-nums">{formatCurrency(inv.taxable_value)}</td>
                        <td className="text-right tabular-nums">{formatCurrency(inv.cgst)}</td>
                        <td className="text-right tabular-nums">{formatCurrency(inv.sgst)}</td>
                        <td className="text-right tabular-nums">{formatCurrency(inv.igst)}</td>
                      </tr>
                    )))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'B2C Large' && (
            <div className="card">
              <div className="card-header"><h3 className="font-bold">B2CL - Large Inter-State B2C Invoices (Above ₹2.5 Lakhs)</h3></div>
              <div className="table-container">
                <table className="table">
                  <thead><tr><th>Place of Supply</th><th>Invoice #</th><th>Date</th><th>Value</th><th className="text-right">Taxable</th><th className="text-right">IGST</th></tr></thead>
                  <tbody>
                    {(data.b2cl || []).length === 0 ? <tr><td colSpan={6} className="text-center py-6 text-gray-400">No B2CL invoices</td></tr>
                    : (data.b2cl || []).flatMap(g => g.invoices.map((inv,i) => <tr key={i}><td className="font-mono">{g.pos}</td><td className="font-mono text-xs">{inv.invoice_number}</td><td className="text-xs text-gray-500">{formatDate(inv.invoice_date)}</td><td>{formatCurrency(inv.invoice_value)}</td><td className="text-right">{formatCurrency(inv.taxable_value)}</td><td className="text-right font-semibold">{formatCurrency(inv.igst)}</td></tr>))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'B2C Small' && (
            <div className="card">
              <div className="card-header"><h3 className="font-bold">B2CS - Small B2C Supplies (Consolidated)</h3></div>
              <div className="p-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  {[['Taxable Amount', formatCurrency(data.b2cs?.taxable||0)], ['CGST', formatCurrency(data.b2cs?.cgst||0)], ['SGST', formatCurrency(data.b2cs?.sgst||0)], ['IGST', formatCurrency(data.b2cs?.igst||0)], ['Total Invoices', data.b2cs?.count||0]].map(([l,v]) => (
                    <div key={l} className="bg-gray-50 rounded-lg p-3"><p className="text-xs text-gray-500">{l}</p><p className="font-bold text-gray-900">{v}</p></div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'CDNR' && (
            <div className="card">
              <div className="card-header"><h3 className="font-bold">CDNR - Credit/Debit Notes for Registered</h3></div>
              <div className="table-container">
                <table className="table">
                  <thead><tr><th>Recipient GSTIN</th><th>Note Type</th><th>Note #</th><th>Date</th><th>Value</th><th className="text-right">Taxable</th><th className="text-right">IGST</th><th className="text-right">CGST</th><th className="text-right">SGST</th></tr></thead>
                  <tbody>
                    {(data.cdnr || []).length === 0 ? <tr><td colSpan={9} className="text-center py-6 text-gray-400">No CDN records</td></tr>
                    : (data.cdnr || []).flatMap(g => g.notes.map((n,i) => <tr key={i}><td className="font-mono text-xs">{g.gstin}</td><td>{n.note_type === 'C' ? 'Credit Note' : 'Debit Note'}</td><td className="font-mono text-xs">{n.note_number}</td><td className="text-xs text-gray-500">{formatDate(n.note_date)}</td><td>{formatCurrency(n.note_value)}</td><td className="text-right">{formatCurrency(n.taxable_value)}</td><td className="text-right">{formatCurrency(n.igst)}</td><td className="text-right">{formatCurrency(n.cgst)}</td><td className="text-right">{formatCurrency(n.sgst)}</td></tr>))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'HSN Summary' && (
            <div className="card">
              <div className="card-header"><h3 className="font-bold">HSN-wise Summary of Outward Supplies</h3></div>
              <div className="table-container">
                <table className="table">
                  <thead><tr><th>HSN/SAC Code</th><th>Description</th><th>UOM</th><th className="text-right">Total Qty</th><th className="text-right">Total Value</th><th className="text-right">CGST</th><th className="text-right">SGST</th><th className="text-right">IGST</th></tr></thead>
                  <tbody>
                    {(data.hsn || []).length === 0 ? <tr><td colSpan={8} className="text-center py-6 text-gray-400">No HSN data</td></tr>
                    : (data.hsn || []).map((h, i) => <tr key={i}><td className="font-mono font-semibold">{h.hsn_sac_code || '—'}</td><td className="text-xs">{h.description}</td><td>{h.unit}</td><td className="text-right tabular-nums">{parseFloat(h.total_qty||0).toFixed(2)}</td><td className="text-right tabular-nums">{formatCurrency(h.total_taxable)}</td><td className="text-right tabular-nums">{formatCurrency(h.total_cgst)}</td><td className="text-right tabular-nums">{formatCurrency(h.total_sgst)}</td><td className="text-right tabular-nums">{formatCurrency(h.total_igst)}</td></tr>)}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'Summary' && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {[
                { label: 'B2B Invoices', value: data.totals?.b2b_count || 0, sub: formatCurrency(data.totals?.b2b_taxable) },
                { label: 'B2CS Consolidated', value: data.b2cs?.count || 0, sub: formatCurrency(data.b2cs?.taxable) },
                { label: 'Credit Notes', value: data.cdnr?.reduce((s,g) => s+g.notes.length,0)||0, sub: 'Total adjustments' },
                { label: 'Total Taxable', value: formatCurrency(data.totals?.total_taxable), sub: 'All supplies' },
                { label: 'CGST', value: formatCurrency(data.totals?.total_cgst), sub: '' },
                { label: 'SGST', value: formatCurrency(data.totals?.total_sgst), sub: '' },
                { label: 'IGST', value: formatCurrency(data.totals?.total_igst), sub: '' },
                { label: 'Total Tax', value: formatCurrency((data.totals?.total_cgst||0)+(data.totals?.total_sgst||0)+(data.totals?.total_igst||0)), sub: '' },
              ].map(s => (
                <div key={s.label} className="card p-4"><p className="text-xs text-gray-500 uppercase font-semibold">{s.label}</p><p className="text-xl font-bold text-gray-900 mt-1">{s.value}</p>{s.sub && <p className="text-xs text-gray-400">{s.sub}</p>}</div>
              ))}
            </div>
          )}
        </>
      )}

      <div className="card p-4 bg-blue-50 border-blue-200">
        <p className="text-sm font-semibold text-blue-800">ℹ️ GSTR-1 Filing Deadlines</p>
        <p className="text-xs text-blue-700 mt-1">Monthly filers: 11th of next month | Quarterly filers (QRMP): 13th of month after quarter end</p>
        <a href="https://www.gst.gov.in" target="_blank" rel="noopener noreferrer" className="text-xs text-primary-600 hover:underline mt-1 block">→ File on GST Portal</a>
      </div>
    </div>
  );
}
