import { api } from '../api.js';
import { state, escapeHtml, showToast, confirmDelete } from '../state.js';
import { t } from '../i18n.js';

export async function renderReferenceRanges(container, { openRangeModal }) {
  container.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
      <div>
        <h2 class="h4 fw-bold mb-1">${t('rangesTitle')}</h2>
        <p class="text-muted small mb-0">${t('rangesSubtitle')}</p>
      </div>
      <button id="btnAddRange" class="btn btn-primary btn-sm"><i class="bi bi-plus-lg me-1"></i>${t('addRange')}</button>
    </div>

    <div class="card p-3 mb-3">
      <div class="row g-2 align-items-end">
        <div class="col-md-6">
          <label class="form-label small text-muted mb-1">${t('parameter')}</label>
          <select id="rrFilterParam" class="form-select form-select-sm">
            <option value="">${t('allParams')}</option>
            ${state.parameters.map((p) => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('')}
          </select>
        </div>
        <div class="col-md-6">
          <label class="form-label small text-muted mb-1">${t('sexLabel')}</label>
          <select id="rrFilterSex" class="form-select form-select-sm">
            <option value="">${t('anySex')}</option>
            <option value="F">${t('femaleSex')}</option>
            <option value="M">${t('maleSex')}</option>
          </select>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0">
          <thead>
            <tr>
              <th>${t('parameter')}</th>
              <th>${t('sexLabel')}</th>
              <th>${t('ageRange')}</th>
              <th>${t('conditionFactor')}</th>
              <th>${t('colRefRange')}</th>
              <th class="text-end">${t('actions')}</th>
            </tr>
          </thead>
          <tbody id="rrTableBody"></tbody>
        </table>
      </div>
    </div>
  `;

  async function loadRanges() {
    const qs = new URLSearchParams();
    const p = document.getElementById('rrFilterParam').value;
    const s = document.getElementById('rrFilterSex').value;
    if (p) qs.set('parameterId', p);
    if (s) qs.set('sex', s);

    const rows = await api.get(`/api/reference-ranges?${qs.toString()}`);
    const tbody = document.getElementById('rrTableBody');

    if (!rows.length) {
      tbody.innerHTML = `<tr><td colspan="6" class="text-center py-4 text-muted">${t('noRangesMatch')}</td></tr>`;
      return;
    }

    tbody.innerHTML = rows
      .map(
        (r) => `
      <tr>
        <td>
          <div class="fw-semibold">${escapeHtml(r.parameter_name)}</div>
          <div class="small text-muted">${escapeHtml(r.category)}</div>
        </td>
        <td><span class="badge bg-secondary-subtle text-secondary">${escapeHtml(r.sex)}</span></td>
        <td class="tabular-nums small">${r.age_min} – ${r.age_max} ${t('yrs')}</td>
        <td class="small">${escapeHtml(r.condition_label || 'Standard')}</td>
        <td class="fw-bold tabular-nums">${r.min_value} – ${r.max_value} <span class="fw-normal text-muted">${escapeHtml(r.unit)}</span></td>
        <td class="text-end text-nowrap">
          <button class="btn btn-sm btn-light btn-edit-range" data-id="${r.id}"><i class="bi bi-pencil"></i></button>
          <button class="btn btn-sm btn-light text-danger btn-del-range" data-id="${r.id}"><i class="bi bi-trash"></i></button>
        </td>
      </tr>`
      )
      .join('');

    tbody.querySelectorAll('.btn-edit-range').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = rows.find((x) => x.id === Number(btn.dataset.id));
        if (item) openRangeModal(item, loadRanges);
      });
    });

    tbody.querySelectorAll('.btn-del-range').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!(await confirmDelete(t('confirmDeleteRange')))) return;
        await api.del(`/api/reference-ranges/${btn.dataset.id}`);
        showToast('Reference range deleted');
        loadRanges();
      });
    });
  }

  document.getElementById('btnAddRange').addEventListener('click', () => openRangeModal(null, loadRanges));
  ['rrFilterParam', 'rrFilterSex'].forEach((id) => {
    document.getElementById(id).addEventListener('change', loadRanges);
  });

  await loadRanges();
}
