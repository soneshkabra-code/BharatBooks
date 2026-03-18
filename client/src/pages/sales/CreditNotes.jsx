import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import api, { formatCurrency, formatDate, today, calculateLineItem } from '../../utils/api';
import toast from 'react-hot-toast';
import { Plus, X, Trash2, Search, ChevronDown, Printer, ArrowLeft } from 'lucide-react';
import { useReactToPrint } from 'react-to-print';

const emptyItem = {
  description: '', hsn_sac_code: '', quantity: 1, unit: 'NOS',
  rate: 0, discount_pct: 0, gst_rate: 18,
  taxable_amount: 0, cgst_rate: 9, cgst_amount: 0,
  sgst_rate: 9, sgst_amount: 0, igst_rate: 0, igst_amount: 0,
  cess_rate: 0, cess_amount: 0, total_amount: 0
};

// ── Invoice picker dropdown ────────────────────────────────────────────────
function InvoicePicker({ invoices, onSelect }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const ref = useRef();
  useEffect(() => {
    const h = e => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);
  const filtered = invoices.filter(inv =>
    (inv.invoice_number + inv.customer_name + (inv.customer_gstin || '')).toLowerCase().includes(q.toLowerCase())
  ).slice(0, 10);
  return (
    <div className="relative" ref={ref}>
      <div className="relative">
        <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input className="input-field pl-8" placeholder="Search invoice number or customer..."
          value={q} onChange={e => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} />
        <ChevronDown size={13} className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
      </div>
      {open && (
        <div className="absolute z-50 left-0 right-0 bg-white border border-gray-200 rounded-lg shadow-xl mt-0.5 max-h-56 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="px-3 py-2 text-sm text-gray-400">No invoices found</div>
          ) : filtered.map(inv => (
            <button key={inv.id} type="button"
              className="w-full text-left px-3 py-2 hover:bg-primary-50 border-b border-gray-50 last:border-0"
              onMouseDown={() => { onSelect(inv); setQ(inv.invoice_number); setOpen(false); }}>
              <div className="text-sm font-semibold text-gray-800">{inv.invoice_number} — {inv.customer_name}</div>
              <div className="text-xs text-gray-400 flex gap-3">
                <span>{formatDate(inv.invoice_date)}</span>
                <span>{formatCurrency(inv.total_amount)}</span>
                {inv.customer_gstin && <span className="font-mono">{inv.customer_gstin}</span>}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Credit Note Form Modal ─────────────────────────────────────────────────
function CreditNoteModal({ invoices, itemsMaster, note, onSave, onClose }) {
  const [form, setForm] = useState({
    note_date:          note?.note_date       || today(),
    invoice_id:         note?.invoice_id      || '',
    invoice_number:     note?.invoice_number  || '',
    customer_name:      note?.customer_name   || '',
    customer_gstin:     note?.customer_gstin  || '',
    customer_state_code: note?.customer_state_code || '',
    place_of_supply:    note?.place_of_supply || '',
    is_inter_state:     note?.is_inter_state  || 0,
    reason:             note?.reason          || '',
    notes:              note?.notes           || '',
  });
  const [items, setItems] = useState(
    note?.items?.length ? note.items.map(i => ({ ...emptyItem, ...i })) : [{ ...emptyItem }]
  );

  const selectInvoice = async (inv) => {
    setForm(f => ({
      ...f,
      invoice_id: inv.id,
      invoice_number: inv.invoice_number,
      customer_name: inv.customer_name,
      customer_gstin: inv.customer_gstin || '',
      customer_state_code: inv.customer_state_code || '',
      place_of_supply: inv.place_of_supply || '',
      is_inter_state: inv.is_inter_state || 0,
    }));
    // Load invoice items
    try {
      const full = await api.get(`/sales/invoices/${inv.id}`);
      if (full.items?.length) {
        setItems(full.items.map(i => ({ ...emptyItem, ...i })));
      }
    } catch {}
  };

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
          ...calc,
          cgst_rate: isInter ? 0 : item.gst_rate / 2,
          sgst_rate: isInter ? 0 : item.gst_rate / 2,
          igst_rate: isInter ? item.gst_rate : 0,
        };
      }
      return updated;
    });
  };

  const totals = items.reduce((acc, item) => {
    const calc = calculateLineItem(item.rate || 0, item.quantity || 1, item.discount_pct || 0, item.gst_rate || 0, form.is_inter_state === 1);
    return {
      taxable: acc.taxable + calc.taxable_amount,
      cgst:    acc.cgst    + calc.cgst_amount,
      sgst:    acc.sgst    + calc.sgst_amount,
      igst:    acc.igst    + calc.igst_amount,
      cess:    acc.cess    + calc.cess_amount,
      total:   acc.total   + calc.total_amount,
    };
  }, { taxable: 0, cgst: 0, sgst: 0, igst: 0, cess: 0, total: 0 });

  const handleSave = (e) => {
    e.preventDefault();
    if (!form.customer_name) return toast.error('Customer name required');
    onSave({
      ...form,
      taxable_amount: totals.taxable, cgst_amount: totals.cgst, sgst_amount: totals.sgst,
      igst_amount: totals.igst, cess_amount: totals.cess, total_amount: totals.total,
      items: items.filter(i => i.description),
    });
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b">
          <h2 className="text-lg font-bold text-gray-900">{note ? 'Edit Credit Note' : 'New Credit Note'}</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100"><X size={18} /></button>
        </div>
        <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Date & Invoice */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="form-label">Note Date *</label>
              <input type="date" className="input-field" value={form.note_date}
                onChange={e => setForm(f => ({ ...f, note_date: e.target.value }))} required />
            </div>
            <div>
              <label className="form-label">Against Invoice</label>
              <InvoicePicker invoices={invoices} onSelect={selectInvoice} />
              {form.invoice_number && (
                <div className="text-xs text-primary-600 font-semibold mt-1">
                  ✓ Linked to: {form.invoice_number}
                </div>
              )}
            </div>
          </div>

          {/* Customer */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="form-label">Customer Name *</label>
              <input className="input-field" value={form.customer_name}
                onChange={e => setForm(f => ({ ...f, customer_name: e.target.value }))} required />
            </div>
            <div>
              <label className="form-label">Customer GSTIN</label>
              <input className="input-field font-mono uppercase" maxLength={15} value={form.customer_gstin}
                onChange={e => setForm(f => ({ ...f, customer_gstin: e.target.value.toUpperCase() }))} />
            </div>
            <div>
              <label className="form-label">Place of Supply</label>
              <input className="input-field" value={form.place_of_supply}
                onChange={e => setForm(f => ({ ...f, place_of_supply: e.target.value }))} />
            </div>
            <div className="flex items-center gap-2 pt-5">
              <input type="checkbox" id="cnInter" checked={form.is_inter_state === 1}
                onChange={e => setForm(f => ({ ...f, is_inter_state: e.target.checked ? 1 : 0 }))} />
              <label htmlFor="cnInter" className="text-sm font-medium">Inter-State (IGST applies)</label>
            </div>
          </div>

          {/* Items Table */}
          <div className="border-t pt-4">
            <h3 className="text-sm font-bold text-gray-600 mb-3">Line Items</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th className="px-2 py-2 text-left font-semibold text-gray-500 uppercase" style={{minWidth:160}}>Description</th>
                    <th className="px-2 py-2 text-left font-semibold text-gray-500 uppercase w-24">HSN/SAC</th>
                    <th className="px-2 py-2 text-left font-semibold text-gray-500 uppercase w-14">Qty</th>
                    <th className="px-2 py-2 text-left font-semibold text-gray-500 uppercase w-20">Rate ₹</th>
                    <th className="px-2 py-2 text-left font-semibold text-gray-500 uppercase w-16">GST %</th>
                    <th className="px-2 py-2 text-right font-semibold text-gray-500 uppercase w-24">Taxable</th>
                    <th className="px-2 py-2 text-right font-semibold text-gray-500 uppercase w-20">CGST</th>
                    <th className="px-2 py-2 text-right font-semibold text-gray-500 uppercase w-20">SGST</th>
                    <th className="px-2 py-2 text-right font-semibold text-gray-500 uppercase w-20">IGST</th>
                    <th className="px-2 py-2 text-right font-semibold text-gray-500 uppercase w-24">Total</th>
                    <th className="px-2 py-2 w-6"></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, idx) => (
                    <tr key={idx} className="border-b border-gray-100">
                      <td className="px-1 py-1.5">
                        <input className="input-field text-xs" placeholder="Item / Service description"
                          value={item.description}
                          onChange={e => updateItem(idx, 'description', e.target.value)} />
                      </td>
                      <td className="px-1 py-1.5">
                        <input className="input-field text-xs font-mono" placeholder="HSN"
                          value={item.hsn_sac_code}
                          onChange={e => updateItem(idx, 'hsn_sac_code', e.target.value)} />
                      </td>
                      <td className="px-1 py-1.5">
                        <input type="number" step="0.01" className="input-field text-xs text-center" value={item.quantity}
                          onChange={e => updateItem(idx, 'quantity', parseFloat(e.target.value) || 0)} />
                      </td>
                      <td className="px-1 py-1.5">
                        <input type="number" step="0.01" className="input-field text-xs text-right" value={item.rate}
                          onChange={e => updateItem(idx, 'rate', parseFloat(e.target.value) || 0)} />
                      </td>
                      <td className="px-1 py-1.5">
                        <select className="input-field text-xs" value={item.gst_rate}
                          onChange={e => updateItem(idx, 'gst_rate', parseFloat(e.target.value))}>
                          {[0, 0.1, 0.25, 1, 1.5, 3, 5, 6, 7.5, 12, 18, 28].map(r => (
                            <option key={r} value={r}>{r}%</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-1 py-1.5 text-right text-gray-700">{formatCurrency(item.taxable_amount || 0)}</td>
                      <td className="px-1 py-1.5 text-right text-gray-500">{formatCurrency(item.cgst_amount || 0)}</td>
                      <td className="px-1 py-1.5 text-right text-gray-500">{formatCurrency(item.sgst_amount || 0)}</td>
                      <td className="px-1 py-1.5 text-right text-gray-500">{formatCurrency(item.igst_amount || 0)}</td>
                      <td className="px-1 py-1.5 text-right font-semibold">{formatCurrency(item.total_amount || 0)}</td>
                      <td className="px-1 py-1.5">
                        {items.length > 1 && (
                          <button type="button" onClick={() => setItems(prev => prev.filter((_, i) => i !== idx))}
                            className="p-1 rounded hover:bg-red-50 text-red-400">
                            <Trash2 size={12} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button type="button" onClick={() => setItems(prev => [...prev, { ...emptyItem }])}
              className="mt-2 text-xs text-primary-600 hover:text-primary-800 flex items-center gap-1 font-medium">
              <Plus size={13} /> Add Item
            </button>
          </div>

          {/* Totals */}
          <div className="grid grid-cols-2 gap-4 bg-gray-50 rounded-lg p-4">
            <div>
              <label className="form-label">Reason for Credit Note</label>
              <textarea className="input-field h-16 resize-none"
                placeholder="e.g. Sales return, rate difference, quality issue..."
                value={form.reason} onChange={e => setForm(f => ({ ...f, reason: e.target.value }))} />
            </div>
            <div className="space-y-1 text-sm">
              <div className="flex justify-between"><span className="text-gray-500">Taxable Amount:</span><span className="font-medium">{formatCurrency(totals.taxable)}</span></div>
              {totals.cgst > 0 && <div className="flex justify-between"><span className="text-gray-500">CGST:</span><span>{formatCurrency(totals.cgst)}</span></div>}
              {totals.sgst > 0 && <div className="flex justify-between"><span className="text-gray-500">SGST:</span><span>{formatCurrency(totals.sgst)}</span></div>}
              {totals.igst > 0 && <div className="flex justify-between"><span className="text-gray-500">IGST:</span><span>{formatCurrency(totals.igst)}</span></div>}
              <div className="flex justify-between border-t pt-1 font-bold text-base"><span>Total Amount:</span><span className="text-orange-700">{formatCurrency(totals.total)}</span></div>
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t">
            <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Save Credit Note</button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────
export default function CreditNotes() {
  const { currentCompany } = useApp();
  const [notes, setNotes]       = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [itemsMaster, setItemsMaster] = useState([]);
  const [loading, setLoading]   = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editNote, setEditNote]  = useState(null);
  const [search, setSearch]      = useState('');
  const printRef = useRef();
  const [printNote, setPrintNote] = useState(null);
  const handlePrint = useReactToPrint({ content: () => printRef.current });

  const load = async () => {
    if (!currentCompany) return;
    setLoading(true);
    try {
      const [n, inv, itms] = await Promise.all([
        api.get(`/sales/credit-notes?company_id=${currentCompany.id}`),
        api.get(`/sales/invoices?company_id=${currentCompany.id}`),
        api.get(`/masters/items?company_id=${currentCompany.id}`),
      ]);
      setNotes(n);
      setInvoices(inv);
      setItemsMaster(itms);
    } catch { toast.error('Failed to load'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [currentCompany?.id]);

  const handleSave = async (form) => {
    try {
      if (editNote) await api.put(`/sales/credit-notes/${editNote.id}`, { company_id: currentCompany.id, ...form });
      else           await api.post('/sales/credit-notes', { company_id: currentCompany.id, ...form });
      toast.success(editNote ? 'Credit note updated!' : 'Credit note created!');
      setShowModal(false); setEditNote(null); load();
    } catch (e) { toast.error(e.error || 'Failed to save'); }
  };

  const filtered = notes.filter(n =>
    (n.note_number + n.customer_name + (n.invoice_number || '')).toLowerCase().includes(search.toLowerCase())
  );

  const totalAmount = notes.reduce((s, n) => s + (n.total_amount || 0), 0);

  return (
    <div className="space-y-5 fade-in">
      {/* Hidden print area */}
      <div className="hidden print:block" ref={printRef}>
        {printNote && (
          <div className="p-8">
            <h2 className="text-xl font-bold text-center">{currentCompany?.name}</h2>
            <h3 className="text-center text-base font-semibold">Credit Note — {printNote.note_number}</h3>
            <div className="flex justify-between text-sm mt-2">
              <span><b>Date:</b> {formatDate(printNote.note_date)}</span>
              <span><b>Against:</b> {printNote.invoice_number || '—'}</span>
            </div>
            <div className="mt-2 text-sm"><b>Customer:</b> {printNote.customer_name} {printNote.customer_gstin && `(GSTIN: ${printNote.customer_gstin})`}</div>
            <div className="mt-3 text-sm border-t pt-2 flex justify-between font-bold">
              <span>Total Credit Amount</span><span>₹ {(printNote.total_amount||0).toLocaleString('en-IN',{minimumFractionDigits:2})}</span>
            </div>
            {printNote.reason && <div className="text-xs mt-2 text-gray-500">Reason: {printNote.reason}</div>}
          </div>
        )}
      </div>

      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Credit Notes</h1>
          <p className="page-subtitle">Sales returns and credit adjustments — linked to original invoice</p>
        </div>
        <button onClick={() => { setEditNote(null); setShowModal(true); }} className="btn-primary">
          <Plus size={16} /> New Credit Note
        </button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-3 gap-4">
        <div className="card p-4 bg-orange-50 border-orange-200">
          <div className="text-xs text-orange-600 font-semibold uppercase">Total Credit Notes</div>
          <div className="text-2xl font-bold text-orange-700 mt-1">{formatCurrency(totalAmount)}</div>
          <div className="text-xs text-orange-500">{notes.length} notes</div>
        </div>
      </div>

      {/* Table */}
      <div className="card">
        <div className="p-4 border-b flex gap-2">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input className="input-field pl-9" placeholder="Search by note #, customer, invoice..."
              value={search} onChange={e => setSearch(e.target.value)} />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b">
              <tr>
                {['Note #','Date','Customer','Against Invoice','GSTIN','Taxable','GST','Total Amount','Reason','Status',''].map(h => (
                  <th key={h} className={`px-4 py-3 text-xs font-semibold text-gray-500 uppercase ${['Taxable','GST','Total Amount'].includes(h) ? 'text-right' : 'text-left'}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr><td colSpan="11" className="px-4 py-8 text-center text-gray-400">Loading...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan="11" className="px-4 py-10 text-center text-gray-400">No credit notes found</td></tr>
              ) : filtered.map(note => (
                <tr key={note.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono font-semibold text-orange-600">{note.note_number}</td>
                  <td className="px-4 py-3 text-gray-600">{formatDate(note.note_date)}</td>
                  <td className="px-4 py-3 font-medium">{note.customer_name}</td>
                  <td className="px-4 py-3 font-mono text-xs text-primary-700">{note.invoice_number || '—'}</td>
                  <td className="px-4 py-3 font-mono text-xs text-gray-500">{note.customer_gstin || '—'}</td>
                  <td className="px-4 py-3 text-right">{formatCurrency(note.taxable_amount || 0)}</td>
                  <td className="px-4 py-3 text-right text-gray-500">{formatCurrency((note.cgst_amount||0) + (note.sgst_amount||0) + (note.igst_amount||0))}</td>
                  <td className="px-4 py-3 text-right font-bold text-orange-700">{formatCurrency(note.total_amount)}</td>
                  <td className="px-4 py-3 text-gray-500 text-xs max-w-xs truncate">{note.reason || '—'}</td>
                  <td className="px-4 py-3"><span className="badge-blue">{note.status}</span></td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1 justify-end">
                      <button onClick={() => { setPrintNote(note); setTimeout(handlePrint, 100); }} className="p-1.5 rounded hover:bg-gray-100 text-gray-400" title="Print">
                        <Printer size={13} />
                      </button>
                      <button onClick={() => { setEditNote(note); setShowModal(true); }} className="p-1.5 rounded hover:bg-blue-50 text-blue-500">
                        <ArrowLeft size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <CreditNoteModal
          invoices={invoices}
          itemsMaster={itemsMaster}
          note={editNote}
          onSave={handleSave}
          onClose={() => { setShowModal(false); setEditNote(null); }}
        />
      )}
    </div>
  );
}
