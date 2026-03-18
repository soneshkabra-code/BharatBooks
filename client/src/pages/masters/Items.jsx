import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import api, { formatCurrency, GST_RATES, UNITS } from '../../utils/api';
import toast from 'react-hot-toast';
import { Plus, X, Edit, Search, Package } from 'lucide-react';

export default function Items() {
  const { currentCompany } = useApp();
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', description: '', type: 'goods', hsn_sac_code: '', unit: 'NOS', purchase_price: 0, selling_price: 0, gst_rate: 18, cess_rate: 0 });
  const [saving, setSaving] = useState(false);

  const load = async () => {
    if (!currentCompany) return;
    setItems(await api.get(`/masters/items?company_id=${currentCompany.id}${search ? `&search=${search}` : ''}`));
  };

  useEffect(() => { load(); }, [currentCompany?.id, search]);

  const openAdd = () => { setEditing(null); setForm({ name: '', description: '', type: 'goods', hsn_sac_code: '', unit: 'NOS', purchase_price: 0, selling_price: 0, gst_rate: 18, cess_rate: 0 }); setShowModal(true); };
  const openEdit = (item) => { setEditing(item.id); setForm({...item}); setShowModal(true); };

  const handleSave = async () => {
    if (!form.name) return toast.error('Name required');
    setSaving(true);
    try {
      if (editing) await api.put(`/masters/items/${editing}`, form);
      else await api.post('/masters/items', { company_id: currentCompany.id, ...form });
      toast.success(editing ? 'Updated' : 'Item added');
      setShowModal(false); load();
    } catch { toast.error('Failed'); } finally { setSaving(false); }
  };

  return (
    <div className="space-y-5 fade-in">
      <div className="page-header">
        <div><h1 className="page-title">Items / Services</h1><p className="page-subtitle">{items.length} items</p></div>
        <button onClick={openAdd} className="btn-primary"><Plus size={16} /> Add Item</button>
      </div>

      <div className="relative">
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input className="input-field pl-8 max-w-sm" placeholder="Search item name, HSN/SAC..." value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      <div className="table-container">
        <table className="table">
          <thead><tr><th>Name</th><th>Type</th><th>HSN/SAC</th><th>Unit</th><th className="text-right">Purchase Price</th><th className="text-right">Selling Price</th><th>GST%</th><th>Actions</th></tr></thead>
          <tbody>
            {items.length === 0 ? <tr><td colSpan={8} className="text-center py-10 text-gray-400"><Package size={28} className="mx-auto mb-2 opacity-30" /><p>No items yet</p></td></tr>
            : items.map(item => (
              <tr key={item.id}>
                <td><p className="font-medium">{item.name}</p>{item.description && <p className="text-xs text-gray-400">{item.description}</p>}</td>
                <td><span className={`badge ${item.type === 'goods' ? 'badge-blue' : 'badge-green'}`}>{item.type}</span></td>
                <td className="font-mono text-xs">{item.hsn_sac_code || '—'}</td>
                <td>{item.unit}</td>
                <td className="text-right tabular-nums">{formatCurrency(item.purchase_price)}</td>
                <td className="text-right tabular-nums font-semibold">{formatCurrency(item.selling_price)}</td>
                <td><span className="badge-orange">{item.gst_rate}%</span></td>
                <td><button onClick={() => openEdit(item)} className="p-1.5 rounded hover:bg-gray-100 text-gray-400"><Edit size={13} /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal max-w-lg" onClick={e => e.stopPropagation()}>
            <div className="p-6">
              <div className="flex justify-between mb-5"><h3 className="text-lg font-bold">{editing ? 'Edit' : 'Add'} Item/Service</h3><button onClick={() => setShowModal(false)}><X size={18} /></button></div>
              <div className="space-y-4">
                <div><label className="label">Name *</label><input className="input-field" value={form.name} onChange={e => setForm(p=>({...p,name:e.target.value}))} /></div>
                <div><label className="label">Description</label><textarea className="input-field" rows={2} value={form.description||''} onChange={e => setForm(p=>({...p,description:e.target.value}))} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><label className="label">Type</label>
                    <select className="input-field" value={form.type} onChange={e => setForm(p=>({...p,type:e.target.value}))}>
                      <option value="goods">Goods (HSN)</option><option value="service">Service (SAC)</option>
                    </select>
                  </div>
                  <div><label className="label">Unit</label>
                    <select className="input-field" value={form.unit} onChange={e => setForm(p=>({...p,unit:e.target.value}))}>
                      {UNITS.map(u => <option key={u}>{u}</option>)}
                    </select>
                  </div>
                  <div><label className="label">{form.type === 'service' ? 'SAC' : 'HSN'} Code</label><input className="input-field font-mono" value={form.hsn_sac_code||''} onChange={e => setForm(p=>({...p,hsn_sac_code:e.target.value}))} /></div>
                  <div><label className="label">GST Rate %</label>
                    <select className="input-field" value={form.gst_rate} onChange={e => setForm(p=>({...p,gst_rate:parseFloat(e.target.value)}))}>
                      {GST_RATES.map(r => <option key={r} value={r}>{r}%</option>)}
                    </select>
                  </div>
                  <div><label className="label">Purchase Price (₹)</label><input type="number" className="input-field" value={form.purchase_price||0} onChange={e => setForm(p=>({...p,purchase_price:parseFloat(e.target.value)||0}))} /></div>
                  <div><label className="label">Selling Price (₹)</label><input type="number" className="input-field" value={form.selling_price||0} onChange={e => setForm(p=>({...p,selling_price:parseFloat(e.target.value)||0}))} /></div>
                </div>
              </div>
              <div className="flex gap-3 mt-5"><button onClick={() => setShowModal(false)} className="btn-secondary flex-1">Cancel</button><button onClick={handleSave} disabled={saving} className="btn-primary flex-1">Save</button></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
