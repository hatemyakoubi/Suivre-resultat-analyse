import { getLang, t } from './i18n.js';

export const state = {
  userId: null,
  users: [],
  labs: [],
  parameters: []
};

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return escapeHtml(dateStr);
  const lang = getLang();
  const locale = lang === 'fr' ? 'fr-FR' : lang === 'ar' ? 'ar-TN' : undefined;
  return d.toLocaleDateString(locale, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function classifyLocal(value, min, max) {
  const v = Number(value);
  const lo = Number(min);
  const hi = Number(max);
  if (!Number.isFinite(v) || !Number.isFinite(lo) || !Number.isFinite(hi) || lo > hi) return null;
  if (v < lo) return 'Low';
  if (v > hi) return 'High';
  return 'Normal';
}

export function statusBadgeHtml(status) {
  const icons = {
    Normal: 'bi-check-circle-fill',
    Low: 'bi-arrow-down-circle-fill',
    High: 'bi-arrow-up-circle-fill'
  };
  const label = status === 'Normal' ? t('statusNormal') : status === 'Low' ? t('statusLow') : status === 'High' ? t('statusHigh') : status;
  const safe = escapeHtml(status);
  const icon = icons[status] || 'bi-circle';
  return `<span class="status-pill status-${safe}"><i class="bi ${icon}"></i> ${escapeHtml(label)}</span>`;
}

export function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const bg = type === 'danger' ? 'text-bg-danger' : type === 'warning' ? 'text-bg-warning' : 'text-bg-success';
  const el = document.createElement('div');
  el.className = `toast align-items-center ${bg} border-0`;
  el.role = 'alert';
  el.innerHTML = `
    <div class="d-flex">
      <div class="toast-body">${escapeHtml(message)}</div>
      <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
    </div>
  `;
  container.appendChild(el);
  const toast = new bootstrap.Toast(el, { delay: 3200 });
  toast.show();
  el.addEventListener('hidden.bs.toast', () => el.remove());
}

export async function confirmDelete(text, title = t('confirmDeleteTitle')) {
  if (typeof window.Swal === 'undefined') {
    return window.confirm(text);
  }
  const result = await window.Swal.fire({
    title,
    text,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonColor: '#dc2626',
    cancelButtonColor: '#64748b',
    confirmButtonText: t('confirmDeleteBtn'),
    cancelButtonText: t('cancel'),
    reverseButtons: true
  });
  return Boolean(result.isConfirmed);
}
