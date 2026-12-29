import { api } from '../api.js';
import { escapeHtml, formatDate, statusBadgeHtml, showToast, confirmDelete } from '../state.js';
import { t } from '../i18n.js';

export async function renderAnalysisDetail(container, analysisId, { openAnalysisModal, openResultModal }) {
  const analysis = await api.get(`/api/analyses/${analysisId}`);

  function renderDelta(prev) {
    if (!prev) return `<span class="text-muted small">${t('firstRecord')}</span>`;
    const sign = prev.delta > 0 ? '+' : '';
    const icon =
      prev.delta > 0
        ? '<i class="bi bi-arrow-up-short text-danger"></i>'
        : prev.delta < 0
        ? '<i class="bi bi-arrow-down-short text-primary"></i>'
        : '<i class="bi bi-dash text-muted"></i>';
    return `
      <div class="tabular-nums small">
        ${icon} <strong>${sign}${prev.delta}</strong> ${escapeHtml(prev.unit)}
        <div class="text-muted" style="font-size: 0.72rem;">${prev.value} (${formatDate(prev.date)})</div>
      </div>
    `;
  }

  container.innerHTML = `
    <div class="mb-3 no-print">
      <a href="#analyses" class="text-decoration-none small"><i class="bi bi-arrow-left me-1"></i>${t('backToAnalyses')}</a>
    </div>

    <!-- Header Card -->
    <div class="card p-4 mb-4">
      <div class="d-flex flex-wrap justify-content-between align-items-start gap-3">
        <div>
          <div class="d-flex align-items-center gap-2 mb-1">
            <h2 class="h4 fw-bold mb-0">${escapeHtml(analysis.title)}</h2>
          </div>
          <div class="text-muted small d-flex flex-wrap gap-3 mt-1">
            <span><i class="bi bi-building me-1"></i>${escapeHtml(analysis.laboratory_name)}</span>
            <span><i class="bi bi-calendar3 ms-1 me-1"></i>${formatDate(analysis.analysis_date)}</span>
            <span><i class="bi bi-person me-1"></i>${escapeHtml(analysis.user_name)}</span>
          </div>
          ${analysis.summary_notes ? `<p class="mt-3 mb-0 text-secondary">${escapeHtml(analysis.summary_notes)}</p>` : ''}
        </div>
        <div class="d-flex flex-wrap gap-2 no-print">
          <button id="btnPrintDetail" class="btn btn-outline-secondary btn-sm"><i class="bi bi-printer me-1"></i>${t('print')}</button>
          <button id="btnEditThisAnalysis" class="btn btn-outline-primary btn-sm"><i class="bi bi-pencil me-1"></i>${t('editInfo')}</button>
          <button id="btnAddResult" class="btn btn-primary btn-sm"><i class="bi bi-plus-lg me-1"></i>${t('addParamResult')}</button>
        </div>
      </div>

      <!-- Patient Tracking Code & Lab Stage Bar -->
      <div class="mt-3 pt-3 border-top d-flex flex-wrap justify-content-between align-items-center gap-3">
        <div class="d-flex align-items-center gap-3">
          <div class="p-2 bg-light rounded border text-center" style="min-width: 140px;">
            <div class="text-muted" style="font-size: 0.7rem;">${t('patientCodeLabel')}</div>
            <div class="fw-bold text-primary tabular-nums">${escapeHtml(analysis.tracking_code || 'N/A')}</div>
          </div>
          <div>
            <div class="small fw-semibold">${t('patientPortalTitle')}</div>
            <a href="#track?code=${encodeURIComponent(analysis.tracking_code || '')}" class="small text-decoration-none">
              <i class="bi bi-qr-code-scan me-1"></i>${t('openInTracker')}
            </a>
          </div>
        </div>
        <div class="d-flex align-items-center gap-2 no-print">
          <label for="detailStageSelect" class="small text-muted mb-0">${t('labStageLabel')}</label>
          <select id="detailStageSelect" class="form-select form-select-sm" style="width: auto;">
            <option value="pre-analytic" ${analysis.workflow_stage === 'pre-analytic' ? 'selected' : ''}>1. ${t('stage_pre_analytic')}</option>
            <option value="analytic" ${analysis.workflow_stage === 'analytic' ? 'selected' : ''}>2. ${t('stage_analytic')}</option>
            <option value="post-analytic" ${analysis.workflow_stage === 'post-analytic' ? 'selected' : ''}>3. ${t('stage_post_analytic')}</option>
          </select>
          <button id="btnUpdateStage" class="btn btn-outline-primary btn-sm">${t('updateStage')}</button>
        </div>
      </div>
    </div>

    <!-- Results Table -->
    <div class="card mb-4">
      <div class="card-header bg-white py-3 d-flex justify-content-between align-items-center">
        <h3 class="h6 fw-bold mb-0">${t('measuredParamsTitle')}</h3>
        <span class="small text-muted">${t('originalRangesNote')}</span>
      </div>
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0">
          <thead>
            <tr>
              <th>${t('parameter')}</th>
              <th>${t('colMeasuredValue')}</th>
              <th>${t('colRefRange')}</th>
              <th>${t('status')}</th>
              <th>${t('colPrevComparison')}</th>
              <th>${t('notes')}</th>
              <th class="text-end no-print">${t('actions')}</th>
            </tr>
          </thead>
          <tbody>
            ${
              analysis.results.length
                ? analysis.results
                    .map(
                      (r) => `
                <tr>
                  <td>
                    <a href="#history?param=${r.parameter_id}" class="fw-semibold text-decoration-none">${escapeHtml(r.parameter_name)}</a>
                    <div class="small text-muted">${escapeHtml(r.category)}</div>
                  </td>
                  <td class="fw-bold tabular-nums fs-6">${r.measured_value} <span class="text-muted fw-normal small">${escapeHtml(r.unit)}</span></td>
                  <td class="tabular-nums small">${r.ref_min} – ${r.ref_max} ${escapeHtml(r.unit)}</td>
                  <td>${statusBadgeHtml(r.status)}</td>
                  <td>${renderDelta(r.previous)}</td>
                  <td class="small text-muted">${escapeHtml(r.notes || '—')}</td>
                  <td class="text-end text-nowrap no-print">
                    <button class="btn btn-sm btn-light btn-edit-result" data-id="${r.id}" title="${t('edit')}"><i class="bi bi-pencil"></i></button>
                    <button class="btn btn-sm btn-light text-danger btn-del-result" data-id="${r.id}" title="${t('delete')}"><i class="bi bi-trash"></i></button>
                  </td>
                </tr>`
                    )
                    .join('')
                : `<tr><td colspan="7" class="text-center py-4 text-muted">${t('noResultsYet')}</td></tr>`
            }
          </tbody>
        </table>
      </div>
    </div>

    <!-- Attachments & Notes -->
    <div class="row g-3">
      <div class="col-lg-6">
        <div class="card h-100 p-3">
          <div class="d-flex justify-content-between align-items-center mb-3">
            <h3 class="h6 fw-bold mb-0"><i class="bi bi-paperclip me-1"></i>${t('attachedDocsTitle')}</h3>
          </div>
          <form id="uploadAttachmentForm" class="d-flex gap-2 mb-3 no-print">
            <input type="file" id="attachmentFileInput" class="form-control form-control-sm" accept=".pdf,.png,.jpg,.jpeg,.webp" required />
            <button type="submit" class="btn btn-outline-primary btn-sm text-nowrap">${t('upload')}</button>
          </form>
          <div class="list-group list-group-flush">
            ${
              analysis.attachments.length
                ? analysis.attachments
                    .map(
                      (att) => `
                <div class="list-group-item px-0 d-flex justify-content-between align-items-center">
                  <div>
                    <div class="fw-medium small">${escapeHtml(att.original_name)}</div>
                    <div class="text-muted" style="font-size: 0.75rem;">${Math.round(att.size_bytes / 1024)} KB &middot; ${escapeHtml(att.mime_type)}</div>
                  </div>
                  <div class="d-flex gap-1 no-print">
                    <button class="btn btn-sm btn-light btn-preview-att" data-id="${att.id}" data-name="${escapeHtml(att.original_name)}" data-mime="${escapeHtml(att.mime_type)}"><i class="bi bi-eye"></i></button>
                    <button class="btn btn-sm btn-light text-danger btn-del-att" data-id="${att.id}"><i class="bi bi-trash"></i></button>
                  </div>
                </div>`
                    )
                    .join('')
                : `<div class="text-muted small">${t('noAttachments')}</div>`
            }
          </div>
        </div>
      </div>

      <div class="col-lg-6">
        <div class="card h-100 p-3">
          <h3 class="h6 fw-bold mb-3"><i class="bi bi-journal-text me-1"></i>${t('notesObsTitle')}</h3>
          <form id="addNoteForm" class="d-flex gap-2 mb-3 no-print">
            <input type="text" id="newNoteInput" class="form-control form-control-sm" placeholder="${t('addNotePlaceholder')}" required />
            <button type="submit" class="btn btn-outline-primary btn-sm">${t('add')}</button>
          </form>
          <div class="list-group list-group-flush">
            ${
              analysis.notes.length
                ? analysis.notes
                    .map(
                      (n) => `
                <div class="list-group-item px-0 d-flex justify-content-between align-items-start">
                  <div>
                    <div class="small">${escapeHtml(n.content)}</div>
                    <div class="text-muted" style="font-size: 0.72rem;">${escapeHtml(n.author_label)} &middot; ${escapeHtml(n.created_at)}</div>
                  </div>
                  <button class="btn btn-sm btn-link text-danger p-0 btn-del-note no-print" data-id="${n.id}"><i class="bi bi-x-lg"></i></button>
                </div>`
                    )
                    .join('')
                : `<div class="text-muted small">${t('noNotes')}</div>`
            }
          </div>
        </div>
      </div>
    </div>
  `;

  const reload = () => renderAnalysisDetail(container, analysisId, { openAnalysisModal, openResultModal });

  document.getElementById('btnPrintDetail').addEventListener('click', () => window.print());
  document.getElementById('btnUpdateStage').addEventListener('click', async () => {
    const stage = document.getElementById('detailStageSelect').value;
    await fetch(`/api/analyses/${analysis.id}/stage`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stage })
    });
    showToast(`Workflow stage updated to ${stage}`);
    reload();
  });
  document.getElementById('btnEditThisAnalysis').addEventListener('click', () => openAnalysisModal(analysis, reload));
  document.getElementById('btnAddResult').addEventListener('click', () =>
    openResultModal({ analysisId: analysis.id, laboratoryId: analysis.laboratory_id, analysisDate: analysis.analysis_date }, reload)
  );

  container.querySelectorAll('.btn-edit-result').forEach((btn) => {
    btn.addEventListener('click', () => {
      const item = analysis.results.find((r) => r.id === Number(btn.dataset.id));
      if (item) {
        openResultModal(
          { analysisId: analysis.id, laboratoryId: analysis.laboratory_id, analysisDate: analysis.analysis_date, existing: item },
          reload
        );
      }
    });
  });

  container.querySelectorAll('.btn-del-result').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!(await confirmDelete(t('confirmDeleteResult')))) return;
      await api.del(`/api/results/${btn.dataset.id}`);
      showToast('Result removed');
      reload();
    });
  });

  document.getElementById('uploadAttachmentForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('attachmentFileInput');
    if (!input.files.length) return;
    const fd = new FormData();
    fd.append('file', input.files[0]);
    try {
      await api.upload(`/api/analyses/${analysis.id}/attachments`, fd);
      showToast('Document uploaded');
      reload();
    } catch (err) {
      showToast(err.message, 'danger');
    }
  });

  container.querySelectorAll('.btn-preview-att').forEach((btn) => {
    btn.addEventListener('click', () => {
      const url = `/api/attachments/${btn.dataset.id}/file`;
      const mime = btn.dataset.mime;
      document.getElementById('attachmentPreviewTitle').textContent = btn.dataset.name;
      const body = document.getElementById('attachmentPreviewBody');
      if (mime === 'application/pdf') {
        body.innerHTML = `<iframe src="${url}" style="width:100%;height:70vh;border:none;"></iframe>`;
      } else {
        body.innerHTML = `<img src="${url}" class="img-fluid rounded" alt="${escapeHtml(btn.dataset.name)}" />`;
      }
      new bootstrap.Modal(document.getElementById('attachmentPreviewModal')).show();
    });
  });

  container.querySelectorAll('.btn-del-att').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!(await confirmDelete(t('confirmDeleteAttachment')))) return;
      await api.del(`/api/attachments/${btn.dataset.id}`);
      showToast('Attachment deleted');
      reload();
    });
  });

  document.getElementById('addNoteForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const content = document.getElementById('newNoteInput').value.trim();
    if (!content) return;
    await api.post(`/api/analyses/${analysis.id}/notes`, { content });
    showToast('Note added');
    reload();
  });

  container.querySelectorAll('.btn-del-note').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api.del(`/api/notes/${btn.dataset.id}`);
      showToast('Note deleted');
      reload();
    });
  });
}
