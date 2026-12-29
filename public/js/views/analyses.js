import { api } from '../api.js';
import { state, escapeHtml, formatDate, showToast, confirmDelete } from '../state.js';
import { t, stageLabel } from '../i18n.js';

let currentSort = { key: 'analysis_date', dir: 'desc' };

export async function renderAnalyses(container, { openAnalysisModal }) {
  container.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
      <div>
        <h2 class="h4 fw-bold mb-1">${t('analysesTitle')}</h2>
        <p class="text-muted small mb-0">${t('analysesSubtitle')}</p>
      </div>
      <button id="analysesNewBtn" class="btn btn-primary btn-sm"><i class="bi bi-plus-lg me-1"></i>${t('newAnalysis')}</button>
    </div>

    <div class="card p-3 mb-3">
      <div class="row g-2 align-items-end">
        <div class="col-md-5">
          <label class="form-label small text-muted mb-1">${t('search')}</label>
          <input type="text" id="filterSearch" class="form-control form-control-sm" placeholder="${t('searchPlaceholder')}" />
        </div>
        <div class="col-md-3">
          <label class="form-label small text-muted mb-1">${t('from')}</label>
          <input type="date" id="filterFrom" class="form-control form-control-sm" />
        </div>
        <div class="col-md-3">
          <label class="form-label small text-muted mb-1">${t('to')}</label>
          <input type="date" id="filterTo" class="form-control form-control-sm" />
        </div>
        <div class="col-md-1 d-grid">
          <button id="btnClearFilters" class="btn btn-outline-secondary btn-sm">${t('reset')}</button>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0">
          <thead>
            <tr>
              <th class="sortable" data-sort="analysis_date">${t('date')} <i class="bi bi-arrow-down-up"></i></th>
              <th class="sortable" data-sort="title">${t('colTitle')} <i class="bi bi-arrow-down-up"></i></th>
              <th>${t('colCodeStage')}</th>
              <th>${t('colResults')}</th>
              <th>${t('colAttachments')}</th>
              <th class="text-end">${t('actions')}</th>
            </tr>
          </thead>
          <tbody id="analysesTableBody">
            <tr><td colspan="6" class="text-center py-4 text-muted">${t('loadingApp')}</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;

  async function loadRows() {
    const qs = new URLSearchParams();
    const search = document.getElementById('filterSearch').value.trim();
    const from = document.getElementById('filterFrom').value;
    const to = document.getElementById('filterTo').value;
    if (search) qs.set('search', search);
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);

    const rows = await api.get(`/api/analyses?${qs.toString()}`);
    rows.sort((a, b) => {
      const av = String(a[currentSort.key] || '').toLowerCase();
      const bv = String(b[currentSort.key] || '').toLowerCase();
      const cmp = av.localeCompare(bv);
      return currentSort.dir === 'asc' ? cmp : -cmp;
    });

    const tbody = document.getElementById('analysesTableBody');
    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center py-5 text-muted">${t('noMatchingAnalyses')}</td></tr>`;
      return;
    }

    tbody.innerHTML = rows
      .map(
        (a) => `
      <tr>
        <td class="text-nowrap fw-medium">${formatDate(a.analysis_date)}</td>
        <td>
          <a href="#analysis/${a.id}" class="fw-semibold text-decoration-none">${escapeHtml(a.title)}</a>
          ${a.summary_notes ? `<div class="small text-muted text-truncate" style="max-width: 320px;">${escapeHtml(a.summary_notes)}</div>` : ''}
        </td>
        <td>
          ${
            a.tracking_code
              ? `<a href="#track?code=${encodeURIComponent(a.tracking_code)}" class="text-decoration-none fw-semibold small d-block">${escapeHtml(a.tracking_code)}</a>`
              : ''
          }
          <span class="badge ${
            a.workflow_stage === 'post-analytic'
              ? 'bg-success-subtle text-success'
              : a.workflow_stage === 'analytic'
              ? 'bg-primary-subtle text-primary'
              : 'bg-warning-subtle text-warning-emphasis'
          }">${escapeHtml(stageLabel(a.workflow_stage || 'post-analytic'))}</span>
        </td>
        <td>
          <span class="badge bg-light text-dark border">${a.result_count} ${t('testsCount')}</span>
          ${a.abnormal_count > 0 ? `<span class="badge bg-danger-subtle text-danger ms-1">${a.abnormal_count} ${t('outsideCount')}</span>` : ''}
        </td>
        <td>
          ${a.attachment_count > 0 ? `<span class="badge bg-info-subtle text-info"><i class="bi bi-paperclip"></i> ${a.attachment_count}</span>` : `<span class="text-muted small">${t('none')}</span>`}
        </td>
        <td class="text-end text-nowrap">
          <a href="#analysis/${a.id}" class="btn btn-sm btn-outline-primary" title="View Details"><i class="bi bi-eye"></i></a>
          <button class="btn btn-sm btn-outline-secondary btn-edit-analysis" data-id="${a.id}" title="Edit"><i class="bi bi-pencil"></i></button>
          <button class="btn btn-sm btn-outline-danger btn-del-analysis" data-id="${a.id}" title="Delete"><i class="bi bi-trash"></i></button>
        </td>
      </tr>`
      )
      .join('');

    tbody.querySelectorAll('.btn-edit-analysis').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = rows.find((r) => r.id === Number(btn.dataset.id));
        if (item) openAnalysisModal(item, loadRows);
      });
    });

    tbody.querySelectorAll('.btn-del-analysis').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!(await confirmDelete(t('confirmDeleteAnalysis')))) return;
        await api.del(`/api/analyses/${btn.dataset.id}`);
        showToast(t('analysisDeleted'));
        await loadRows();
      });
    });
  }

  document.getElementById('analysesNewBtn').addEventListener('click', () => openAnalysisModal(null, loadRows));
  ['filterSearch', 'filterFrom', 'filterTo'].forEach((id) => {
    document.getElementById(id).addEventListener('input', loadRows);
  });
  document.getElementById('btnClearFilters').addEventListener('click', () => {
    document.getElementById('filterSearch').value = '';
    document.getElementById('filterFrom').value = '';
    document.getElementById('filterTo').value = '';
    loadRows();
  });

  container.querySelectorAll('.sortable').forEach((th) => {
    th.addEventListener('click', () => {
      const key = th.dataset.sort;
      currentSort = {
        key,
        dir: currentSort.key === key && currentSort.dir === 'desc' ? 'asc' : 'desc'
      };
      loadRows();
    });
  });

  await loadRows();
}
