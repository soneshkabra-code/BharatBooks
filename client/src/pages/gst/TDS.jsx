import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import api, { formatCurrency, formatDate, today, currentFinancialYear } from '../../utils/api';
import toast from 'react-hot-toast';
import { Plus, X } from 'lucide-react';

const TDS_SECTIONS = [
  { section: '194C', description: 'Payment to contractors', rate: 1 },
  { section: '194J', description: 'Professional/Technical fees', rate: 10 },
  { section: '194A', description: 'Interest other than securities', rate: 10 },
  { section: '194H', description: 'Commission or brokerage', rate: 5 },
  { section: '194I', description: 'Rent', rate: 10 },
  { section: '194IA', description: 'Immovable property transfer', rate: 1 },
  { section: '194IB', description: 'Rent by individuals/HUF', rate: 5 },
  { section: '194D', description: 'Insurance commission', rate: 5 },
  { section: '194Q', description: 'Purchase of goods', rate: 0.1 },
  { section: '192', description: 'Salaries', rate: 0 },
  { section: '194O', description: 'E-commerce operator', rate: 1 },
  { section: '194R', description: 'Perquisite/benefit to business', rate: 10 },
  { section: '194S', description: 'Virtual digital assets', rate: 1 },
  { section: '206C', description: 'Tax collected at source (TCS)', rate: 1 },
];

export default function TDS() {
  const { currentCompany } = useApp();
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [sections, setSections] = useState([]);
  const [filters, setFilters] = useState({ quarter: '' });
  const [form, setForm] = useState({ entry_date: today(), deductee_name: '', deductee_pan: '', tds_section: '194J', nature_of_payment: '', gross_amount: 0, tds_rate: 10, tds_amount: 0, surcharge: 0, education_cess: 0, net_tds: 0, quarter: 'Q1' });
  const [saving, setSaving] = useState(false);

  const load = async () => {
    if (!currentCompany) return;
    setLoading(true);
    try {
      const fy = currentFinancialYear();
      const data = await api.get(`/gst/tds?company_id=${currentCompany.id}&from_date=${fy.from}&to_date=${fy.to}${filters.quarter ? `&quarter=${filters.quarter}` : ''}`);
      setEntries(data.entries || []);
      setSections(data.sections || TDS_SECTIONS);
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [currentCompany?.id, filters]);

  const calcTDS = (gross, rate) => {
    const tds = (gross * rate) / 100;
    const surcharge = 0;
    const cess = tds * 0.04; // 4% health & education cess
    return { tds_amount: tds, surcharge, education_cess: cess, net_tds: tds + cess };
  };

  const handleSectionChange = (section) => {
    const sec = TDS_SECTIONS.find(s => s.section === section);
    const calc = calcTDS(form.gross_amount, sec?.rate || 0);
    setForm(p => ({ ...p, tds_section: section, tds_rate: sec?.rate || 0, nature_of_payment: sec?.description || '', ...calc }));
  };

  const handleGrossChange = (gross) => {
    const calc = calcTDS(gross, form.tds_rate);
    setForm(p => ({ ...p, gross_amount: gross, ...calc }));
  };

  const handleSave = async () => {
    if (!form.deductee_name || !form.gross_amount) return toast.error('Fill required fields');
    setSaving(true);
    try {
      await api.post('/gst/tds', { company_id: currentCompany.id, ...form });
      toast.success('TDS entry saved');
      setShowModal(false);
      load();
    } catch (e) { toast.error('Failed'); }
    finally { setSaving(false); }
  };

  const totals = entries.reduce((a, e) => ({ gross: a.gross + e.gross_amount, tds: a.tds + e.net_tds }), { gross: 0, tds: 0 });

  // Quarter-wise grouping
  const quarters = ['Q1', 'Q2', 'Q3', 'Q4'];
  const quarterRange = { Q1: 'Apr–Jun', Q2: 'Jul–Sep', Q3: 'Oct–Dec', Q4: 'Jan–Mar' };

  return (
    <div className="space-y-5 fade-in">
      <div className="page-header">
        <div><h1 className="page-title">TDS / TCS Management</h1><p className="page-subtitle">Track Tax Deducted/Collected at Source — Form 26Q, 27Q</p></div>
        <button onClick={() => setShowModal(true)} className="btn-primary"><Plus size={16} /> Add TDS Entry</button>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { l: 'Total Entries', v: entries.length },
          { l: 'Gross Amount', v: formatCurrency(totals.gross), c: 'text-blue-600' },
          { l: 'TDS Deducted', v: formatCurrency(totals.tds), c: 'text-red-600' },
          { l: 'Net Payment', v: formatCurrency(totals.gross - totals.tds), c: 'text-green-600' },
        ].map(s => <div key={s.l} className="card p-4"><p className="text-xs text-gray-500 uppercase font-semibold">{s.l}</p><p className={`text-xl font-bold mt-1 ${s.c || 'text-gray-900'}`}>{s.v}</p></div>)}
      </div>

      {/* Quarter filter */}
      <div className="flex gap-2">
        <button onClick={() => setFilters({quarter:''})} className={`btn-sm ${!filters.quarter ? 'btn-primary' : 'btn-secondary'}`}>All Quarters</button>
        {quarters.map(q => <button key={q} onClick={() => setFilters({quarter:q})} className={`btn-sm ${filters.quarter === q ? 'btn-primary' : 'btn-secondary'}`}>{q} ({quarterRange[q]})</button>)}
      </div>

      <div className="table-container">
        <table className="table">
          <thead><tr><th>Date</th><th>Deductee</th><th>PAN</th><th>Section</th><th>Nature</th><th className="text-right">Gross</th><th className="text-right">Rate%</th><th className="text-right">TDS</th><th>Quarter</th><th>Challan</th></tr></thead>
          <tbody>
            {loading ? <tr><td colSpan={10} className="text-center py-8"><div className="inline-block w-6 h-6 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" /></td></tr>
            : entries.length === 0 ? <tr><td colSpan={10} className="text-center py-10 text-gray-400">No TDS entries. Add your first entry.</td></tr>
            : entries.map(e => (
              <tr key={e.id}>
                <td className="text-sm">{formatDate(e.entry_date)}</td>
                <td className="font-medium">{e.deductee_name}</td>
                <td className="font-mono text-xs text-gray-500">{e.deductee_pan||'—'}</td>
                <td><span className="badge-blue">{e.tds_section}</span></td>
                <td className="text-xs text-gray-500">{e.nature_of_payment}</td>
                <td className="text-right tabular-nums">{formatCurrency(e.gross_amount)}</td>
                <td className="text-right">{e.tds_rate}%</td>
                <td className="text-right font-semibold text-red-600">{formatCurrency(e.net_tds)}</td>
                <td><span className="badge-gray">{e.quarter}</span></td>
                <td className="font-mono text-xs">{e.challan_number||'—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* TDS Section Reference */}
      <div className="card">
        <div className="card-header"><h3 className="font-bold">Common TDS Sections Reference</h3></div>
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
          {TDS_SECTIONS.slice(0, 12).map(s => (
            <div key={s.section} className="flex items-center justify-between p-2 bg-gray-50 rounded-lg text-sm">
              <div><span className="font-bold text-primary-600">Sec {s.section}</span><span className="text-gray-600 ml-2">— {s.description}</span></div>
              <span className="badge-blue">{s.rate}%</span>
            </div>
          ))}
        </div>
      </div>

      {/* Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal max-w-2xl" onClick={e => e.stopPropagation()}>
            <div className="p-6">
              <div className="flex justify-between mb-5"><h3 className="text-lg font-bold">Add TDS Entry</h3><button onClick={() => setShowModal(false)}><X size={18} /></button></div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="label">Date</label><input type="date" className="input-field" value={form.entry_date} onChange={e => setForm(p=>({...p,entry_date:e.target.value}))} /></div>
                <div><label className="label">Quarter</label>
                  <select className="input-field" value={form.quarter} onChange={e => setForm(p=>({...p,quarter:e.target.value}))}>
                    {quarters.map(q => <option key={q} value={q}>{q} — {quarterRange[q]}</option>)}
                  </select>
                </div>
                <div className="col-span-2"><label className="label">Deductee Name *</label><input className="input-field" value={form.deductee_name} onChange={e => setForm(p=>({...p,deductee_name:e.target.value}))} /></div>
                <div><label className="label">Deductee PAN</label><input className="input-field font-mono uppercase" maxLength={10} value={form.deductee_pan} onChange={e => setForm(p=>({...p,deductee_pan:e.target.value.toUpperCase()}))} /></div>
                <div><label className="label">TDS Section</label>
                  <select className="input-field" value={form.tds_section} onChange={e => handleSectionChange(e.target.value)}>
                    {TDS_SECTIONS.map(s => <option key={s.section} value={s.section}>{s.section} — {s.description}</option>)}
                  </select>
                </div>
                <div><label className="label">Gross Amount *</label><input type="number" className="input-field" value={form.gross_amount} onChange={e => handleGrossChange(parseFloat(e.target.value)||0)} /></div>
                <div><label className="label">TDS Rate %</label><input type="number" className="input-field" step="0.01" value={form.tds_rate} onChange={e => { const r=parseFloat(e.target.value)||0; const calc=calcTDS(form.gross_amount,r); setForm(p=>({...p,tds_rate:r,...calc})); }} /></div>
                <div><label className="label">TDS Amount</label><input type="number" className="input-field bg-gray-50" readOnly value={form.tds_amount.toFixed(2)} /></div>
                <div><label className="label">Health & Ed. Cess (4%)</label><input type="number" className="input-field bg-gray-50" readOnly value={form.education_cess.toFixed(2)} /></div>
                <div className="col-span-2"><label className="label">Net TDS to Deposit</label><input type="number" className="input-field font-bold text-red-600" readOnly value={form.net_tds.toFixed(2)} /></div>
                <div><label className="label">Challan Number</label><input className="input-field" value={form.challan_number||''} onChange={e => setForm(p=>({...p,challan_number:e.target.value}))} /></div>
                <div><label className="label">BSR Code</label><input className="input-field" value={form.bsr_code||''} onChange={e => setForm(p=>({...p,bsr_code:e.target.value}))} /></div>
              </div>
              <div className="flex gap-3 mt-5">
                <button onClick={() => setShowModal(false)} className="btn-secondary flex-1">Cancel</button>
                <button onClick={handleSave} disabled={saving} className="btn-primary flex-1">Save Entry</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
