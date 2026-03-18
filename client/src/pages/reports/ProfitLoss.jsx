import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import api, { formatCurrency, currentFinancialYear } from '../../utils/api';
import toast from 'react-hot-toast';
import { useReactToPrint } from 'react-to-print';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Printer, RefreshCw } from 'lucide-react';

export default function ProfitLoss() {
  const { currentCompany } = useApp();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [dates, setDates] = useState(currentFinancialYear());
  const printRef = useRef();
  const handlePrint = useReactToPrint({ content: () => printRef.current });

  const load = async () => {
    if (!currentCompany) return;
    setLoading(true);
    try { setData(await api.get(`/reports/profit-loss?company_id=${currentCompany.id}&from_date=${dates.from}&to_date=${dates.to}`)); }
    catch { toast.error('Failed to load'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [currentCompany?.id, dates]);

  const chartData = data?.monthly_revenue?.map(m => {
    const purchase = data.monthly_purchase?.find(p => p.month === m.month);
    return { month: m.month, Sales: parseFloat(m.sales||0), Purchases: parseFloat(purchase?.purchases||0) };
  }) || [];

  return (
    <div className="space-y-5 fade-in">
      <div className="page-header">
        <div><h1 className="page-title">Profit & Loss Statement</h1><p className="page-subtitle">Income & Expenditure Overview</p></div>
        <div className="flex gap-2">
          <input type="date" className="input-field w-auto" value={dates.from} onChange={e => setDates(p=>({...p,from:e.target.value}))} />
          <span className="self-center text-gray-400">to</span>
          <input type="date" className="input-field w-auto" value={dates.to} onChange={e => setDates(p=>({...p,to:e.target.value}))} />
          <button onClick={load} className="btn-secondary btn-sm"><RefreshCw size={14} /></button>
          <button onClick={handlePrint} className="btn-secondary btn-sm no-print"><Printer size={14} />Print</button>
        </div>
      </div>

      {data && (
        <div ref={printRef}>
          {/* Revenue */}
          <div className="card mb-4">
            <div className="card-header"><h3 className="font-bold text-green-700">Income</h3></div>
            <div className="p-4 space-y-2">
              <div className="flex justify-between text-sm"><span>Gross Sales</span><span className="tabular-nums font-semibold">{formatCurrency(data.income?.sales_revenue)}</span></div>
              {data.income?.credit_notes > 0 && <div className="flex justify-between text-sm text-red-600"><span>Less: Credit Notes / Returns</span><span>({formatCurrency(data.income?.credit_notes)})</span></div>}
              <div className="flex justify-between font-bold text-base border-t pt-2"><span>Net Revenue</span><span className="text-green-700">{formatCurrency(data.income?.gross_sales)}</span></div>
            </div>
          </div>

          {/* COGS */}
          <div className="card mb-4">
            <div className="card-header"><h3 className="font-bold text-red-700">Cost of Goods Sold / Direct Costs</h3></div>
            <div className="p-4 space-y-2">
              <div className="flex justify-between text-sm"><span>Total Purchases</span><span className="tabular-nums">{formatCurrency(data.cost_of_goods?.purchases)}</span></div>
              <div className="flex justify-between font-bold text-base border-t pt-2"><span>Gross Profit</span><span className={data.cost_of_goods?.gross_profit >= 0 ? 'text-green-700' : 'text-red-700'}>{formatCurrency(data.cost_of_goods?.gross_profit)}</span></div>
              <div className="flex justify-between text-sm text-gray-500"><span>Gross Profit Margin</span><span className="font-semibold">{data.cost_of_goods?.gross_profit_pct}%</span></div>
            </div>
          </div>

          {/* GST Summary */}
          <div className="card mb-4">
            <div className="card-header"><h3 className="font-bold text-orange-700">GST Summary</h3></div>
            <div className="p-4">
              <table className="w-full text-sm">
                <thead className="bg-gray-50"><tr><th className="text-left p-2">Tax</th><th className="text-right p-2">Output (Sales)</th><th className="text-right p-2">Input (ITC)</th><th className="text-right p-2">Net Payable</th></tr></thead>
                <tbody>
                  {[['CGST', data.gst?.collected?.cgst, data.gst?.itc?.cgst, data.gst?.net_payable?.cgst],
                    ['SGST', data.gst?.collected?.sgst, data.gst?.itc?.sgst, data.gst?.net_payable?.sgst],
                    ['IGST', data.gst?.collected?.igst, data.gst?.itc?.igst, data.gst?.net_payable?.igst]].map(([label, out, itc, net]) => (
                    <tr key={label} className="border-t">
                      <td className="p-2 font-semibold">{label}</td>
                      <td className="p-2 text-right tabular-nums text-blue-600">{formatCurrency(out||0)}</td>
                      <td className="p-2 text-right tabular-nums text-green-600">{formatCurrency(itc||0)}</td>
                      <td className="p-2 text-right tabular-nums font-bold text-orange-600">{formatCurrency(net||0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* P&L Summary */}
          <div className="card mb-4 border-2 border-gray-900">
            <div className="p-5">
              <div className="space-y-2">
                <div className="flex justify-between text-base"><span>Net Revenue</span><span className="font-bold text-green-700">{formatCurrency(data.income?.gross_sales)}</span></div>
                <div className="flex justify-between text-base text-red-600"><span>Cost of Goods Sold</span><span>({formatCurrency(data.cost_of_goods?.purchases)})</span></div>
                <div className="flex justify-between text-xl font-bold border-t-2 pt-3">
                  <span>Net Profit / (Loss)</span>
                  <span className={data.net_profit >= 0 ? 'text-green-700' : 'text-red-700'}>{formatCurrency(data.net_profit)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Chart */}
          {chartData.length > 0 && (
            <div className="card no-print">
              <div className="card-header"><h3 className="font-bold">Monthly Sales vs Purchases</h3></div>
              <div className="p-4">
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `₹${(v/1000).toFixed(0)}K`} />
                    <Tooltip formatter={v => formatCurrency(v)} />
                    <Legend />
                    <Bar dataKey="Sales" fill="#3b82f6" radius={[4,4,0,0]} />
                    <Bar dataKey="Purchases" fill="#ef4444" radius={[4,4,0,0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
