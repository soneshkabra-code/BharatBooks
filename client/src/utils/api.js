import axios from 'axios';

const API_BASE = '/api';

const api = axios.create({ baseURL: API_BASE, timeout: 30000 });

api.interceptors.request.use(config => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  res => res.data,
  err => {
    if (err.response?.status === 401) {
      localStorage.removeItem('token');
      window.location.href = '/login';
    }
    return Promise.reject(err.response?.data || err);
  }
);

export default api;

// Format currency in Indian format
export function formatCurrency(amount, symbol = '₹') {
  if (amount === null || amount === undefined || isNaN(amount)) return `${symbol}0.00`;
  const num = parseFloat(amount);
  return `${symbol}${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatNumber(num) {
  if (!num) return '0';
  return parseFloat(num).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatDate(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateInput(dateStr) {
  if (!dateStr) return '';
  return dateStr.split('T')[0];
}

export function today() {
  return new Date().toISOString().split('T')[0];
}

export function thisMonthRange() {
  const now = new Date();
  const from = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
  const to = now.toISOString().split('T')[0];
  return { from, to };
}

export function currentFinancialYear() {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  const fyStart = month >= 4 ? year : year - 1;
  return { from: `${fyStart}-04-01`, to: `${fyStart + 1}-03-31` };
}

// Calculate GST amounts
export function calculateLineItem(rate, qty, discountPct, gstRate, isInterState) {
  const gross = rate * qty;
  const discountAmt = (gross * discountPct) / 100;
  const taxable = gross - discountAmt;
  const totalGST = (taxable * gstRate) / 100;
  const cgst = isInterState ? 0 : totalGST / 2;
  const sgst = isInterState ? 0 : totalGST / 2;
  const igst = isInterState ? totalGST : 0;
  return { gross, discount_amount: discountAmt, taxable_amount: taxable, cgst_amount: cgst, sgst_amount: sgst, igst_amount: igst, total_amount: taxable + totalGST };
}

export function getStatusBadge(status) {
  const map = {
    draft: 'badge-gray', posted: 'badge-blue', paid: 'badge-green',
    overdue: 'badge-red', cancelled: 'badge-red', partial: 'badge-yellow', pending: 'badge-yellow'
  };
  return map[status] || 'badge-gray';
}

export const STATES = [
  { code: '01', name: 'Jammu & Kashmir' }, { code: '02', name: 'Himachal Pradesh' },
  { code: '03', name: 'Punjab' }, { code: '04', name: 'Chandigarh' },
  { code: '05', name: 'Uttarakhand' }, { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi' }, { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' }, { code: '10', name: 'Bihar' },
  { code: '11', name: 'Sikkim' }, { code: '12', name: 'Arunachal Pradesh' },
  { code: '13', name: 'Nagaland' }, { code: '14', name: 'Manipur' },
  { code: '15', name: 'Mizoram' }, { code: '16', name: 'Tripura' },
  { code: '17', name: 'Meghalaya' }, { code: '18', name: 'Assam' },
  { code: '19', name: 'West Bengal' }, { code: '20', name: 'Jharkhand' },
  { code: '21', name: 'Odisha' }, { code: '22', name: 'Chhattisgarh' },
  { code: '23', name: 'Madhya Pradesh' }, { code: '24', name: 'Gujarat' },
  { code: '27', name: 'Maharashtra' }, { code: '29', name: 'Karnataka' },
  { code: '30', name: 'Goa' }, { code: '32', name: 'Kerala' },
  { code: '33', name: 'Tamil Nadu' }, { code: '34', name: 'Puducherry' },
  { code: '36', name: 'Telangana' }, { code: '37', name: 'Andhra Pradesh' },
  { code: '38', name: 'Ladakh' },
];

export const GST_RATES = [0, 0.1, 0.25, 1, 1.5, 3, 5, 6, 7.5, 12, 18, 28];

export const UNITS = ['NOS', 'KGS', 'MTR', 'LTR', 'PKT', 'BOX', 'SET', 'PRS', 'SQM', 'SQF', 'HRS', 'DAY', 'MON', 'YR', 'OTH'];

export async function downloadExcel(path, filename) {
  const token = localStorage.getItem('token');
  const res = await fetch(`/api${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error('Download failed');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
