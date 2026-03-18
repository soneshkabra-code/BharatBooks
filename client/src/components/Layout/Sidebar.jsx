import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import {
  LayoutDashboard, FileText, ShoppingCart, ReceiptText, FileBarChart2,
  Building2, Users, Package, Landmark, TrendingUp, TrendingDown,
  Upload, Settings, LogOut, ChevronDown, ChevronRight, X,
  IndianRupee, CreditCard, BookOpen, AlertCircle, BarChart3,
  BookMarked, DollarSign, PiggyBank, Calendar, Scale, Plus,
  ArrowDownCircle, ArrowUpCircle, ArrowLeftRight, FileSpreadsheet, Download
} from 'lucide-react';

const navGroups = [
  {
    title: 'Main',
    items: [
      { to: '/', icon: LayoutDashboard, label: 'Dashboard', exact: true }
    ]
  },
  {
    title: 'Sales',
    icon: TrendingUp,
    items: [
      { to: '/sales/invoices', icon: FileText, label: 'Invoices' },
      { to: '/sales/credit-notes', icon: ReceiptText, label: 'Credit Notes' },
    ]
  },
  {
    title: 'Vouchers',
    icon: ArrowDownCircle,
    items: [
      { to: '/vouchers/receipt', icon: ArrowDownCircle, label: 'Receipt Entry' },
      { to: '/vouchers/payment', icon: ArrowUpCircle,   label: 'Payment Entry' },
      { to: '/vouchers/contra',  icon: ArrowLeftRight,  label: 'Contra Entry' },
    ]
  },
  {
    title: 'Purchases',
    icon: TrendingDown,
    items: [
      { to: '/purchases/bills', icon: ShoppingCart, label: 'Purchase Bills' },
    ]
  },
  {
    title: 'GST Compliance',
    icon: IndianRupee,
    items: [
      { to: '/gst/gstr1', icon: FileBarChart2, label: 'GSTR-1 (Sales)' },
      { to: '/gst/gstr3b', icon: FileBarChart2, label: 'GSTR-3B (Summary)' },
      { to: '/gst/gstr2b', icon: FileBarChart2, label: 'GSTR-2B (Purchase)' },
      { to: '/gst/tds', icon: CreditCard, label: 'TDS / TCS' },
    ]
  },
  {
    title: 'Banking',
    icon: Landmark,
    items: [
      { to: '/banking/accounts', icon: Landmark, label: 'Bank Accounts' },
      { to: '/banking/transactions', icon: CreditCard, label: 'Transactions' },
      { to: '/banking/statement', icon: Upload, label: 'Upload Statement' },
    ]
  },
  {
    title: 'Accounting',
    icon: BookMarked,
    items: [
      { to: '/accounting/journal-entries', icon: BookOpen, label: 'Journal Entries' },
      { to: '/accounting/expenses', icon: TrendingDown, label: 'Expenses' },
      { to: '/accounting/other-income', icon: DollarSign, label: 'Other Income' },
      { to: '/accounting/cash-book', icon: PiggyBank, label: 'Cash Book' },
    ]
  },
  {
    title: 'Reports',
    icon: BarChart3,
    items: [
      { to: '/reports/profit-loss', icon: TrendingUp, label: 'Profit & Loss' },
      { to: '/reports/balance-sheet', icon: BookOpen, label: 'Balance Sheet' },
      { to: '/reports/trial-balance', icon: Scale, label: 'Trial Balance' },
      { to: '/reports/day-book', icon: Calendar, label: 'Day Book' },
      { to: '/reports/ledger', icon: BookMarked, label: 'Ledger' },
      { to: '/reports/sales-register', icon: FileSpreadsheet, label: 'Sales Register' },
      { to: '/reports/purchase-register', icon: FileSpreadsheet, label: 'Purchase Register' },
      { to: '/reports/receivables', icon: AlertCircle, label: 'Receivables' },
      { to: '/reports/payables', icon: AlertCircle, label: 'Payables' },
    ]
  },
  {
    title: 'Masters',
    icon: Users,
    items: [
      { to: '/masters/customers', icon: Users, label: 'Customers' },
      { to: '/masters/vendors', icon: Building2, label: 'Vendors' },
      { to: '/masters/items', icon: Package, label: 'Items / Services' },
    ]
  },
  {
    title: 'Settings',
    items: [
      { to: '/settings/company', icon: Settings, label: 'Company Settings' },
    ]
  }
];

export default function Sidebar({ mobile, onClose }) {
  const { user, currentCompany, companies, switchCompany, logout } = useApp();
  const navigate = useNavigate();
  const [expandedGroups, setExpandedGroups] = useState({ 'Sales': true, 'GST Compliance': true, 'Banking': true, 'Reports': false, 'Masters': false, 'Purchases': true, 'Accounting': false, 'Vouchers': true });
  const [showCompanySwitcher, setShowCompanySwitcher] = useState(false);

  const toggleGroup = (title) => setExpandedGroups(prev => ({ ...prev, [title]: !prev[title] }));

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className={`flex flex-col h-full bg-white border-r border-gray-200 ${mobile ? 'w-72' : 'w-64'}`}>
      {/* Logo & Company */}
      <div className="p-4 border-b border-gray-200">
        {mobile && (
          <button onClick={onClose} className="absolute top-4 right-4 p-1 rounded-lg hover:bg-gray-100">
            <X size={18} />
          </button>
        )}
        {/* Brand */}
        <div className="flex items-center gap-2 mb-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary-600 to-primary-700 flex items-center justify-center">
            <span className="text-white font-bold text-sm">BB</span>
          </div>
          <div>
            <div className="font-bold text-gray-900 leading-none">BharatBooks</div>
            <div className="text-xs text-gray-400">Smart Accounting</div>
          </div>
        </div>
        {/* Company Switcher */}
        {currentCompany && (
          <button
            onClick={() => setShowCompanySwitcher(!showCompanySwitcher)}
            className="w-full flex items-center justify-between p-2.5 rounded-lg bg-gray-50 hover:bg-gray-100 transition-colors text-left"
          >
            <div className="min-w-0 flex-1">
              <div className="text-xs text-gray-400">Active Company</div>
              <div className="text-sm font-semibold text-gray-800 truncate">{currentCompany.name}</div>
              {currentCompany.gstin && <div className="text-xs text-gray-400 font-mono">{currentCompany.gstin}</div>}
            </div>
            <ChevronDown size={14} className={`text-gray-400 flex-shrink-0 transition-transform ${showCompanySwitcher ? 'rotate-180' : ''}`} />
          </button>
        )}
        {showCompanySwitcher && (
          <div className="mt-1 border border-gray-200 rounded-lg overflow-hidden">
            {companies.map(company => (
              <button key={company.id} onClick={() => { switchCompany(company); setShowCompanySwitcher(false); }}
                className={`w-full text-left px-3 py-2 text-sm hover:bg-primary-50 transition-colors ${company.id === currentCompany?.id ? 'bg-primary-50 text-primary-700 font-medium' : 'text-gray-700'}`}>
                {company.name}
              </button>
            ))}
            <button onClick={() => { setShowCompanySwitcher(false); navigate('/setup'); }}
              className="w-full text-left px-3 py-2 text-sm text-primary-600 hover:bg-primary-50 border-t border-gray-200 flex items-center gap-1.5 font-medium">
              <Plus size={13} />Add Company
            </button>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-3 px-2">
        {navGroups.map(group => (
          <div key={group.title}>
            {group.items.length === 1 && group.title === 'Main' ? (
              group.items.map(item => (
                <NavLink key={item.to} to={item.to} end={item.exact}
                  className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                  onClick={mobile ? onClose : undefined}>
                  <item.icon size={16} />
                  <span>{item.label}</span>
                </NavLink>
              ))
            ) : (
              <>
                <button onClick={() => toggleGroup(group.title)}
                  className="w-full flex items-center justify-between px-3 py-1.5 mt-2 rounded-lg hover:bg-gray-50 transition-colors">
                  <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">{group.title}</span>
                  {expandedGroups[group.title] ? <ChevronDown size={12} className="text-gray-300" /> : <ChevronRight size={12} className="text-gray-300" />}
                </button>
                {expandedGroups[group.title] && group.items.map(item => (
                  <NavLink key={item.to} to={item.to}
                    className={({ isActive }) => `sidebar-link ml-2 ${isActive ? 'active' : ''}`}
                    onClick={mobile ? onClose : undefined}>
                    <item.icon size={15} />
                    <span>{item.label}</span>
                  </NavLink>
                ))}
              </>
            )}
          </div>
        ))}
      </nav>

      {/* User Footer */}
      <div className="p-3 border-t border-gray-200">
        <div className="flex items-center gap-3 p-2 rounded-lg">
          <div className="w-8 h-8 rounded-full bg-primary-100 flex items-center justify-center flex-shrink-0">
            <span className="text-primary-700 font-bold text-sm">{(user?.full_name || user?.username || 'U')[0].toUpperCase()}</span>
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold text-gray-800 truncate">{user?.full_name || user?.username}</div>
            <div className="text-xs text-gray-400 truncate">{user?.email}</div>
          </div>
          <button onClick={handleLogout} className="p-1.5 rounded-lg hover:bg-red-50 text-gray-400 hover:text-red-500 transition-colors" title="Logout">
            <LogOut size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
