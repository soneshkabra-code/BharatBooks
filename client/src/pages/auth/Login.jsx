import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import toast from 'react-hot-toast';
import { Eye, EyeOff, IndianRupee } from 'lucide-react';

export default function Login() {
  const [form, setForm] = useState({ username: 'admin', password: 'admin123' });
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const { login } = useApp();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const data = await login(form.username, form.password);
      toast.success(`Welcome back, ${data.user.full_name || data.user.username}!`);
      navigate('/');
    } catch (err) {
      toast.error(err.error || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-gradient-to-br from-primary-900 via-primary-800 to-primary-900">
      {/* Left panel */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-center p-12 text-white">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-12 h-12 rounded-xl bg-white/20 flex items-center justify-center">
            <IndianRupee size={24} />
          </div>
          <div>
            <h1 className="text-3xl font-bold">BharatBooks</h1>
            <p className="text-primary-200 text-sm">Smart Accounting for India</p>
          </div>
        </div>
        <h2 className="text-4xl font-bold mb-6 leading-tight">Complete GST & Income Tax<br />Compliant Accounting</h2>
        <div className="space-y-4 text-primary-100">
          {['Auto GST Return Generation (GSTR-1, GSTR-3B, GSTR-2B)', 'Smart Bank Statement Analysis & Auto-Categorization', 'Professional Invoices with e-Invoice Support', 'Complete Income Tax & TDS Management', 'Real-time P&L, Balance Sheet & Reports', 'Mobile-Friendly for On-the-Go Access'].map(f => (
            <div key={f} className="flex items-center gap-3">
              <div className="w-5 h-5 rounded-full bg-green-400 flex items-center justify-center flex-shrink-0">
                <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
              </div>
              <span>{f}</span>
            </div>
          ))}
        </div>
        <div className="mt-12 p-4 bg-white/10 rounded-xl">
          <p className="text-sm text-primary-200">🇮🇳 Built specifically for Indian businesses — GST, TDS, Income Tax all built-in</p>
        </div>
      </div>

      {/* Right panel */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md">
          <div className="bg-white rounded-2xl shadow-2xl p-8">
            <div className="text-center mb-8">
              <div className="w-14 h-14 rounded-2xl bg-primary-600 flex items-center justify-center mx-auto mb-4">
                <span className="text-white font-bold text-xl">BB</span>
              </div>
              <h2 className="text-2xl font-bold text-gray-900">Sign In</h2>
              <p className="text-gray-500 text-sm mt-1">Access your BharatBooks account</p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="label">Username or Email</label>
                <input type="text" className="input-field" placeholder="admin" value={form.username}
                  onChange={e => setForm(p => ({ ...p, username: e.target.value }))} required autoFocus />
              </div>
              <div>
                <label className="label">Password</label>
                <div className="relative">
                  <input type={showPass ? 'text' : 'password'} className="input-field pr-10" placeholder="••••••••" value={form.password}
                    onChange={e => setForm(p => ({ ...p, password: e.target.value }))} required />
                  <button type="button" onClick={() => setShowPass(!showPass)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                    {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <button type="submit" disabled={loading} className="w-full btn-primary btn-lg justify-center">
                {loading ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : 'Sign In'}
              </button>
            </form>

            <div className="mt-6 p-3 bg-gray-50 rounded-lg text-center">
              <p className="text-xs text-gray-500">Default credentials: <span className="font-mono font-semibold">admin / admin123</span></p>
            </div>
            <p className="text-center text-sm text-gray-500 mt-4">
              New business? <Link to="/register" className="text-primary-600 font-semibold hover:underline">Register here</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
