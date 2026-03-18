import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import { STATES } from '../../utils/api';
import { Building2, ChevronRight } from 'lucide-react';

export default function Setup() {
  const [form, setForm] = useState({
    name: '', legal_name: '', gstin: '', pan: '', tan: '', address: '',
    city: '', state: '', state_code: '', pincode: '', phone: '', email: '',
    gst_registration_type: 'regular', financial_year_start: '04'
  });
  const [loading, setLoading] = useState(false);
  const { refreshCompanies, setCurrentCompany } = useApp();
  const navigate = useNavigate();

  const handleStateChange = (e) => {
    const stateCode = e.target.value;
    const state = STATES.find(s => s.code === stateCode);
    setForm(p => ({ ...p, state_code: stateCode, state: state?.name || '' }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const company = await api.post('/companies', form);
      const companies = await refreshCompanies();
      setCurrentCompany(company);
      localStorage.setItem('currentCompany', company.id);
      toast.success('Company created successfully!');
      navigate('/');
    } catch (err) {
      toast.error(err.error || 'Failed to create company');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-50 to-white flex items-center justify-center p-4">
      <div className="w-full max-w-2xl">
        <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-primary-600 flex items-center justify-center mx-auto mb-4">
            <Building2 size={28} className="text-white" />
          </div>
          <h1 className="text-3xl font-bold text-gray-900">Setup Your Company</h1>
          <p className="text-gray-500 mt-2">Enter your business details to get started with BharatBooks</p>
        </div>

        <div className="card">
          <form onSubmit={handleSubmit} className="p-6 space-y-6">
            <div>
              <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-4 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-primary-100 text-primary-600 flex items-center justify-center text-xs font-bold">1</span>
                Basic Information
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="label">Business Name *</label>
                  <input className="input-field" placeholder="Sharma Enterprises" value={form.name} onChange={e => setForm(p => ({...p, name: e.target.value}))} required />
                </div>
                <div>
                  <label className="label">Legal Name</label>
                  <input className="input-field" placeholder="Sharma Enterprises Private Limited" value={form.legal_name} onChange={e => setForm(p => ({...p, legal_name: e.target.value}))} />
                </div>
                <div>
                  <label className="label">GST Registration Type</label>
                  <select className="input-field" value={form.gst_registration_type} onChange={e => setForm(p => ({...p, gst_registration_type: e.target.value}))}>
                    <option value="regular">Regular Taxpayer</option>
                    <option value="composition">Composition Scheme</option>
                    <option value="unregistered">Unregistered</option>
                    <option value="sez">SEZ Unit</option>
                  </select>
                </div>
                <div>
                  <label className="label">Financial Year Start</label>
                  <select className="input-field" value={form.financial_year_start} onChange={e => setForm(p => ({...p, financial_year_start: e.target.value}))}>
                    <option value="04">April (Standard Indian FY)</option>
                    <option value="01">January</option>
                  </select>
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-4 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-primary-100 text-primary-600 flex items-center justify-center text-xs font-bold">2</span>
                Tax Details
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="label">GSTIN</label>
                  <input className="input-field font-mono uppercase" placeholder="27AAPCA1234A1Z5" maxLength={15} value={form.gstin} onChange={e => setForm(p => ({...p, gstin: e.target.value.toUpperCase()}))} />
                </div>
                <div>
                  <label className="label">PAN</label>
                  <input className="input-field font-mono uppercase" placeholder="AAPCA1234A" maxLength={10} value={form.pan} onChange={e => setForm(p => ({...p, pan: e.target.value.toUpperCase()}))} />
                </div>
                <div>
                  <label className="label">TAN (for TDS)</label>
                  <input className="input-field font-mono uppercase" placeholder="MUMC12345A" maxLength={10} value={form.tan} onChange={e => setForm(p => ({...p, tan: e.target.value.toUpperCase()}))} />
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-4 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-primary-100 text-primary-600 flex items-center justify-center text-xs font-bold">3</span>
                Address & Contact
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="label">Address</label>
                  <textarea className="input-field" rows={2} placeholder="Street address, Building, Area" value={form.address} onChange={e => setForm(p => ({...p, address: e.target.value}))} />
                </div>
                <div>
                  <label className="label">City</label>
                  <input className="input-field" placeholder="Mumbai" value={form.city} onChange={e => setForm(p => ({...p, city: e.target.value}))} />
                </div>
                <div>
                  <label className="label">State</label>
                  <select className="input-field" value={form.state_code} onChange={handleStateChange}>
                    <option value="">Select State</option>
                    {STATES.map(s => <option key={s.code} value={s.code}>{s.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Pincode</label>
                  <input className="input-field" placeholder="400001" maxLength={6} value={form.pincode} onChange={e => setForm(p => ({...p, pincode: e.target.value}))} />
                </div>
                <div>
                  <label className="label">Phone</label>
                  <input className="input-field" placeholder="+91 98765 43210" value={form.phone} onChange={e => setForm(p => ({...p, phone: e.target.value}))} />
                </div>
                <div>
                  <label className="label">Email</label>
                  <input type="email" className="input-field" placeholder="info@company.com" value={form.email} onChange={e => setForm(p => ({...p, email: e.target.value}))} />
                </div>
              </div>
            </div>

            <button type="submit" disabled={!form.name || loading} className="w-full btn-primary btn-lg justify-center">
              {loading ? 'Creating Company...' : <>Create Company & Start <ChevronRight size={18} /></>}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
