import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import api, { formatCurrency, formatDate, getStatusBadge } from '../utils/api';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { TrendingUp, TrendingDown, IndianRupee, AlertTriangle, Landmark, FileText, Plus, ArrowRight, RotateCw } from 'lucide-react';

function StatCard({ title, amount, subText, icon: Icon, iconBg, change, loading }) {
  return (
    <div className="stat-card fade-in">
      <div className={`stat-icon ${iconBg}`}>
        <Icon size={22} className="text-white" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs text-gray-500 font-semibold uppercase tracking-wide">{title}</p>
        <p className="text-2xl font-bold text-gray-900 mt-0.5 tabular-nums">{loading ? '...' : formatCurrency(amount)}</p>
        {subText && <p className="text-xs text-gray-500 mt-0.5">{subText}</p>}
      </div>
    </div>
  );
}

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

export default function Dashboard() {
  const { currentCompany } = useApp();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!currentCompany) return;
    setLoading(true);
    try {
      const d = await api.get(`/reports/dashboard?company_id=${currentCompany.id}`);
      setData(d);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [currentCompany?.id]);

  const stats = data?.stats || {};
  const trend = data?.monthly_trend || [];
  const topCustomers = data?.top_customers || [];
  const recentInvoices = data?.recent_invoices || [];

  const chartData = trend.map(t => ({
    name: t.month,
    Sales: parseFloat(t.sales || 0)
  }));

  const customerChartData = topCustomers.map((c, i) => ({ name: c.customer_name, value: parseFloat(c.total_revenue || 0), color: COLORS[i] }));

  return (
    <div className="space-y-6 fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">{currentCompany?.name} — Welcome back! Here's your financial overview.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="btn-secondary btn-sm">
            <RotateCw size={14} />
            Refresh
          </button>
          <Link to="/sales/invoices/new" className="btn-primary btn-sm">
            <Plus size={14} /> New Invoice
          </Link>
        </div>
      </div>

      {/* GST Banner */}
      {stats.gst_payable?.total > 0 && (
        <div className="bg-gradient-to-r from-orange-500 to-orange-600 rounded-xl p-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <IndianRupee size={20} />
            <div>
              <p className="font-semibold">GST Payable This Month</p>
              <p className="text-orange-100 text-sm">CGST: {formatCurrency(stats.gst_payable?.cgst)} | SGST: {formatCurrency(stats.gst_payable?.sgst)} | IGST: {formatCurrency(stats.gst_payable?.igst)}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-2xl font-bold">{formatCurrency(stats.gst_payable?.total)}</p>
            <Link to="/gst/gstr3b" className="text-orange-100 text-xs hover:text-white">View GSTR-3B →</Link>
          </div>
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="This Month Sales" amount={stats.this_month_sales?.amount} subText={`${stats.this_month_sales?.count || 0} invoices`} icon={TrendingUp} iconBg="bg-blue-500" loading={loading} />
        <StatCard title="Outstanding Receivables" amount={stats.outstanding_receivables?.amount} subText={`${stats.outstanding_receivables?.count || 0} invoices pending`} icon={AlertTriangle} iconBg={stats.overdue_receivables?.amount > 0 ? "bg-red-500" : "bg-yellow-500"} loading={loading} />
        <StatCard title="This Month Purchases" amount={stats.this_month_purchases?.amount} subText="Total purchase bills" icon={TrendingDown} iconBg="bg-purple-500" loading={loading} />
        <StatCard title="Bank Balance" amount={stats.bank_balance} subText="Across all accounts" icon={Landmark} iconBg="bg-green-500" loading={loading} />
      </div>

      {/* Overdue Alert */}
      {stats.overdue_receivables?.amount > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <AlertTriangle size={18} className="text-red-500 flex-shrink-0" />
            <div>
              <p className="font-semibold text-red-800">{stats.overdue_receivables.count} overdue invoices — {formatCurrency(stats.overdue_receivables.amount)}</p>
              <p className="text-red-600 text-sm">These invoices have passed their due dates. Follow up with customers.</p>
            </div>
          </div>
          <Link to="/reports/receivables" className="btn-danger btn-sm whitespace-nowrap">View All</Link>
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Revenue Chart */}
        <div className="card lg:col-span-2">
          <div className="card-header">
            <div>
              <h3 className="font-bold text-gray-900">Revenue Trend</h3>
              <p className="text-xs text-gray-400">Last 6 months sales</p>
            </div>
            <Link to="/reports/profit-loss" className="text-xs text-primary-600 hover:underline flex items-center gap-1">Full Report <ArrowRight size={12} /></Link>
          </div>
          <div className="p-4">
            {chartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={220}>
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `₹${(v/1000).toFixed(0)}K`} />
                  <Tooltip formatter={v => formatCurrency(v)} />
                  <Area type="monotone" dataKey="Sales" stroke="#3b82f6" fill="url(#salesGrad)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-52 flex items-center justify-center text-gray-400">
                <div className="text-center">
                  <FileText size={32} className="mx-auto mb-2 opacity-30" />
                  <p className="text-sm">No data yet — create some invoices!</p>
                  <Link to="/sales/invoices/new" className="btn-primary btn-sm mt-3 inline-flex">Create Invoice</Link>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Top Customers */}
        <div className="card">
          <div className="card-header">
            <h3 className="font-bold text-gray-900">Top Customers</h3>
          </div>
          <div className="p-4">
            {customerChartData.length > 0 ? (
              <>
                <ResponsiveContainer width="100%" height={150}>
                  <PieChart>
                    <Pie data={customerChartData} cx="50%" cy="50%" innerRadius={40} outerRadius={70} dataKey="value">
                      {customerChartData.map((entry, index) => <Cell key={index} fill={entry.color} />)}
                    </Pie>
                    <Tooltip formatter={v => formatCurrency(v)} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="space-y-2 mt-2">
                  {customerChartData.map((c, i) => (
                    <div key={i} className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2">
                        <div className="w-2.5 h-2.5 rounded-full" style={{ background: c.color }} />
                        <span className="text-gray-700 truncate max-w-24">{c.name}</span>
                      </div>
                      <span className="font-semibold text-gray-900">{formatCurrency(c.value)}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="h-48 flex items-center justify-center text-gray-400 text-sm text-center">
                <div><p>No customer data yet</p><Link to="/masters/customers" className="text-primary-600 hover:underline text-xs mt-1 block">Add customers →</Link></div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Invoices */}
      <div className="card">
        <div className="card-header">
          <h3 className="font-bold text-gray-900">Recent Invoices</h3>
          <Link to="/sales/invoices" className="text-xs text-primary-600 hover:underline flex items-center gap-1">View All <ArrowRight size={12} /></Link>
        </div>
        <div className="table-container">
          <table className="table">
            <thead><tr><th>Invoice #</th><th>Customer</th><th>Date</th><th>Amount</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {recentInvoices.length === 0 ? (
                <tr><td colSpan={6} className="text-center py-8 text-gray-400">No invoices yet. <Link to="/sales/invoices/new" className="text-primary-600 hover:underline">Create your first invoice</Link></td></tr>
              ) : recentInvoices.map(inv => (
                <tr key={inv.id}>
                  <td className="font-mono font-semibold text-primary-600">{inv.invoice_number}</td>
                  <td className="font-medium">{inv.customer_name}</td>
                  <td className="text-gray-500">{formatDate(inv.invoice_date)}</td>
                  <td className="font-bold tabular-nums">{formatCurrency(inv.total_amount)}</td>
                  <td><span className={getStatusBadge(inv.status)}>{inv.status}</span></td>
                  <td><Link to={`/sales/invoices/${inv.id}/edit`} className="text-primary-500 hover:text-primary-700 text-xs">View</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { to: '/sales/invoices/new', label: 'New Invoice', icon: '📄', bg: 'bg-blue-50 hover:bg-blue-100' },
          { to: '/purchases/bills/new', label: 'Record Purchase', icon: '🛒', bg: 'bg-green-50 hover:bg-green-100' },
          { to: '/banking/statement', label: 'Upload Bank Stmt', icon: '🏦', bg: 'bg-purple-50 hover:bg-purple-100' },
          { to: '/gst/gstr3b', label: 'GST Returns', icon: '📊', bg: 'bg-orange-50 hover:bg-orange-100' },
        ].map(action => (
          <Link key={action.to} to={action.to} className={`${action.bg} rounded-xl p-4 text-center transition-colors cursor-pointer`}>
            <div className="text-2xl mb-2">{action.icon}</div>
            <p className="text-sm font-semibold text-gray-700">{action.label}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
