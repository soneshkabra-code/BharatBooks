import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import api from '../../utils/api';
import toast from 'react-hot-toast';
import { Plus, X, Edit, Search, Users } from 'lucide-react';
import { STATES } from '../../utils/api';

export default function Customers() {
  const { currentCompany } = useApp();
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', gstin: '', pan: '', registration_type: 'regular', address: '', city: '', state: '', state_code: '', pincode: '', phone: '', email: '', credit_limit: 0, credit_days: 30 });
  const [saving, setSaving] = useState(false);

  const load = async () => {
    if (!currentCompany) return;
    const data = await api.get(`/masters/customers?company_id=${currentCompany.id}${search ? `&search=${search}` : ''}`);
    setCustomers(data);
  };

  useEffect(() => { load(); }, [currentCompany?.id, search]);

  const openAdd = () => { setEditing(null); setForm({ name: '', gstin: '', pan: '', registration_type: 'regular', address: '', city: '', state: '', state_code: '', pincode: '', phone: '', email: '', credit_limit: 0, credit_days: 30 }); setShowModal(true); };
  const openEdit = (c) => { setEditing(c.id); setForm({ ...c }); setShowModal(true); };

  const handleSave = async () => {
    if (!form.name) return toast.error('Name required');
    setSaving(true);
    try {
      if (editing) await api.put(`/masters/customers/${editing}`, form);
      else await api.post('/masters/customers', { company_id: currentCompany.id, ...form });
      toast.success(editing ? 'Updated' : 'Customer added');
      setShowModal(false); load();
    } catch (e) { toast.error('Failed to save'); }
    finally { setSaving(false); }
  };

  return (
    <div className="space-y-5 fade-in">
      <div className="page-header">
        <div><h1 className="page-title">Customers</h1><p className="page-subtitle">{customers.length} customers</p></div>
        <button onClick={openAdd} className="btn-primary"><Plus size={16} /> Add Customer</button>
      </div>

      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input className="input-field pl-8 max-w-sm" placeholder="Search name, GSTIN, phone..." value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      <div className="table-container">
        <table className="table">
          <thead><tr><th>Name</th><th>GSTIN</th><th>PAN</th><th>Type</th><th>City</th><th>Phone</th><th>Credit Days</th><th>Actions</th></tr></thead>
          <tbody>
            {customers.length === 0 ? <tr><td colSpan={8} className="text-center py-10 text-gray-400"><Users size={28} className="mx-auto mb-2 opacity-30" /><p>No customers yet</p></td></tr>
            : customers.map(c => (
              <tr key={c.id}>
                <td className="font-medium">{c.name}</td>
                <td className="font-mono text-xs text-gray-500">{c.gstin || '—'}</td>
                <td className="font-mono text-xs text-gray-500">{c.pan || '—'}</td>
                <td><span className={`badge ${c.registration_type === 'regular' ? 'badge-blue' : c.registration_type === 'unregistered' ? 'badge-gray' : 'badge-green'}`}>{c.registration_type}</span></td>
                <td className="text-gray-500">{c.city || '—'}</td>
                <td className="text-gray-500">{c.phone || '—'}</td>
                <td className="text-center">{c.credit_days} days</td>
                <td><button onClick={() => openEdit(c)} className="p-1.5 rounded hover:bg-gray-100 text-gray-400"><Edit size={13} /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal max-w-2xl" onClick={e => e.stopPropagation()}>
            <div className="p-6">
              <div className="flex justify-between mb-5"><h3 className="text-lg font-bold">{editing ? 'Edit' : 'Add'} Customer</h3><button onClick={() => setShowModal(false)}><X size={18} /></button></div>
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2"><label className="label">Customer Name *</label><input className="input-field" value={form.name} onChange={e => setForm(p=>({...p,name:e.target.value}))} /></div>
                <div><label className="label">GSTIN</label><input className="input-field font-mono uppercase" maxLength={15} value={form.gstin||''} onChange={e => setForm(p=>({...p,gstin:e.target.value.toUpperCase()}))} /></div>
                <div><label className="label">PAN</label><input className="input-field font-mono uppercase" maxLength={10} value={form.pan||''} onChange={e => setForm(p=>({...p,pan:e.target.value.toUpperCase()}))} /></div>
                <div><label className="label">Registration Type</label>
                  <select className="input-field" value={form.registration_type} onChange={e => setForm(p=>({...p,registration_type:e.target.value}))}>
                    <option value="regular">Regular</option><option value="composition">Composition</option>
                    <option value="unregistered">Unregistered</option><option value="sez">SEZ</option>
                  </select>
                </div>
                <div><label className="label">State</label>
                  <select className="input-field" value={form.state_code||''} onChange={e => { const s=STATES.find(s=>s.code===e.target.value); setForm(p=>({...p,state_code:e.target.value,state:s?.name||''})); }}>
                    <option value="">Select</option>{STATES.map(s=><option key={s.code} value={s.code}>{s.name}</option>)}
                  </select>
                </div>
                <div><label className="label">City</label><input className="input-field" value={form.city||''} onChange={e => setForm(p=>({...p,city:e.target.value}))} /></div>
                <div><label className="label">Pincode</label><input className="input-field" maxLength={6} value={form.pincode||''} onChange={e => setForm(p=>({...p,pincode:e.target.value}))} /></div>
                <div><label className="label">Phone</label><input className="input-field" value={form.phone||''} onChange={e => setForm(p=>({...p,phone:e.target.value}))} /></div>
                <div><label className="label">Email</label><input type="email" className="input-field" value={form.email||''} onChange={e => setForm(p=>({...p,email:e.target.value}))} /></div>
                <div><label className="label">Credit Limit (₹)</label><input type="number" className="input-field" value={form.credit_limit||0} onChange={e => setForm(p=>({...p,credit_limit:parseFloat(e.target.value)||0}))} /></div>
                <div><label className="label">Credit Days</label><input type="number" className="input-field" value={form.credit_days||30} onChange={e => setForm(p=>({...p,credit_days:parseInt(e.target.value)||30}))} /></div>
                <div className="col-span-2"><label className="label">Address</label><textarea className="input-field" rows={2} value={form.address||''} onChange={e => setForm(p=>({...p,address:e.target.value}))} /></div>
              </div>
              <div className="flex gap-3 mt-5"><button onClick={() => setShowModal(false)} className="btn-secondary flex-1">Cancel</button><button onClick={handleSave} disabled={saving} className="btn-primary flex-1">Save</button></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
