import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import api, { formatCurrency, calculateLineItem, today, GST_RATES, UNITS } from '../../utils/api';
import toast from 'react-hot-toast';
import { Plus, Trash2, Save, Send, ArrowLeft, Search } from 'lucide-react';

const emptyItem = { description: '', hsn_sac_code: '', quantity: 1, unit: 'NOS', rate: 0, discount_pct: 0, gst_rate: 18, taxable_amount: 0, cgst_rate: 9, cgst_amount: 0, sgst_rate: 9, sgst_amount: 0, igst_rate: 0, igst_amount: 0, cess_rate: 0, cess_amount: 0, total_amount: 0, itc_eligible: 1 };

export default function NewBill() {
  const { currentCompany } = useApp();
  const navigate = useNavigate();
  const { id } = useParams();
  const isEdit = !!id;

  const [form, setForm] = useState({ bill_date: today(), due_date: '', vendor_id: '', vendor_name: '', vendor_gstin: '', vendor_bill_number: '', place_of_supply: '', is_inter_state: 0, notes: '', reverse_charge: 0, itc_eligible: 1 });
  const [items, setItems] = useState([{ ...emptyItem }]);
  const [vendors, setVendors] = useState([]);
  const [itemsList, setItemsList] = useState([]);
  const [vendorSearch, setVendorSearch] = useState('');
  const [showVendorDrop, setShowVendorDrop] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!currentCompany) return;
    api.get(`/masters/vendors?company_id=${currentCompany.id}`).then(setVendors);
    api.get(`/masters/items?company_id=${currentCompany.id}`).then(setItemsList);
    if (isEdit) {
      api.get(`/purchases/bills/${id}`).then(bill => {
        setForm({ bill_date: bill.bill_date, due_date: bill.due_date || '', vendor_id: bill.vendor_id || '', vendor_name: bill.vendor_name, vendor_gstin: bill.vendor_gstin || '', vendor_bill_number: bill.vendor_bill_number || '', place_of_supply: bill.place_of_supply || '', is_inter_state: bill.is_inter_state, notes: bill.notes || '', reverse_charge: bill.reverse_charge || 0, itc_eligible: bill.itc_eligible });
        setVendorSearch(bill.vendor_name);
        setItems(bill.items || [{ ...emptyItem }]);
      });
    }
  }, [currentCompany?.id, id]);

  const updateItem = (idx, field, value) => {
    setItems(prev => {
      const u = [...prev];
      u[idx] = { ...u[idx], [field]: value };
      const item = u[idx];
      const isInter = form.is_inter_state === 1;
      const calc = calculateLineItem(item.rate || 0, item.quantity || 1, item.discount_pct || 0, item.gst_rate || 0, isInter);
      u[idx] = { ...u[idx], ...calc, cgst_rate: isInter ? 0 : item.gst_rate/2, sgst_rate: isInter ? 0 : item.gst_rate/2, igst_rate: isInter ? item.gst_rate : 0 };
      return u;
    });
  };

  const calcTotals = () => items.reduce((acc, item) => {
    acc.taxable += item.taxable_amount || 0; acc.cgst += item.cgst_amount || 0;
    acc.sgst += item.sgst_amount || 0; acc.igst += item.igst_amount || 0;
    acc.total += item.total_amount || 0;
    return acc;
  }, { taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 });

  const totals = calcTotals();

  const handleSave = async (status = 'draft') => {
    if (!form.vendor_name) return toast.error('Vendor name required');
    setSaving(true);
    try {
      const payload = { company_id: currentCompany.id, ...form, ...totals, subtotal: totals.total, discount_amount: 0, cess_amount: 0, paid_amount: 0, balance_due: totals.total, status, items: items.filter(i => i.description) };
      if (isEdit) await api.put(`/purchases/bills/${id}`, payload);
      else await api.post('/purchases/bills', payload);
      toast.success(isEdit ? 'Bill updated!' : 'Bill saved!');
      navigate('/purchases/bills');
    } catch (err) { toast.error(err.error || 'Failed to save'); }
    finally { setSaving(false); }
  };

  const filteredVendors = vendors.filter(v => v.name.toLowerCase().includes(vendorSearch.toLowerCase()));

  return (
    <div className="max-w-5xl mx-auto fade-in">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/purchases/bills')} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500"><ArrowLeft size={18} /></button>
          <div><h1 className="page-title">{isEdit ? 'Edit Bill' : 'New Purchase Bill'}</h1><p className="page-subtitle">Record vendor bill with GST details and ITC</p></div>
        </div>
        <div className="flex gap-2">
          <button onClick={() => handleSave('draft')} disabled={saving} className="btn-secondary btn-sm"><Save size={14} /> Draft</button>
          <button onClick={() => handleSave('posted')} disabled={saving} className="btn-primary btn-sm"><Send size={14} /> Post Bill</button>
        </div>
      </div>

      <div className="card">
        <div className="p-6 space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div><label className="label">Bill Date *</label><input type="date" className="input-field" value={form.bill_date} onChange={e => setForm(p => ({...p, bill_date: e.target.value}))} /></div>
            <div><label className="label">Due Date</label><input type="date" className="input-field" value={form.due_date} onChange={e => setForm(p => ({...p, due_date: e.target.value}))} /></div>
            <div><label className="label">Vendor Bill/Invoice #</label><input className="input-field" placeholder="Original vendor invoice #" value={form.vendor_bill_number} onChange={e => setForm(p => ({...p, vendor_bill_number: e.target.value}))} /></div>
          </div>

          <div className="border-t pt-4">
            <h3 className="text-sm font-bold text-gray-600 mb-3">Vendor Details</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="relative">
                <label className="label">Vendor Name *</label>
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input className="input-field pl-8" placeholder="Search vendor..." value={vendorSearch}
                    onChange={e => { setVendorSearch(e.target.value); setForm(p => ({...p, vendor_name: e.target.value})); setShowVendorDrop(true); }}
                    onFocus={() => setShowVendorDrop(true)} />
                </div>
                {showVendorDrop && vendorSearch && filteredVendors.length > 0 && (
                  <div className="absolute z-20 w-full bg-white border border-gray-200 rounded-lg shadow-lg mt-1 max-h-40 overflow-y-auto">
                    {filteredVendors.slice(0, 8).map(v => (
                      <button key={v.id} className="w-full text-left px-3 py-2 hover:bg-gray-50 text-sm"
                        onClick={() => { setVendorSearch(v.name); setForm(p => ({...p, vendor_id: v.id, vendor_name: v.name, vendor_gstin: v.gstin || '', is_inter_state: v.state_code && currentCompany?.state_code && v.state_code !== currentCompany.state_code ? 1 : 0})); setShowVendorDrop(false); }}>
                        <div className="font-medium">{v.name}</div>
                        {v.gstin && <div className="text-xs text-gray-400 font-mono">{v.gstin}</div>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div><label className="label">Vendor GSTIN</label><input className="input-field font-mono uppercase" maxLength={15} value={form.vendor_gstin} onChange={e => setForm(p => ({...p, vendor_gstin: e.target.value.toUpperCase()}))} /></div>
              <div className="flex items-center gap-2"><input type="checkbox" id="itcEligible" checked={form.itc_eligible === 1} onChange={e => setForm(p => ({...p, itc_eligible: e.target.checked ? 1 : 0}))} /><label htmlFor="itcEligible" className="text-sm font-medium text-gray-700">ITC Eligible (Input Tax Credit)</label></div>
              <div className="flex items-center gap-2"><input type="checkbox" id="rcm" checked={form.reverse_charge === 1} onChange={e => setForm(p => ({...p, reverse_charge: e.target.checked ? 1 : 0}))} /><label htmlFor="rcm" className="text-sm font-medium text-gray-700">Reverse Charge (RCM)</label></div>
            </div>
          </div>

          {/* Items */}
          <div className="border-t pt-4">
            <h3 className="text-sm font-bold text-gray-600 mb-3">Items</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="text-left px-2 py-2 text-xs text-gray-500">Description</th>
                    <th className="text-left px-2 py-2 text-xs text-gray-500 w-24">HSN</th>
                    <th className="text-left px-2 py-2 text-xs text-gray-500 w-16">Qty</th>
                    <th className="text-left px-2 py-2 text-xs text-gray-500 w-24">Rate</th>
                    <th className="text-left px-2 py-2 text-xs text-gray-500 w-20">GST%</th>
                    <th className="text-left px-2 py-2 text-xs text-gray-500 w-28">Total</th>
                    <th className="w-8"></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, idx) => (
                    <tr key={idx} className="border-t border-gray-100">
                      <td className="px-2 py-1"><input className="input-field text-xs" placeholder="Item description" value={item.description} onChange={e => updateItem(idx, 'description', e.target.value)} /></td>
                      <td className="px-2 py-1"><input className="input-field text-xs font-mono" value={item.hsn_sac_code} onChange={e => updateItem(idx, 'hsn_sac_code', e.target.value)} /></td>
                      <td className="px-2 py-1"><input type="number" className="input-field text-xs" min="0" value={item.quantity} onChange={e => updateItem(idx, 'quantity', parseFloat(e.target.value)||0)} /></td>
                      <td className="px-2 py-1"><input type="number" className="input-field text-xs" min="0" value={item.rate} onChange={e => updateItem(idx, 'rate', parseFloat(e.target.value)||0)} /></td>
                      <td className="px-2 py-1"><select className="input-field text-xs" value={item.gst_rate} onChange={e => updateItem(idx, 'gst_rate', parseFloat(e.target.value))}>{GST_RATES.map(r => <option key={r} value={r}>{r}%</option>)}</select></td>
                      <td className="px-2 py-1 font-bold tabular-nums">{formatCurrency(item.total_amount)}</td>
                      <td className="px-2 py-1">{items.length > 1 && <button onClick={() => setItems(p => p.filter((_, i) => i !== idx))} className="p-1 text-red-400 hover:text-red-600"><Trash2 size={13} /></button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button onClick={() => setItems(p => [...p, {...emptyItem}])} className="btn-secondary btn-sm mt-3"><Plus size={14} /> Add Item</button>
          </div>

          {/* Totals */}
          <div className="flex justify-end border-t pt-4">
            <div className="w-64 bg-gray-50 rounded-xl p-4 space-y-2 text-sm">
              <div className="flex justify-between text-gray-600"><span>Taxable</span><span>{formatCurrency(totals.taxable)}</span></div>
              {form.is_inter_state ? <div className="flex justify-between"><span>IGST</span><span>{formatCurrency(totals.igst)}</span></div> : <><div className="flex justify-between"><span>CGST</span><span>{formatCurrency(totals.cgst)}</span></div><div className="flex justify-between"><span>SGST</span><span>{formatCurrency(totals.sgst)}</span></div></>}
              <div className="flex justify-between font-bold text-gray-900 text-base border-t pt-2"><span>Total</span><span>{formatCurrency(totals.total)}</span></div>
              {form.itc_eligible === 1 && <div className="text-xs text-green-600 text-center">✓ ITC Claimable: {formatCurrency((totals.cgst + totals.sgst + totals.igst))}</div>}
            </div>
          </div>
          <div><label className="label">Notes</label><textarea className="input-field" rows={2} value={form.notes} onChange={e => setForm(p => ({...p, notes: e.target.value}))} /></div>
        </div>
      </div>
    </div>
  );
}
