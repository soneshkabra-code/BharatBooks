import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import api, { formatCurrency, formatDate, currentFinancialYear, downloadExcel } from '../../utils/api';
import { useReactToPrint } from 'react-to-print';
import toast from 'react-hot-toast';
import { Printer, RefreshCw, FileSpreadsheet, TrendingUp } from 'lucide-react';

export default function SalesRegister() {
  const { currentCompany } = useApp();
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(false);
  const [dates, setDates] = useState(currentFinancialYear());
  const printRef = useRef();
  const handlePrint = useReactToPrint({ content: () => printRef.current });

  const load = async () => {
    if (!currentCompany) return;
    setLoading(true);
    try {
      const data = await api.get(`/reports/sales-register?company_id=${currentCompany.id}&from_date=${dates.from}&to_date=${dates.to}`);
      setInvoices(data);
    } catch { toast.error('Failed to load sales register'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [currentCompany?.id, dates]);

  const totals = invoices.reduce((acc, inv) => ({
    taxable: acc.taxable + (inv.taxable_amount || 0),
    cgst: acc.cgst + (inv.cgst_amount || 0),
    sgst: acc.sgst + (inv.sgst_amount || 0),
    igst: acc.igst + (inv.igst_amount || 0),
    total: acc.total + (inv.total_amount || 0),
  }), { taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 });

  return (
    <div className="space-y-5 fade-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Sales Register</h1>
          <p className="page-subtitle">Invoice-wise sales summary with GST breakup</p>
        </div>
        <div className="flex gap-2 flex-wrap items-center">
          <input type="date" className="input-field w-auto" value={dates.from} onChange={e => setDates(p => ({ ...p, from: e.target.value }))} />
          <span className="self-center text-gray-400">to</span>
          <input type="date" className="input-field w-auto" value={dates.to} onChange={e => setDates(p => ({ ...p, to: e.target.value }))} />
          <button onClick={load} className="btn-secondary btn-sm"><RefreshCw size={14} /></button>
          <button onClick={handlePrint} className="btn-secondary btn-sm no-print"><Printer size={14} />Print</button>
          <button
            onClick={() => downloadExcel(`/excel/sales-register?company_id=${currentCompany?.id}&from_date=${dates.from}&to_date=${dates.to}`, `SalesRegister_${dates.from}_${dates.to}.xlsx`).catch(() => toast.error('Export failed'))}
            className="btn-secondary btn-sm no-print"
          >
            <FileSpreadsheet size={14} />Excel
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="card p-4 bg-green-50 border-green-200">
          <div className="text-xs text-green-600 font-semibold uppercase tracking-wide">Total Sales</div>
          <div className="text-2xl font-bold text-green-700 mt-1">{formatCurrency(totals.total)}</div>
          <div className="text-xs text-green-500">{invoices.length} invoices</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-gray-500 font-semibold uppercase tracking-wide">Taxable Value</div>
          <div className="text-xl font-bold text-gray-800 mt-1">{formatCurrency(totals.taxable)}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-gray-500 font-semibold uppercase tracking-wide">CGST + SGST</div>
          <div className="text-xl font-bold text-gray-800 mt-1">{formatCurrency(totals.cgst + totals.sgst)}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-gray-500 font-semibold uppercase tracking-wide">IGST</div>
          <div className="text-xl font-bold text-gray-800 mt-1">{formatCurrency(totals.igst)}</div>
        </div>
      </div>

      <div className="card" ref={printRef}>
        <div className="p-3 border-b print-only">
          <h2 className="font-bold text-lg">{currentCompany?.name} — Sales Register ({dates.from} to {dates.to})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Date</th>
                <th className="px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Invoice No.</th>
                <th className="px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Customer</th>
                <th className="px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase">GSTIN</th>
                <th className="px-3 py-3 text-right text-xs font-semibold text-gray-500 uppercase">Taxable</th>
                <th className="px-3 py-3 text-right text-xs font-semibold text-blue-600 uppercase">CGST</th>
                <th className="px-3 py-3 text-right text-xs font-semibold text-blue-600 uppercase">SGST</th>
                <th className="px-3 py-3 text-right text-xs font-semibold text-orange-600 uppercase">IGST</th>
                <th className="px-3 py-3 text-right text-xs font-semibold text-gray-500 uppercase">Total</th>
                <th className="px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr><td colSpan="10" className="px-4 py-8 text-center text-gray-400">Loading...</td></tr>
              ) : invoices.length === 0 ? (
                <tr><td colSpan="10" className="px-4 py-12 text-center">
                  <TrendingUp size={40} className="mx-auto text-gray-200 mb-2" />
                  <p className="text-gray-400">No invoices in this period.</p>
                </td></tr>
              ) : invoices.map(inv => (
                <tr key={inv.id} className="hover:bg-gray-50">
                  <td className="px-3 py-2 text-gray-600 whitespace-nowrap">{formatDate(inv.invoice_date)}</td>
                  <td className="px-3 py-2 font-mono text-primary-700 font-semibold">{inv.invoice_number}</td>
                  <td className="px-3 py-2 text-gray-900 max-w-[160px] truncate">{inv.customer_name}</td>
                  <td className="px-3 py-2 font-mono text-xs text-gray-500">{inv.customer_gstin || '—'}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(inv.taxable_amount)}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-blue-700">{formatCurrency(inv.cgst_amount)}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-blue-700">{formatCurrency(inv.sgst_amount)}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-orange-700">{formatCurrency(inv.igst_amount)}</td>
                  <td className="px-3 py-2 text-right font-semibold text-gray-900">{formatCurrency(inv.total_amount)}</td>
                  <td className="px-3 py-2"><span className={`badge ${inv.status === 'paid' ? 'badge-green' : inv.status === 'overdue' ? 'badge-red' : 'badge-yellow'} capitalize`}>{inv.status}</span></td>
                </tr>
              ))}
            </tbody>
            {invoices.length > 0 && (
              <tfoot className="bg-gray-50 border-t-2 font-bold">
                <tr>
                  <td colSpan="4" className="px-3 py-2 text-right text-gray-700">Totals</td>
                  <td className="px-3 py-2 text-right">{formatCurrency(totals.taxable)}</td>
                  <td className="px-3 py-2 text-right text-blue-700">{formatCurrency(totals.cgst)}</td>
                  <td className="px-3 py-2 text-right text-blue-700">{formatCurrency(totals.sgst)}</td>
                  <td className="px-3 py-2 text-right text-orange-700">{formatCurrency(totals.igst)}</td>
                  <td className="px-3 py-2 text-right text-green-700">{formatCurrency(totals.total)}</td>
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
