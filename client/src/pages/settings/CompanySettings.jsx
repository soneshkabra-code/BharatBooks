import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext';
import api, { STATES } from '../../utils/api';
import toast from 'react-hot-toast';
import { Save, Building2, Shield, CreditCard, Globe, Image, Download, Database, RefreshCw, Trash2, Upload, CheckCircle, AlertCircle } from 'lucide-react';

export default function CompanySettings() {
  const { currentCompany, refreshCompanies, setCurrentCompany } = useApp();
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState('basic');

  // Logo state
  const [logoUploading, setLogoUploading] = useState(false);
  const [logoRemoving, setLogoRemoving] = useState(false);
  const logoInputRef = useRef();

  // Backup state
  const [backupList, setBackupList] = useState([]);
  const [backupLoading, setBackupLoading] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const restoreInputRef = useRef();

  useEffect(() => {
    if (currentCompany) setForm({ ...currentCompany });
  }, [currentCompany?.id]);

  useEffect(() => {
    if (activeTab === 'backup') loadBackupList();
  }, [activeTab]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await api.put(`/companies/${currentCompany.id}`, form);
      setCurrentCompany(updated);
      await refreshCompanies();
      toast.success('Company settings saved!');
    } catch { toast.error('Failed to save'); }
    finally { setSaving(false); }
  };

  // ── Logo handlers ──────────────────────────────────────────────
  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { toast.error('Logo must be under 5 MB'); return; }
    setLogoUploading(true);
    try {
      const fd = new FormData();
      fd.append('logo', file);
      const res = await fetch(`/api/companies/${currentCompany.id}/logo`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
        body: fd,
      });
      if (!res.ok) throw new Error('Upload failed');
      const data = await res.json();
      const updated = { ...currentCompany, logo: data.logo };
      setCurrentCompany(updated);
      setForm(p => ({ ...p, logo: data.logo }));
      await refreshCompanies();
      toast.success('Logo uploaded successfully!');
    } catch { toast.error('Failed to upload logo'); }
    finally { setLogoUploading(false); e.target.value = ''; }
  };

  const handleLogoRemove = async () => {
    if (!window.confirm('Remove company logo?')) return;
    setLogoRemoving(true);
    try {
      await api.delete(`/companies/${currentCompany.id}/logo`);
      const updated = { ...currentCompany, logo: null };
      setCurrentCompany(updated);
      setForm(p => ({ ...p, logo: null }));
      await refreshCompanies();
      toast.success('Logo removed');
    } catch { toast.error('Failed to remove logo'); }
    finally { setLogoRemoving(false); }
  };

  // ── Backup handlers ────────────────────────────────────────────
  const loadBackupList = async () => {
    try {
      const list = await api.get('/admin/backup/list');
      setBackupList(list);
    } catch { /* silent */ }
  };

  const handleDownloadBackup = () => {
    const token = localStorage.getItem('token');
    const a = document.createElement('a');
    a.href = `/api/admin/backup/download`;
    // Trigger fetch with auth header
    fetch('/api/admin/backup/download', { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.blob())
      .then(blob => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const date = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        a.href = url;
        a.download = `BharatBooks-Backup-${date}.db`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success('Backup downloaded!');
      })
      .catch(() => toast.error('Download failed'));
  };

  const handleCreateLocalBackup = async () => {
    setBackupLoading(true);
    try {
      const res = await api.post('/admin/backup/create');
      toast.success(`Backup saved: ${res.file}`);
      await loadBackupList();
    } catch { toast.error('Backup failed'); }
    finally { setBackupLoading(false); }
  };

  const handleRestore = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!window.confirm('⚠️ Restore will REPLACE your current database with this backup. A safety copy will be created first. Continue?')) {
      e.target.value = ''; return;
    }
    setRestoring(true);
    try {
      const fd = new FormData();
      fd.append('backup', file);
      const res = await fetch('/api/admin/backup/restore', {
        method: 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('token')}` },
        body: fd,
      });
      if (!res.ok) throw new Error('Restore failed');
      toast.success('Database restored! Please refresh the page.');
      setTimeout(() => window.location.reload(), 2000);
    } catch { toast.error('Restore failed'); }
    finally { setRestoring(false); e.target.value = ''; }
  };

  const fmtSize = (bytes) => bytes > 1024*1024 ? `${(bytes/1024/1024).toFixed(1)} MB` : `${(bytes/1024).toFixed(0)} KB`;

  const tabs = [
    { id: 'basic', label: 'Basic Info', icon: Building2 },
    { id: 'tax', label: 'Tax Details', icon: Shield },
    { id: 'bank', label: 'Bank Details', icon: CreditCard },
    { id: 'contact', label: 'Address & Contact', icon: Globe },
    { id: 'logo', label: 'Company Logo', icon: Image },
    { id: 'backup', label: 'Backup & Restore', icon: Database },
  ];

  return (
    <div className="max-w-3xl mx-auto space-y-5 fade-in">
      <div className="page-header">
        <div><h1 className="page-title">Company Settings</h1><p className="page-subtitle">Manage your business profile and configuration</p></div>
        {['basic','tax','bank','contact'].includes(activeTab) && (
          <button onClick={handleSave} disabled={saving} className="btn-primary"><Save size={16} />{saving ? 'Saving...' : 'Save Changes'}</button>
        )}
      </div>

      <div className="border-b border-gray-200">
        <div className="flex flex-wrap gap-0">
          {tabs.map(tab => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={`tab flex items-center gap-2 ${activeTab === tab.id ? 'active' : ''}`}>
              <tab.icon size={14} />{tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="p-6">

          {/* ── BASIC INFO ── */}
          {activeTab === 'basic' && (
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-gray-500 uppercase">Basic Information</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div><label className="label">Business Name *</label><input className="input-field" value={form.name||''} onChange={e => setForm(p=>({...p,name:e.target.value}))} /></div>
                <div><label className="label">Legal Name</label><input className="input-field" value={form.legal_name||''} onChange={e => setForm(p=>({...p,legal_name:e.target.value}))} /></div>
                <div><label className="label">GST Registration Type</label>
                  <select className="input-field" value={form.gst_registration_type||'regular'} onChange={e => setForm(p=>({...p,gst_registration_type:e.target.value}))}>
                    <option value="regular">Regular Taxpayer</option>
                    <option value="composition">Composition Scheme</option>
                    <option value="unregistered">Unregistered</option>
                    <option value="sez">SEZ Unit</option>
                  </select>
                </div>
                <div><label className="label">Financial Year Start</label>
                  <select className="input-field" value={form.financial_year_start||'04'} onChange={e => setForm(p=>({...p,financial_year_start:e.target.value}))}>
                    <option value="04">April (Indian FY)</option>
                    <option value="01">January</option>
                  </select>
                </div>
                <div><label className="label">CIN (Company ID Number)</label><input className="input-field font-mono uppercase" value={form.cin||''} onChange={e => setForm(p=>({...p,cin:e.target.value.toUpperCase()}))} /></div>
                <div><label className="label">Website</label><input className="input-field" type="url" value={form.website||''} onChange={e => setForm(p=>({...p,website:e.target.value}))} /></div>
              </div>
            </div>
          )}

          {/* ── TAX DETAILS ── */}
          {activeTab === 'tax' && (
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-gray-500 uppercase">Tax Registration Details</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="label">GSTIN</label>
                  <input className="input-field font-mono uppercase text-lg tracking-widest" maxLength={15} value={form.gstin||''} onChange={e => setForm(p=>({...p,gstin:e.target.value.toUpperCase()}))} />
                  <p className="text-xs text-gray-400 mt-1">Format: 29AAPCA1234A1Z5</p>
                </div>
                <div>
                  <label className="label">PAN</label>
                  <input className="input-field font-mono uppercase text-lg tracking-widest" maxLength={10} value={form.pan||''} onChange={e => setForm(p=>({...p,pan:e.target.value.toUpperCase()}))} />
                  <p className="text-xs text-gray-400 mt-1">Format: AAPCA1234A</p>
                </div>
                <div>
                  <label className="label">TAN</label>
                  <input className="input-field font-mono uppercase" maxLength={10} value={form.tan||''} onChange={e => setForm(p=>({...p,tan:e.target.value.toUpperCase()}))} />
                  <p className="text-xs text-gray-400 mt-1">Required for TDS deduction</p>
                </div>
              </div>
              <div className="p-4 bg-blue-50 rounded-lg mt-4">
                <p className="text-sm font-semibold text-blue-800">GSTIN Structure</p>
                <div className="text-xs text-blue-700 mt-2 grid grid-cols-2 gap-2">
                  {[['Digits 1-2','State Code'],['Digits 3-12','PAN Number'],['Digit 13','Entity Number'],['Digit 14','Always Z'],['Digit 15','Check Digit']].map(([p,d]) => <div key={p}><span className="font-mono font-bold">{p}:</span> {d}</div>)}
                </div>
              </div>
            </div>
          )}

          {/* ── BANK DETAILS ── */}
          {activeTab === 'bank' && (
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-gray-500 uppercase">Bank Details (for Invoice Footer)</h3>
              <p className="text-xs text-gray-400">These details will appear on your invoices for payment purposes</p>
              <textarea className="input-field font-mono" rows={6} placeholder={`Bank: HDFC Bank\nAccount Name: Sharma Enterprises Pvt Ltd\nAccount Number: 1234567890\nIFSC: HDFC0001234\nBranch: Mumbai Main`} value={form.bank_details||''} onChange={e => setForm(p=>({...p,bank_details:e.target.value}))} />
              <p className="text-xs text-gray-400">Tip: Go to Banking → Bank Accounts to add/manage bank accounts for transaction tracking</p>
            </div>
          )}

          {/* ── ADDRESS & CONTACT ── */}
          {activeTab === 'contact' && (
            <div className="space-y-4">
              <h3 className="text-sm font-bold text-gray-500 uppercase">Address & Contact</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2"><label className="label">Business Address</label><textarea className="input-field" rows={3} value={form.address||''} onChange={e => setForm(p=>({...p,address:e.target.value}))} /></div>
                <div><label className="label">City</label><input className="input-field" value={form.city||''} onChange={e => setForm(p=>({...p,city:e.target.value}))} /></div>
                <div><label className="label">State</label>
                  <select className="input-field" value={form.state_code||''} onChange={e => { const s=STATES.find(s=>s.code===e.target.value); setForm(p=>({...p,state_code:e.target.value,state:s?.name||''})); }}>
                    <option value="">Select State</option>{STATES.map(s=><option key={s.code} value={s.code}>{s.name}</option>)}
                  </select>
                </div>
                <div><label className="label">Pincode</label><input className="input-field" maxLength={6} value={form.pincode||''} onChange={e => setForm(p=>({...p,pincode:e.target.value}))} /></div>
                <div><label className="label">Phone</label><input className="input-field" value={form.phone||''} onChange={e => setForm(p=>({...p,phone:e.target.value}))} /></div>
                <div><label className="label">Email</label><input type="email" className="input-field" value={form.email||''} onChange={e => setForm(p=>({...p,email:e.target.value}))} /></div>
              </div>
            </div>
          )}

          {/* ── COMPANY LOGO ── */}
          {activeTab === 'logo' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-sm font-bold text-gray-500 uppercase">Company Logo</h3>
                <p className="text-xs text-gray-400 mt-1">Your logo will appear on invoices, bills, and printed documents</p>
              </div>

              {/* Preview */}
              <div className="flex flex-col items-center gap-4 p-6 border-2 border-dashed border-gray-200 rounded-xl bg-gray-50">
                {form.logo ? (
                  <div className="text-center">
                    <img src={form.logo} alt="Company Logo" className="h-24 max-w-xs object-contain mx-auto rounded-lg shadow-sm border border-gray-200 bg-white p-2" />
                    <p className="text-xs text-green-600 mt-2 flex items-center justify-center gap-1"><CheckCircle size={12} /> Logo uploaded</p>
                  </div>
                ) : (
                  <div className="text-center text-gray-400">
                    <Image size={48} className="mx-auto mb-2 opacity-30" />
                    <p className="text-sm">No logo uploaded yet</p>
                    <p className="text-xs mt-1">Your business name will be shown as text on invoices</p>
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex flex-col sm:flex-row gap-3">
                <input ref={logoInputRef} type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
                <button
                  onClick={() => logoInputRef.current?.click()}
                  disabled={logoUploading}
                  className="btn-primary flex-1"
                >
                  <Upload size={16} />
                  {logoUploading ? 'Uploading...' : form.logo ? 'Replace Logo' : 'Upload Logo'}
                </button>
                {form.logo && (
                  <button onClick={handleLogoRemove} disabled={logoRemoving} className="btn-danger flex-1">
                    <Trash2 size={16} />
                    {logoRemoving ? 'Removing...' : 'Remove Logo'}
                  </button>
                )}
              </div>

              {/* Tips */}
              <div className="p-4 bg-blue-50 rounded-xl">
                <p className="text-sm font-semibold text-blue-800 mb-2">Logo Tips</p>
                <ul className="text-xs text-blue-700 space-y-1 list-disc list-inside">
                  <li>Use PNG or SVG format with transparent background for best results</li>
                  <li>Recommended size: 400×200 pixels (2:1 ratio)</li>
                  <li>Max file size: 5 MB</li>
                  <li>Logo appears in top-left corner of all printed invoices</li>
                  <li>White backgrounds work well on printed invoices</li>
                </ul>
              </div>
            </div>
          )}

          {/* ── BACKUP & RESTORE ── */}
          {activeTab === 'backup' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-sm font-bold text-gray-500 uppercase">Backup & Restore</h3>
                <p className="text-xs text-gray-400 mt-1">Keep your data safe by downloading regular backups</p>
              </div>

              {/* Download Backup */}
              <div className="p-4 border border-green-200 bg-green-50 rounded-xl">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-semibold text-green-800">Download Backup</p>
                    <p className="text-xs text-green-700 mt-1">Download the entire database as a .db file to your computer, Google Drive, USB drive, or any cloud storage</p>
                  </div>
                  <button onClick={handleDownloadBackup} className="btn-primary whitespace-nowrap shrink-0">
                    <Download size={16} /> Download .db
                  </button>
                </div>
                <div className="mt-3 p-3 bg-white rounded-lg text-xs text-gray-600 space-y-1">
                  <p className="font-semibold text-gray-700">Where to save your backup:</p>
                  <p>• <strong>Google Drive</strong> — drive.google.com → My Drive → Create "BharatBooks Backups" folder</p>
                  <p>• <strong>USB/Pen Drive</strong> — Copy the .db file to external storage</p>
                  <p>• <strong>Desktop</strong> — Quick access at C:\Users\[name]\Desktop</p>
                  <p>• <strong>WhatsApp</strong> — Send to yourself as a document</p>
                </div>
              </div>

              {/* Create Local Backup */}
              <div className="p-4 border border-blue-200 bg-blue-50 rounded-xl">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-semibold text-blue-800">Create Server Backup</p>
                    <p className="text-xs text-blue-700 mt-1">Save a timestamped backup on the server (in the data/backups folder)</p>
                  </div>
                  <button onClick={handleCreateLocalBackup} disabled={backupLoading} className="btn-secondary whitespace-nowrap shrink-0">
                    <Database size={16} /> {backupLoading ? 'Creating...' : 'Create Backup'}
                  </button>
                </div>
              </div>

              {/* Restore */}
              <div className="p-4 border border-orange-200 bg-orange-50 rounded-xl">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-semibold text-orange-800">Restore from Backup</p>
                    <p className="text-xs text-orange-700 mt-1">Upload a previously downloaded .db backup file to restore data. A safety copy of the current database will be created first.</p>
                  </div>
                  <input ref={restoreInputRef} type="file" accept=".db" className="hidden" onChange={handleRestore} />
                  <button onClick={() => restoreInputRef.current?.click()} disabled={restoring} className="btn-warning whitespace-nowrap shrink-0">
                    <RefreshCw size={16} /> {restoring ? 'Restoring...' : 'Restore'}
                  </button>
                </div>
                <div className="mt-2 flex items-center gap-1.5 text-xs text-orange-700">
                  <AlertCircle size={12} />
                  <span>Restore will replace all current data. This cannot be undone.</span>
                </div>
              </div>

              {/* Backup list */}
              {backupList.length > 0 && (
                <div>
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">Server Backups ({backupList.length})</h4>
                  <div className="space-y-1 max-h-48 overflow-y-auto">
                    {backupList.map(b => (
                      <div key={b.name} className="flex items-center justify-between p-2 bg-gray-50 rounded text-xs">
                        <span className="font-mono text-gray-700">{b.name}</span>
                        <span className="text-gray-400">{fmtSize(b.size)} · {new Date(b.created).toLocaleDateString('en-IN')}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Recommendation */}
              <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg text-xs text-yellow-800">
                <strong>Recommended:</strong> Download a backup every week and save to Google Drive. Before any major data entry session, create a server backup. Keep at least 3 recent backups.
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
