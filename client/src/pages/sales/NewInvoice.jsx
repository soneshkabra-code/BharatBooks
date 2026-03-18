import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import api, { formatCurrency, calculateLineItem, today, STATES, GST_RATES, UNITS } from '../../utils/api';
import toast from 'react-hot-toast';
import { useReactToPrint } from 'react-to-print';
import { Plus, Trash2, Printer, Save, Send, ArrowLeft, Search, ChevronDown, IndianRupee } from 'lucide-react';

const emptyItem = {
  description: '', narration: '', hsn_sac_code: '', quantity: 1, unit: 'NOS',
  rate: 0, discount_pct: 0, gst_rate: 18, item_id: null,
  discount_amount: 0, taxable_amount: 0, cgst_rate: 9, cgst_amount: 0,
  sgst_rate: 9, sgst_amount: 0, igst_rate: 0, igst_amount: 0,
  cess_rate: 0, cess_amount: 0, total_amount: 0
};

// ── Item Picker Dropdown ────────────────────────────────────────────────────
function ItemPicker({ value, items, onSelect, onChange, placeholder }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState(value || '');
  const ref = useRef();

  useEffect(() => { setSearch(value || ''); }, [value]);
  useEffect(() => {
    const handler = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const filtered = items.filter(i =>
    i.name.toLowerCase().includes(search.toLowerCase()) ||
    (i.hsn_sac_code || '').toLowerCase().includes(search.toLowerCase())
  ).slice(0, 10);

  return (
    <div className="relative" ref={ref}>
      <div className="relative">
        <input
          className="input-field text-xs pr-6"
          placeholder={placeholder || 'Item / Service name'}
          value={search}
          onChange={e => { setSearch(e.target.value); onChange(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
        />
        <ChevronDown size={12} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
      </div>
      {open && (
        <div className="absolute z-30 left-0 right-0 bg-white border border-gray-200 rounded-lg shadow-xl mt-0.5 max-h-52 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="px-3 py-2 text-xs text-gray-400">No items found. Type to search or add new.</div>
          ) : filtered.map(item => (
            <button key={item.id} type="button"
              className="w-full text-left px-3 py-2 hover:bg-primary-50 text-xs border-b border-gray-50 last:border-0"
              onMouseDown={e => { e.preventDefault(); onSelect(item); setSearch(item.name); setOpen(false); }}>
              <div className="font-semibold text-gray-800">{item.name}</div>
              <div className="text-gray-400 flex gap-3 mt-0.5">
                {item.hsn_sac_code && <span>HSN: {item.hsn_sac_code}</span>}
                <span>GST: {item.gst_rate}%</span>
                <span>₹{item.selling_price || 0}</span>
                <span>{item.unit}</span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function NewInvoice() {
  const { currentCompany } = useApp();
  const navigate = useNavigate();
  const { id } = useParams();
  const isEdit = !!id;
  const printRef = useRef();

  const [form, setForm] = useState({
    invoice_number: '', invoice_date: today(), due_date: '', customer_id: '', customer_name: '',
    customer_gstin: '', customer_state_code: '', billing_address: '',
    place_of_supply: '', is_inter_state: 0, supply_type: 'B2B',
    notes: '', terms_conditions: 'Payment due within 30 days.\nGoods once sold will not be taken back.',
    reverse_charge: 0, export_type: '', status: 'draft',
    paid_amount: 0, balance_due: 0
  });
  const [items, setItems] = useState([{ ...emptyItem }]);
  const [customers, setCustomers] = useState([]);
  const [itemsList, setItemsList] = useState([]);
  const [bankAccounts, setBankAccounts] = useState([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!currentCompany) return;
    api.get(`/masters/customers?company_id=${currentCompany.id}`).then(setCustomers).catch(() => {});
    api.get(`/masters/items?company_id=${currentCompany.id}`).then(setItemsList).catch(() => {});
    api.get(`/masters/bank-accounts?company_id=${currentCompany.id}`).then(setBankAccounts).catch(() => {});
    if (isEdit) {
      api.get(`/sales/invoices/${id}`).then(invoice => {
        setForm({
          invoice_number: invoice.invoice_number || '',
          invoice_date: invoice.invoice_date,
          due_date: invoice.due_date || '',
          customer_id: invoice.customer_id || '',
          customer_name: invoice.customer_name,
          customer_gstin: invoice.customer_gstin || '',
          customer_state_code: invoice.customer_state_code || '',
          billing_address: invoice.billing_address || '',
          place_of_supply: invoice.place_of_supply || '',
          is_inter_state: invoice.is_inter_state,
          supply_type: invoice.supply_type || 'B2B',
          notes: invoice.notes || '',
          terms_conditions: invoice.terms_conditions || '',
          reverse_charge: invoice.reverse_charge || 0,
          status: invoice.status || 'draft',
          paid_amount: invoice.paid_amount || 0,
          balance_due: invoice.balance_due || 0,
        });
        setCustomerSearch(invoice.customer_name);
        setItems((invoice.items && invoice.items.length > 0) ? invoice.items.map(i => ({ ...emptyItem, ...i })) : [{ ...emptyItem }]);
      }).catch(() => toast.error('Failed to load invoice'));
    }
  }, [currentCompany?.id, id]);

  const calcTotals = useCallback(() => {
    const isInter = form.is_inter_state === 1 || form.is_inter_state === true;
    return items.reduce((acc, item) => {
      const calc = calculateLineItem(item.rate || 0, item.quantity || 1, item.discount_pct || 0, item.gst_rate || 0, isInter);
      acc.subtotal += calc.gross;
      acc.discount += calc.discount_amount;
      acc.taxable += calc.taxable_amount;
      acc.cgst += calc.cgst_amount;
      acc.sgst += calc.sgst_amount;
      acc.igst += calc.igst_amount;
      acc.total += calc.total_amount;
      return acc;
    }, { subtotal: 0, discount: 0, taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 });
  }, [items, form.is_inter_state]);

  const updateItem = (idx, field, value) => {
    setItems(prev => {
      const updated = [...prev];
      updated[idx] = { ...updated[idx], [field]: value };
      if (['rate', 'quantity', 'discount_pct', 'gst_rate'].includes(field)) {
        const item = updated[idx];
        const isInter = form.is_inter_state === 1;
        const calc = calculateLineItem(item.rate || 0, item.quantity || 1, item.discount_pct || 0, item.gst_rate || 0, isInter);
        updated[idx] = {
          ...updated[idx],
          discount_amount: calc.discount_amount, taxable_amount: calc.taxable_amount,
          cgst_rate: isInter ? 0 : item.gst_rate / 2, cgst_amount: calc.cgst_amount,
          sgst_rate: isInter ? 0 : item.gst_rate / 2, sgst_amount: calc.sgst_amount,
          igst_rate: isInter ? item.gst_rate : 0, igst_amount: calc.igst_amount,
          total_amount: calc.total_amount
        };
      }
      return updated;
    });
  };

  const selectItem = (idx, item) => {
    setItems(prev => {
      const updated = [...prev];
      const isInter = form.is_inter_state === 1;
      const baseItem = {
        ...updated[idx],
        item_id: item.id,
        description: item.name,
        hsn_sac_code: item.hsn_sac_code || '',
        unit: item.unit || 'NOS',
        rate: item.selling_price || 0,
        gst_rate: item.gst_rate || 18,
        narration: item.description || ''
      };
      const calc = calculateLineItem(baseItem.rate, baseItem.quantity || 1, baseItem.discount_pct || 0, baseItem.gst_rate, isInter);
      updated[idx] = {
        ...baseItem,
        ...calc,
        cgst_rate: isInter ? 0 : baseItem.gst_rate / 2,
        sgst_rate: isInter ? 0 : baseItem.gst_rate / 2,
        igst_rate: isInter ? baseItem.gst_rate : 0,
      };
      return updated;
    });
  };

  const selectCustomer = (customer) => {
    const myStateCode = currentCompany?.state_code || '';
    const isInter = customer.state_code && myStateCode && customer.state_code !== myStateCode;
    setForm(p => ({
      ...p, customer_id: customer.id, customer_name: customer.name,
      customer_gstin: customer.gstin || '', customer_state_code: customer.state_code || '',
      billing_address: [customer.address, customer.city, customer.state, customer.pincode].filter(Boolean).join(', '),
      place_of_supply: customer.state_code || p.place_of_supply,
      is_inter_state: isInter ? 1 : 0,
      supply_type: !customer.gstin ? 'B2CS' : 'B2B'
    }));
    setCustomerSearch(customer.name);
    setShowCustomerDropdown(false);
    setItems(prev => prev.map(item => {
      const calc = calculateLineItem(item.rate || 0, item.quantity || 1, item.discount_pct || 0, item.gst_rate || 0, isInter);
      return { ...item, ...calc, cgst_rate: isInter ? 0 : item.gst_rate / 2, sgst_rate: isInter ? 0 : item.gst_rate / 2, igst_rate: isInter ? item.gst_rate : 0 };
    }));
  };

  const totals = calcTotals();

  const handleSave = async (requestedStatus) => {
    if (!form.customer_name) return toast.error('Customer name required');
    if (items.every(i => !i.description)) return toast.error('Add at least one item');
    setSaving(true);
    // Preserve existing status unless explicitly changing it
    const finalStatus = requestedStatus || form.status || 'draft';
    // Don't downgrade paid invoices
    const newStatus = (form.status === 'paid' && finalStatus === 'draft') ? 'paid' : finalStatus;
    try {
      const payload = {
        company_id: currentCompany.id, ...form,
        status: newStatus,
        subtotal: totals.subtotal, discount_amount: totals.discount,
        taxable_amount: totals.taxable, cgst_amount: totals.cgst,
        sgst_amount: totals.sgst, igst_amount: totals.igst,
        cess_amount: 0, total_amount: totals.total,
        paid_amount: form.paid_amount || 0,
        balance_due: totals.total - (form.paid_amount || 0),
        items: items.filter(i => i.description).map(i => ({ ...i }))
      };
      const result = isEdit
        ? await api.put(`/sales/invoices/${id}`, payload)
        : await api.post('/sales/invoices', payload);
      toast.success(isEdit ? 'Invoice updated!' : 'Invoice created!');
      if (!isEdit) navigate(`/sales/invoices/${result.id}/edit`);
      else setForm(p => ({ ...p, status: result.status, invoice_number: result.invoice_number }));
    } catch (err) {
      toast.error(err.error || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const handleMarkPaid = async () => {
    if (!isEdit) return;
    try {
      await api.patch(`/sales/invoices/${id}/status`, { status: 'paid', paid_amount: totals.total });
      setForm(p => ({ ...p, status: 'paid', paid_amount: totals.total, balance_due: 0 }));
      toast.success('Invoice marked as paid!');
    } catch { toast.error('Failed to mark paid'); }
  };

  const handlePrint = useReactToPrint({ content: () => printRef.current });
  const filteredCustomers = customers.filter(c => c.name.toLowerCase().includes(customerSearch.toLowerCase()) || (c.gstin || '').toLowerCase().includes(customerSearch.toLowerCase()));

  const statusColor = { draft: 'bg-yellow-100 text-yellow-800', posted: 'bg-blue-100 text-blue-800', paid: 'bg-green-100 text-green-800', overdue: 'bg-red-100 text-red-800', cancelled: 'bg-gray-100 text-gray-600' };

  // Build bank details text for print
  const printBankDetails = currentCompany?.bank_details || bankAccounts.slice(0, 2).map(b =>
    `Bank: ${b.bank_name || ''} | A/c: ${b.account_number || ''} | IFSC: ${b.ifsc_code || ''} | ${b.account_name || ''}`
  ).join('\n');

  return (
    <div className="max-w-6xl mx-auto fade-in">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/sales/invoices')} className="p-2 rounded-lg hover:bg-gray-100 text-gray-500">
            <ArrowLeft size={18} />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="page-title">{isEdit ? `Invoice #${form.invoice_number}` : 'New Invoice'}</h1>
              {isEdit && form.status && (
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${statusColor[form.status] || statusColor.draft}`}>
                  {form.status.toUpperCase()}
                </span>
              )}
            </div>
            <p className="page-subtitle">GST-compliant tax invoice with auto calculation</p>
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          {isEdit && <button onClick={handlePrint} className="btn-secondary btn-sm"><Printer size={14} /> Print PDF</button>}
          {form.status !== 'paid' && (
            <button onClick={() => handleSave('draft')} disabled={saving} className="btn-secondary btn-sm">
              <Save size={14} /> {form.status === 'posted' ? 'Save Changes' : 'Save Draft'}
            </button>
          )}
          {form.status !== 'paid' && form.status !== 'posted' && (
            <button onClick={() => handleSave('posted')} disabled={saving} className="btn-primary btn-sm">
              <Send size={14} /> Post Invoice
            </button>
          )}
          {form.status === 'posted' && isEdit && (
            <button onClick={handleMarkPaid} className="btn-success btn-sm">
              <IndianRupee size={14} /> Mark Paid
            </button>
          )}
          {form.status === 'paid' && isEdit && (
            <button onClick={() => handleSave()} disabled={saving} className="btn-secondary btn-sm">
              <Save size={14} /> Update
            </button>
          )}
        </div>
      </div>

      <div className="card">
        <div className="p-6 space-y-5">
          {/* Invoice Meta */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
            <div>
              <label className="label">Invoice No {isEdit ? '(editable)' : '(auto)'}</label>
              <input className="input-field font-mono" placeholder="e.g. INV-001"
                value={form.invoice_number}
                onChange={e => setForm(p => ({...p, invoice_number: e.target.value}))} />
            </div>
            <div>
              <label className="label">Invoice Date *</label>
              <input type="date" className="input-field" value={form.invoice_date} onChange={e => setForm(p => ({...p, invoice_date: e.target.value}))} />
            </div>
            <div>
              <label className="label">Due Date</label>
              <input type="date" className="input-field" value={form.due_date} onChange={e => setForm(p => ({...p, due_date: e.target.value}))} />
            </div>
            <div>
              <label className="label">Place of Supply</label>
              <select className="input-field" value={form.place_of_supply} onChange={e => setForm(p => ({...p, place_of_supply: e.target.value}))}>
                <option value="">Select State</option>
                {STATES.map(s => <option key={s.code} value={s.code}>{s.code} – {s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Supply Type</label>
              <select className="input-field" value={form.supply_type} onChange={e => setForm(p => ({...p, supply_type: e.target.value}))}>
                <option value="B2B">B2B (Registered)</option>
                <option value="B2CS">B2C Small</option>
                <option value="B2CL">B2C Large</option>
                <option value="EXP">Export</option>
                <option value="SEZ">SEZ</option>
              </select>
            </div>
          </div>

          {/* Customer */}
          <div className="border-t pt-4">
            <h3 className="text-sm font-bold text-gray-600 mb-3">Bill To</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="relative">
                <label className="label">Customer Name *</label>
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                  <input className="input-field pl-8" placeholder="Search or type customer name" value={customerSearch}
                    onChange={e => { setCustomerSearch(e.target.value); setForm(p => ({...p, customer_name: e.target.value})); setShowCustomerDropdown(true); }}
                    onFocus={() => setShowCustomerDropdown(true)}
                    onBlur={() => setTimeout(() => setShowCustomerDropdown(false), 200)} />
                </div>
                {showCustomerDropdown && customerSearch && filteredCustomers.length > 0 && (
                  <div className="absolute z-20 w-full bg-white border border-gray-200 rounded-lg shadow-lg mt-1 max-h-48 overflow-y-auto">
                    {filteredCustomers.slice(0, 8).map(c => (
                      <button key={c.id} className="w-full text-left px-3 py-2 hover:bg-gray-50 text-sm" onMouseDown={() => selectCustomer(c)}>
                        <div className="font-medium">{c.name}</div>
                        {c.gstin && <div className="text-xs text-gray-400 font-mono">{c.gstin}</div>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <label className="label">GSTIN</label>
                <input className="input-field font-mono uppercase" placeholder="22AAAAA0000A1Z5" value={form.customer_gstin} maxLength={15}
                  onChange={e => setForm(p => ({...p, customer_gstin: e.target.value.toUpperCase()}))} />
              </div>
              <div className="sm:col-span-2">
                <label className="label">Billing Address</label>
                <textarea className="input-field" rows={2} value={form.billing_address} onChange={e => setForm(p => ({...p, billing_address: e.target.value}))} />
              </div>
              <div className="flex items-center gap-3">
                <input type="checkbox" id="interState" checked={form.is_inter_state === 1} onChange={e => {
                  const isInter = e.target.checked ? 1 : 0;
                  setForm(p => ({...p, is_inter_state: isInter}));
                  setItems(prev => prev.map(item => {
                    const calc = calculateLineItem(item.rate || 0, item.quantity || 1, item.discount_pct || 0, item.gst_rate || 0, e.target.checked);
                    return { ...item, ...calc, cgst_rate: e.target.checked ? 0 : item.gst_rate / 2, sgst_rate: e.target.checked ? 0 : item.gst_rate / 2, igst_rate: e.target.checked ? item.gst_rate : 0 };
                  }));
                }} />
                <label htmlFor="interState" className="text-sm font-medium text-gray-700">Inter-State Supply (IGST applies)</label>
                {form.is_inter_state === 1 && (
                  <span className="text-xs bg-purple-100 text-purple-700 font-semibold px-2 py-0.5 rounded-full">IGST</span>
                )}
                {form.is_inter_state === 0 && form.customer_name && (
                  <span className="text-xs bg-blue-100 text-blue-700 font-semibold px-2 py-0.5 rounded-full">CGST+SGST</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <input type="checkbox" id="rcm" checked={form.reverse_charge === 1} onChange={e => setForm(p => ({...p, reverse_charge: e.target.checked ? 1 : 0}))} />
                <label htmlFor="rcm" className="text-sm font-medium text-gray-700">Reverse Charge Mechanism (RCM)</label>
              </div>
            </div>
          </div>

          {/* Items Table */}
          <div className="border-t pt-4">
            <h3 className="text-sm font-bold text-gray-600 mb-3">Line Items</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="text-left px-2 py-2 text-xs text-gray-500 font-semibold" style={{minWidth:'160px'}}>Item / Service</th>
                    <th className="text-left px-2 py-2 text-xs text-gray-500 font-semibold" style={{minWidth:'180px'}}>Description / Narration</th>
                    <th className="text-left px-2 py-2 text-xs text-gray-500 font-semibold w-24">HSN/SAC</th>
                    <th className="text-left px-2 py-2 text-xs text-gray-500 font-semibold w-14">Qty</th>
                    <th className="text-left px-2 py-2 text-xs text-gray-500 font-semibold w-16">Unit</th>
                    <th className="text-left px-2 py-2 text-xs text-gray-500 font-semibold w-20">Rate ₹</th>
                    <th className="text-left px-2 py-2 text-xs text-gray-500 font-semibold w-14">Disc%</th>
                    <th className="text-left px-2 py-2 text-xs text-gray-500 font-semibold w-16">GST%</th>
                    <th className="text-left px-2 py-2 text-xs text-gray-500 font-semibold w-24">Tax ₹</th>
                    <th className="text-left px-2 py-2 text-xs text-gray-500 font-semibold w-24">Total ₹</th>
                    <th className="w-8"></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, idx) => (
                    <tr key={idx} className="border-t border-gray-100 align-top">
                      <td className="px-2 py-1.5">
                        <ItemPicker
                          value={item.description}
                          items={itemsList}
                          onSelect={(selected) => selectItem(idx, selected)}
                          onChange={(val) => updateItem(idx, 'description', val)}
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <textarea
                          className="input-field text-xs resize-none"
                          rows={2}
                          placeholder="Additional description, specs, notes..."
                          value={item.narration || ''}
                          onChange={e => updateItem(idx, 'narration', e.target.value)}
                          onKeyDown={e => { if (e.key === 'Tab') { e.preventDefault(); /* focus next cell */ } }}
                        />
                      </td>
                      <td className="px-2 py-1.5"><input className="input-field text-xs font-mono" placeholder="HSN" value={item.hsn_sac_code || ''} onChange={e => updateItem(idx, 'hsn_sac_code', e.target.value)} /></td>
                      <td className="px-2 py-1.5"><input type="number" className="input-field text-xs" min="0" step="0.001" value={item.quantity} onChange={e => updateItem(idx, 'quantity', parseFloat(e.target.value) || 0)} /></td>
                      <td className="px-2 py-1.5">
                        <select className="input-field text-xs" value={item.unit} onChange={e => updateItem(idx, 'unit', e.target.value)}>
                          {UNITS.map(u => <option key={u}>{u}</option>)}
                        </select>
                      </td>
                      <td className="px-2 py-1.5"><input type="number" className="input-field text-xs" min="0" step="0.01" value={item.rate} onChange={e => updateItem(idx, 'rate', parseFloat(e.target.value) || 0)} /></td>
                      <td className="px-2 py-1.5"><input type="number" className="input-field text-xs" min="0" max="100" step="0.01" value={item.discount_pct} onChange={e => updateItem(idx, 'discount_pct', parseFloat(e.target.value) || 0)} /></td>
                      <td className="px-2 py-1.5">
                        <select className="input-field text-xs" value={item.gst_rate} onChange={e => updateItem(idx, 'gst_rate', parseFloat(e.target.value))}>
                          {GST_RATES.map(r => <option key={r} value={r}>{r}%</option>)}
                        </select>
                      </td>
                      <td className="px-2 py-1.5 text-gray-600 text-xs tabular-nums font-medium pt-3">
                        {form.is_inter_state ? `IGST: ₹${(item.igst_amount || 0).toFixed(2)}` : `C+S: ₹${((item.cgst_amount || 0) + (item.sgst_amount || 0)).toFixed(2)}`}
                      </td>
                      <td className="px-2 py-1.5 font-bold text-gray-900 tabular-nums pt-3">₹{(item.total_amount || 0).toFixed(2)}</td>
                      <td className="px-2 py-1.5 pt-3">
                        {items.length > 1 && (
                          <button onClick={() => setItems(prev => prev.filter((_, i) => i !== idx))} className="p-1 text-red-400 hover:text-red-600 rounded hover:bg-red-50">
                            <Trash2 size={14} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button onClick={() => setItems(prev => [...prev, { ...emptyItem }])} className="btn-secondary btn-sm mt-3">
              <Plus size={14} /> Add Line Item
            </button>
          </div>

          {/* Totals + Notes */}
          <div className="border-t pt-4 flex flex-col sm:flex-row gap-6">
            <div className="flex-1 space-y-3">
              <div>
                <label className="label">Notes for Customer</label>
                <textarea className="input-field" rows={2} placeholder="Thank you for your business!" value={form.notes} onChange={e => setForm(p => ({...p, notes: e.target.value}))} />
              </div>
              <div>
                <label className="label">Terms & Conditions</label>
                <textarea className="input-field" rows={3} value={form.terms_conditions} onChange={e => setForm(p => ({...p, terms_conditions: e.target.value}))} />
              </div>
            </div>
            <div className="w-full sm:w-72 bg-gray-50 rounded-xl p-4 space-y-2 text-sm">
              <div className="flex justify-between text-gray-600"><span>Subtotal</span><span className="tabular-nums">{formatCurrency(totals.subtotal)}</span></div>
              {totals.discount > 0 && <div className="flex justify-between text-red-600"><span>Discount</span><span className="tabular-nums">-{formatCurrency(totals.discount)}</span></div>}
              <div className="flex justify-between text-gray-600"><span>Taxable Amount</span><span className="tabular-nums font-medium">{formatCurrency(totals.taxable)}</span></div>
              {form.is_inter_state ? (
                <div className="flex justify-between text-gray-600"><span>IGST</span><span className="tabular-nums">{formatCurrency(totals.igst)}</span></div>
              ) : (
                <>
                  <div className="flex justify-between text-gray-600"><span>CGST</span><span className="tabular-nums">{formatCurrency(totals.cgst)}</span></div>
                  <div className="flex justify-between text-gray-600"><span>SGST</span><span className="tabular-nums">{formatCurrency(totals.sgst)}</span></div>
                </>
              )}
              <div className="flex justify-between font-bold text-gray-900 text-base border-t pt-2">
                <span>Total</span><span className="tabular-nums">{formatCurrency(totals.total)}</span>
              </div>
              {form.paid_amount > 0 && (
                <>
                  <div className="flex justify-between text-green-600"><span>Paid</span><span className="tabular-nums">{formatCurrency(form.paid_amount)}</span></div>
                  <div className="flex justify-between font-bold text-red-600 border-t pt-1">
                    <span>Balance Due</span><span className="tabular-nums">{formatCurrency(Math.max(0, totals.total - form.paid_amount))}</span>
                  </div>
                </>
              )}
              <div className="text-xs text-gray-400 text-right">{form.is_inter_state ? '(Inter-State: IGST)' : '(Intra-State: CGST + SGST)'}</div>
            </div>
          </div>
        </div>
      </div>

      {/* ── PRINT TEMPLATE ── */}
      <div className="hidden">
        <div ref={printRef} className="invoice-print" style={{fontFamily:'Arial,sans-serif',fontSize:'12px',padding:'24px',maxWidth:'800px',margin:'0 auto'}}>
          {/* Header */}
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',borderBottom:'3px solid #1e40af',paddingBottom:'16px',marginBottom:'16px'}}>
            <div style={{display:'flex',alignItems:'flex-start',gap:'12px'}}>
              {currentCompany?.logo && (
                <img src={currentCompany.logo} alt="Logo" style={{height:'60px',maxWidth:'160px',objectFit:'contain'}} />
              )}
              <div>
                <div style={{fontSize:'20px',fontWeight:'800',color:'#1e293b'}}>{currentCompany?.name}</div>
                {currentCompany?.legal_name && currentCompany.legal_name !== currentCompany.name && (
                  <div style={{fontSize:'11px',color:'#64748b'}}>{currentCompany.legal_name}</div>
                )}
                <div style={{fontSize:'11px',color:'#475569',marginTop:'4px'}}>
                  {[currentCompany?.address, currentCompany?.city, currentCompany?.state, currentCompany?.pincode].filter(Boolean).join(', ')}
                </div>
                {currentCompany?.gstin && <div style={{fontSize:'11px',color:'#475569'}}>GSTIN: <strong>{currentCompany.gstin}</strong></div>}
                {currentCompany?.pan && <div style={{fontSize:'11px',color:'#475569'}}>PAN: {currentCompany.pan}</div>}
                {currentCompany?.phone && <div style={{fontSize:'11px',color:'#475569'}}>Ph: {currentCompany.phone}</div>}
                {currentCompany?.email && <div style={{fontSize:'11px',color:'#475569'}}>{currentCompany.email}</div>}
              </div>
            </div>
            <div style={{textAlign:'right'}}>
              <div style={{fontSize:'22px',fontWeight:'800',color:'#1e40af',letterSpacing:'-0.5px'}}>TAX INVOICE</div>
              <div style={{fontSize:'11px',color:'#64748b',marginTop:'2px'}}>Original for Recipient</div>
              <div style={{marginTop:'8px',padding:'8px 12px',background:'#f1f5f9',borderRadius:'8px',textAlign:'left'}}>
                <div style={{fontSize:'10px',color:'#94a3b8',fontWeight:'600'}}>INVOICE NO.</div>
                <div style={{fontSize:'14px',fontWeight:'700',color:'#1e293b',fontFamily:'monospace'}}>{form.invoice_number}</div>
                <div style={{fontSize:'10px',color:'#94a3b8',fontWeight:'600',marginTop:'4px'}}>DATE</div>
                <div style={{fontSize:'13px',fontWeight:'600'}}>{form.invoice_date}</div>
                {form.due_date && <>
                  <div style={{fontSize:'10px',color:'#94a3b8',fontWeight:'600',marginTop:'4px'}}>DUE DATE</div>
                  <div style={{fontSize:'12px',fontWeight:'600',color:'#dc2626'}}>{form.due_date}</div>
                </>}
              </div>
            </div>
          </div>

          {/* Bill To */}
          <div style={{display:'flex',justifyContent:'space-between',background:'#f8fafc',padding:'12px',borderRadius:'8px',marginBottom:'16px',border:'1px solid #e2e8f0'}}>
            <div>
              <div style={{fontSize:'10px',color:'#94a3b8',fontWeight:'700',letterSpacing:'0.05em'}}>BILL TO</div>
              <div style={{fontSize:'14px',fontWeight:'700',color:'#1e293b',marginTop:'4px'}}>{form.customer_name}</div>
              {form.billing_address && <div style={{fontSize:'11px',color:'#64748b',marginTop:'2px',whiteSpace:'pre-line'}}>{form.billing_address}</div>}
              {form.customer_gstin && <div style={{fontSize:'11px',fontFamily:'monospace',marginTop:'4px'}}>GSTIN: <strong>{form.customer_gstin}</strong></div>}
            </div>
            <div style={{textAlign:'right'}}>
              {form.place_of_supply && <div style={{fontSize:'11px',color:'#64748b'}}>Place of Supply: <strong>{form.place_of_supply}</strong></div>}
              {form.supply_type && <div style={{fontSize:'11px',color:'#64748b'}}>Supply Type: <strong>{form.supply_type}</strong></div>}
              {form.reverse_charge === 1 && <div style={{fontSize:'11px',color:'#dc2626',fontWeight:'600',marginTop:'4px'}}>Reverse Charge: Yes</div>}
            </div>
          </div>

          {/* Items Table */}
          <table style={{width:'100%',borderCollapse:'collapse',fontSize:'11px',marginBottom:'16px'}}>
            <thead>
              <tr style={{background:'#1e293b',color:'white'}}>
                <th style={{padding:'7px 8px',textAlign:'left',width:'28px'}}>#</th>
                <th style={{padding:'7px 8px',textAlign:'left'}}>Item / Description</th>
                <th style={{padding:'7px 8px',textAlign:'center',width:'60px'}}>HSN/SAC</th>
                <th style={{padding:'7px 8px',textAlign:'center',width:'50px'}}>Qty</th>
                <th style={{padding:'7px 8px',textAlign:'center',width:'40px'}}>Unit</th>
                <th style={{padding:'7px 8px',textAlign:'right',width:'70px'}}>Rate</th>
                {totals.discount > 0 && <th style={{padding:'7px 8px',textAlign:'right',width:'50px'}}>Disc%</th>}
                <th style={{padding:'7px 8px',textAlign:'right',width:'70px'}}>Taxable</th>
                <th style={{padding:'7px 8px',textAlign:'center',width:'40px'}}>GST%</th>
                <th style={{padding:'7px 8px',textAlign:'right',width:'80px'}}>GST Amt</th>
                <th style={{padding:'7px 8px',textAlign:'right',width:'80px'}}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {items.filter(i => i.description).map((item, i) => (
                <tr key={i} style={{borderBottom:'1px solid #e2e8f0',background: i % 2 === 1 ? '#f8fafc' : 'white'}}>
                  <td style={{padding:'6px 8px',color:'#94a3b8'}}>{i + 1}</td>
                  <td style={{padding:'6px 8px'}}>
                    <div style={{fontWeight:'600',color:'#1e293b'}}>{item.description}</div>
                    {item.narration && <div style={{fontSize:'10px',color:'#64748b',marginTop:'2px',whiteSpace:'pre-line'}}>{item.narration}</div>}
                  </td>
                  <td style={{padding:'6px 8px',textAlign:'center',fontFamily:'monospace',fontSize:'10px'}}>{item.hsn_sac_code || '—'}</td>
                  <td style={{padding:'6px 8px',textAlign:'center'}}>{item.quantity} {item.unit}</td>
                  <td style={{padding:'6px 8px',textAlign:'center',fontSize:'10px'}}>{item.unit}</td>
                  <td style={{padding:'6px 8px',textAlign:'right'}}>₹{(item.rate || 0).toFixed(2)}</td>
                  {totals.discount > 0 && <td style={{padding:'6px 8px',textAlign:'right'}}>{item.discount_pct}%</td>}
                  <td style={{padding:'6px 8px',textAlign:'right'}}>₹{(item.taxable_amount || 0).toFixed(2)}</td>
                  <td style={{padding:'6px 8px',textAlign:'center'}}>{item.gst_rate}%</td>
                  <td style={{padding:'6px 8px',textAlign:'right',fontSize:'10px'}}>
                    {form.is_inter_state
                      ? `IGST: ₹${(item.igst_amount || 0).toFixed(2)}`
                      : `C: ₹${(item.cgst_amount || 0).toFixed(2)} S: ₹${(item.sgst_amount || 0).toFixed(2)}`}
                  </td>
                  <td style={{padding:'6px 8px',textAlign:'right',fontWeight:'700'}}>₹{(item.total_amount || 0).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* GST Summary + Totals */}
          <div style={{display:'flex',justifyContent:'space-between',gap:'16px',marginBottom:'16px'}}>
            {/* GST Breakup */}
            {!form.is_inter_state && (
              <div style={{flex:'1'}}>
                <div style={{fontSize:'10px',fontWeight:'700',color:'#64748b',marginBottom:'6px'}}>GST BREAKUP</div>
                <table style={{width:'100%',borderCollapse:'collapse',fontSize:'10px',border:'1px solid #e2e8f0'}}>
                  <thead><tr style={{background:'#f1f5f9'}}><th style={{padding:'4px 6px',textAlign:'left'}}>Rate</th><th style={{padding:'4px 6px',textAlign:'right'}}>Taxable</th><th style={{padding:'4px 6px',textAlign:'right'}}>CGST</th><th style={{padding:'4px 6px',textAlign:'right'}}>SGST</th></tr></thead>
                  <tbody>
                    {Object.entries(items.filter(i => i.description).reduce((acc, item) => {
                      const r = item.gst_rate;
                      if (!acc[r]) acc[r] = { taxable: 0, cgst: 0, sgst: 0 };
                      acc[r].taxable += item.taxable_amount || 0;
                      acc[r].cgst += item.cgst_amount || 0;
                      acc[r].sgst += item.sgst_amount || 0;
                      return acc;
                    }, {})).map(([rate, vals]) => (
                      <tr key={rate} style={{borderTop:'1px solid #e2e8f0'}}>
                        <td style={{padding:'4px 6px'}}>{rate}%</td>
                        <td style={{padding:'4px 6px',textAlign:'right'}}>₹{vals.taxable.toFixed(2)}</td>
                        <td style={{padding:'4px 6px',textAlign:'right'}}>₹{vals.cgst.toFixed(2)}</td>
                        <td style={{padding:'4px 6px',textAlign:'right'}}>₹{vals.sgst.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {/* Amount Summary */}
            <div style={{width:'240px'}}>
              {[
                ['Subtotal', `₹${totals.subtotal.toFixed(2)}`],
                totals.discount > 0 && ['Discount', `-₹${totals.discount.toFixed(2)}`],
                ['Taxable Amount', `₹${totals.taxable.toFixed(2)}`],
                form.is_inter_state ? ['IGST', `₹${totals.igst.toFixed(2)}`] : null,
                !form.is_inter_state ? ['CGST', `₹${totals.cgst.toFixed(2)}`] : null,
                !form.is_inter_state ? ['SGST', `₹${totals.sgst.toFixed(2)}`] : null,
              ].filter(Boolean).map(([label, val]) => (
                <div key={label} style={{display:'flex',justifyContent:'space-between',padding:'3px 0',fontSize:'11px',color:'#475569'}}>
                  <span>{label}</span><span>{val}</span>
                </div>
              ))}
              <div style={{display:'flex',justifyContent:'space-between',padding:'8px 0 4px',fontSize:'15px',fontWeight:'800',color:'#1e293b',borderTop:'2px solid #1e293b',marginTop:'4px'}}>
                <span>TOTAL</span><span>₹{totals.total.toFixed(2)}</span>
              </div>
              {form.paid_amount > 0 && <>
                <div style={{display:'flex',justifyContent:'space-between',fontSize:'11px',color:'#16a34a'}}><span>Amount Paid</span><span>₹{(form.paid_amount || 0).toFixed(2)}</span></div>
                <div style={{display:'flex',justifyContent:'space-between',fontSize:'12px',fontWeight:'700',color:'#dc2626'}}><span>Balance Due</span><span>₹{Math.max(0, totals.total - (form.paid_amount || 0)).toFixed(2)}</span></div>
              </>}
            </div>
          </div>

          {/* Bank Details + Signature */}
          <div style={{display:'flex',justifyContent:'space-between',borderTop:'1px solid #e2e8f0',paddingTop:'12px',marginTop:'4px'}}>
            <div style={{flex:1}}>
              {printBankDetails && (
                <>
                  <div style={{fontSize:'10px',fontWeight:'700',color:'#64748b',marginBottom:'4px'}}>BANK DETAILS FOR PAYMENT</div>
                  <div style={{fontSize:'11px',color:'#475569',whiteSpace:'pre-line',lineHeight:'1.6'}}>{printBankDetails}</div>
                </>
              )}
              {form.notes && <div style={{marginTop:'8px',fontSize:'11px',color:'#475569'}}><strong>Note:</strong> {form.notes}</div>}
              {form.terms_conditions && <div style={{marginTop:'4px',fontSize:'10px',color:'#94a3b8',whiteSpace:'pre-line'}}>{form.terms_conditions}</div>}
            </div>
            <div style={{textAlign:'center',minWidth:'160px',paddingLeft:'20px'}}>
              <div style={{borderTop:'1px solid #1e293b',marginTop:'50px',paddingTop:'6px',fontSize:'11px',fontWeight:'600',color:'#1e293b'}}>Authorised Signatory</div>
              <div style={{fontSize:'12px',fontWeight:'700',marginTop:'2px'}}>{currentCompany?.name}</div>
            </div>
          </div>

          <div style={{textAlign:'center',marginTop:'12px',fontSize:'9px',color:'#cbd5e1',borderTop:'1px solid #f1f5f9',paddingTop:'8px'}}>
            This is a computer-generated invoice — no signature required | Generated by BharatBooks
          </div>
        </div>
      </div>
    </div>
  );
}
