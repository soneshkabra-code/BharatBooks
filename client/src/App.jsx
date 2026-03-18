import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AppProvider, useApp } from './context/AppContext';
import Layout from './components/Layout/Layout';

// Pages
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import Setup from './pages/auth/Setup';
import Dashboard from './pages/Dashboard';
import Invoices from './pages/sales/Invoices';
import NewInvoice from './pages/sales/NewInvoice';
import CreditNotes from './pages/sales/CreditNotes';
import Bills from './pages/purchases/Bills';
import NewBill from './pages/purchases/NewBill';
import GSTR1 from './pages/gst/GSTR1';
import GSTR3B from './pages/gst/GSTR3B';
import GSTR2B from './pages/gst/GSTR2B';
import TDS from './pages/gst/TDS';
import BankAccounts from './pages/banking/BankAccounts';
import BankTransactions from './pages/banking/BankTransactions';
import BankStatement from './pages/banking/BankStatement';
import ProfitLoss from './pages/reports/ProfitLoss';
import BalanceSheet from './pages/reports/BalanceSheet';
import Receivables from './pages/reports/Receivables';
import Payables from './pages/reports/Payables';
import Customers from './pages/masters/Customers';
import Vendors from './pages/masters/Vendors';
import Items from './pages/masters/Items';
import CompanySettings from './pages/settings/CompanySettings';
import JournalEntries from './pages/accounting/JournalEntries';
import Expenses from './pages/accounting/Expenses';
import OtherIncome from './pages/accounting/OtherIncome';
import CashBook from './pages/accounting/CashBook';
import TrialBalance from './pages/reports/TrialBalance';
import DayBook from './pages/reports/DayBook';
import SalesRegister from './pages/reports/SalesRegister';
import PurchaseRegister from './pages/reports/PurchaseRegister';
import Ledger from './pages/reports/Ledger';
import Vouchers from './pages/vouchers/Vouchers';

function PrivateRoute({ children }) {
  const { user, loading, currentCompany } = useApp();
  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="text-center">
        <div className="w-16 h-16 border-4 border-primary-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
        <p className="text-gray-600 font-medium">Loading BharatBooks...</p>
      </div>
    </div>
  );
  if (!user) return <Navigate to="/login" replace />;
  if (!currentCompany) return <Navigate to="/setup" replace />;
  return children;
}

function PublicRoute({ children }) {
  const { user, loading } = useApp();
  if (loading) return null;
  if (user) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Toaster position="top-right" toastOptions={{ duration: 3000, style: { borderRadius: '10px', background: '#1e293b', color: '#f8fafc', fontSize: '14px' } }} />
        <Routes>
          <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
          <Route path="/register" element={<PublicRoute><Register /></PublicRoute>} />
          <Route path="/setup" element={<Setup />} />
          <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
            <Route index element={<Dashboard />} />
            {/* Sales */}
            <Route path="sales/invoices" element={<Invoices />} />
            <Route path="sales/invoices/new" element={<NewInvoice />} />
            <Route path="sales/invoices/:id/edit" element={<NewInvoice />} />
            <Route path="sales/credit-notes" element={<CreditNotes />} />
            {/* Purchases */}
            <Route path="purchases/bills" element={<Bills />} />
            <Route path="purchases/bills/new" element={<NewBill />} />
            <Route path="purchases/bills/:id/edit" element={<NewBill />} />
            {/* GST */}
            <Route path="gst/gstr1" element={<GSTR1 />} />
            <Route path="gst/gstr3b" element={<GSTR3B />} />
            <Route path="gst/gstr2b" element={<GSTR2B />} />
            <Route path="gst/tds" element={<TDS />} />
            {/* Banking */}
            <Route path="banking/accounts" element={<BankAccounts />} />
            <Route path="banking/transactions" element={<BankTransactions />} />
            <Route path="banking/statement" element={<BankStatement />} />
            {/* Vouchers */}
            <Route path="vouchers" element={<Vouchers />} />
            <Route path="vouchers/:type" element={<Vouchers />} />
            {/* Accounting */}
            <Route path="accounting/journal-entries" element={<JournalEntries />} />
            <Route path="accounting/expenses" element={<Expenses />} />
            <Route path="accounting/other-income" element={<OtherIncome />} />
            <Route path="accounting/cash-book" element={<CashBook />} />
            {/* Reports */}
            <Route path="reports/profit-loss" element={<ProfitLoss />} />
            <Route path="reports/balance-sheet" element={<BalanceSheet />} />
            <Route path="reports/receivables" element={<Receivables />} />
            <Route path="reports/payables" element={<Payables />} />
            <Route path="reports/trial-balance" element={<TrialBalance />} />
            <Route path="reports/day-book" element={<DayBook />} />
            <Route path="reports/ledger" element={<Ledger />} />
            <Route path="reports/sales-register" element={<SalesRegister />} />
            <Route path="reports/purchase-register" element={<PurchaseRegister />} />
            {/* Masters */}
            <Route path="masters/customers" element={<Customers />} />
            <Route path="masters/vendors" element={<Vendors />} />
            <Route path="masters/items" element={<Items />} />
            {/* Settings */}
            <Route path="settings/company" element={<CompanySettings />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
