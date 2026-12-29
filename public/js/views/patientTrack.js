import { api } from '../api.js';
import { escapeHtml, formatDate, statusBadgeHtml } from '../state.js';
import { t, stageLabel } from '../i18n.js';

function stageIcon(key, state) {
  if (state === 'completed') return 'bi-check-lg';
  if (key === 'pre-analytic') return 'bi-upc-scan';
  if (key === 'analytic') return 'bi-cpu';
  return 'bi-file-earmark-check';
}

export async function renderPatientTrack(container, initialCode = '') {
  container.innerHTML = `
    <div class="mx-auto" style="max-width: 920px;">
      <div class="text-center mb-4 no-print">
        <span class="badge bg-primary-subtle text-primary mb-2 px-3 py-2 rounded-pill">
          <i class="bi bi-qr-code-scan me-1"></i>${t('trackBadge')}
        </span>
        <h2 class="h3 fw-bold mb-1">${t('trackTitle')}</h2>
        <p class="text-muted mb-0">${t('trackSubtitle')}</p>
      </div>

      <!-- Enter Registration Code Card -->
      <div class="card p-4 mb-4 no-print">
        <form id="trackCodeForm" class="row g-2 align-items-center">
          <div class="col-md-9">
            <label for="trackCodeInput" class="visually-hidden">${t('regCodeLabel')}</label>
            <div class="input-group input-group-lg">
              <span class="input-group-text bg-white"><i class="bi bi-upc-scan text-primary"></i></span>
              <input type="text" id="trackCodeInput" class="form-control text-uppercase fw-semibold" placeholder="${t('trackPlaceholder')}" value="${escapeHtml(initialCode)}" required />
            </div>
          </div>
          <div class="col-md-3 d-grid">
            <button type="submit" class="btn btn-primary btn-lg"><i class="bi bi-search me-1"></i>${t('trackBtn')}</button>
          </div>
        </form>
      </div>

      <!-- Result Container -->
      <div id="trackResultArea"></div>
    </div>
  `;

  const resultArea = document.getElementById('trackResultArea');
  const codeInput = document.getElementById('trackCodeInput');

  async function lookupCode(code) {
    const clean = String(code || '').trim().toUpperCase();
    if (!clean) return;
    codeInput.value = clean;
    resultArea.innerHTML = `<div class="text-center py-4 text-muted"><div class="spinner-border text-primary"></div></div>`;

    try {
      const data = await api.get(`/api/track/${encodeURIComponent(clean)}`);
      const isComplete = data.workflow_stage === 'post-analytic';

      resultArea.innerHTML = `
        <div class="card p-4 mb-4">
          <div class="d-flex flex-wrap justify-content-between align-items-start gap-3 pb-3 mb-4 border-bottom">
            <div>
              <div class="small text-muted">${t('regCodeLabel')} <strong class="text-dark">${escapeHtml(data.tracking_code)}</strong></div>
              <h3 class="h5 fw-bold mb-1 mt-1">${escapeHtml(data.title)}</h3>
              <div class="small text-muted">
                <i class="bi bi-building me-1"></i>${escapeHtml(data.laboratory.name)} &middot;
                <i class="bi bi-calendar3 ms-2 me-1"></i>${formatDate(data.analysis_date)}
              </div>
            </div>
            <div class="text-end">
              <div class="small text-muted mb-1">${t('currentPhaseLabel')}</div>
              <span class="badge fs-6 ${isComplete
          ? 'bg-success-subtle text-success border border-success-subtle'
          : data.workflow_stage === 'analytic'
            ? 'bg-primary-subtle text-primary border border-primary-subtle'
            : 'bg-warning-subtle text-warning-emphasis border border-warning-subtle'
        }">${escapeHtml(stageLabel(data.workflow_stage))}</span>
            </div>
          </div>

          <!-- 3-Stage Stepper -->
          <div class="track-stepper mb-4">
            ${data.stages
          .map(
            (st, idx) => `
              <div class="track-step track-step-${escapeHtml(st.state)}">
                <div class="track-step-circle">
                  <i class="bi ${stageIcon(st.key, st.state)}"></i>
                </div>
                <div class="track-step-content">
                  <div class="fw-bold">${idx + 1}. ${escapeHtml(stageLabel(st.key))}</div>
                  <div class="small text-muted">${escapeHtml(st.subtitle)}</div>
                  <div class="small mt-1">${escapeHtml(st.description)}</div>
                  ${st.occurred_at
                ? `<div class="small text-primary mt-1 fw-medium"><i class="bi bi-clock me-1"></i>${escapeHtml(st.occurred_at)}</div>`
                : `<div class="small text-muted mt-1">${t('pendingLabel')}</div>`
              }
                </div>
              </div>`
          )
          .join('')}
          </div>

          ${isComplete
          ? `<div class="alert alert-success d-flex flex-wrap justify-content-between align-items-center gap-2 mb-0 no-print">
                  <div><i class="bi bi-check-circle-fill me-2"></i>${escapeHtml(t('resultsValidatedBanner'))}</div>
                  <div class="d-flex flex-wrap gap-2">
                    <button type="button" id="btnTogglePatientReport" class="btn btn-success btn-sm">
                      <i class="bi bi-file-earmark-medical me-1"></i>${t('viewReportBtn')}
                    </button>
                    <button type="button" id="btnDownloadPdfReport" class="btn btn-outline-success btn-sm bg-white">
                      <i class="bi bi-download me-1"></i>${t('downloadPdfBtn')}
                    </button>
                  </div>
                </div>`
          : `<div class="alert alert-light border mb-0 small text-muted">
                  <i class="bi bi-hourglass-split me-1"></i>${escapeHtml(t('inProgressBanner'))}
                </div>`
        }
        </div>

        ${isComplete
          ? `<div id="patientReportCard" class="card p-4 mb-4 d-none">
                <div class="d-flex flex-wrap justify-content-between align-items-start border-bottom pb-3 mb-3">
                  <div>
                    <h4 class="h5 fw-bold mb-1">${escapeHtml(data.title)}</h4>
                    <div class="small text-muted">
                      ${data.patient_name ? `<strong>${escapeHtml(data.patient_name)}</strong> &middot; ` : ''}
                      ${escapeHtml(data.tracking_code)} &middot; ${formatDate(data.analysis_date)}
                    </div>
                  </div>
                  <div class="small text-muted text-end">
                    <strong>${escapeHtml(data.laboratory.name)}</strong><br/>
                    ${escapeHtml(data.laboratory.phone || '')}
                  </div>
                </div>

                <div class="table-responsive">
                  <table class="table table-hover align-middle mb-0">
                    <thead>
                      <tr>
                        <th>${t('parameter')}</th>
                        <th>${t('colMeasuredValue')}</th>
                        <th>${t('colRefRange')}</th>
                        <th>${t('status')}</th>
                        <th>${t('notes')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${data.results.length
            ? data.results
              .map(
                (r) => `
                          <tr>
                            <td>
                              <div class="fw-semibold">${escapeHtml(r.parameter_name)}</div>
                              <div class="small text-muted">${escapeHtml(r.category)}</div>
                            </td>
                            <td class="fw-bold tabular-nums">${r.measured_value} <span class="fw-normal text-muted">${escapeHtml(r.unit)}</span></td>
                            <td class="tabular-nums small">${r.ref_min} – ${r.ref_max} ${escapeHtml(r.unit)}</td>
                            <td>${statusBadgeHtml(r.status)}</td>
                            <td class="small text-muted">${escapeHtml(r.notes || '—')}</td>
                          </tr>`
              )
              .join('')
            : `<tr><td colspan="5" class="text-center py-3 text-muted">${t('noResultsYet')}</td></tr>`
          }
                    </tbody>
                  </table>
                </div>

                ${data.attachments?.length
            ? `<div class="mt-3 pt-3 border-top">
                        <div class="small fw-bold mb-2">${t('attachedDocsTitle')}</div>
                        <div class="d-flex flex-wrap gap-2">
                          ${data.attachments
              .map(
                (att) =>
                  `<a href="/api/attachments/${att.id}/file" download="${escapeHtml(att.original_name)}" class="btn btn-sm btn-outline-primary"><i class="bi bi-paperclip me-1"></i>${escapeHtml(att.original_name)}</a>`
              )
              .join('')}
                        </div>
                      </div>`
            : ''
          }
              </div>`
          : ''
        }

        <div class="card p-3 no-print">
          <div class="row g-3 align-items-center">
            <div class="col-md-7">
              <h4 class="h6 fw-bold mb-1">${t('stageActivityLog')}</h4>
              <ul class="list-unstyled mb-0 small">
                ${data.events
          .map(
            (ev) =>
              `<li class="py-1 border-bottom"><span class="badge bg-light text-dark border me-2">${escapeHtml(stageLabel(ev.stage))}</span>${escapeHtml(ev.note)} <span class="text-muted ms-1">(${escapeHtml(ev.occurred_at)})</span></li>`
          )
          .join('')}
              </ul>
            </div>
            <div class="col-md-5 border-start-md">
              <h4 class="h6 fw-bold mb-1">${t('labContact')}</h4>
              <div class="small text-muted">
                <div><strong>${escapeHtml(data.laboratory.name)}</strong></div>
                <div>${escapeHtml(data.laboratory.address || '—')}</div>
                <div><i class="bi bi-telephone me-1"></i>${escapeHtml(data.laboratory.phone || '—')}</div>
              </div>
            </div>
          </div>
        </div>
      `;

      if (isComplete) {
        const reportCard = document.getElementById('patientReportCard');
        const toggleBtn = document.getElementById('btnTogglePatientReport');

        toggleBtn?.addEventListener('click', () => {
          const isHidden = reportCard.classList.contains('d-none');
          reportCard.classList.toggle('d-none', !isHidden);
          toggleBtn.innerHTML = isHidden
            ? `<i class="bi bi-eye-slash me-1"></i>${t('hideReportBtn')}`
            : `<i class="bi bi-file-earmark-medical me-1"></i>${t('viewReportBtn')}`;
        });

        document.getElementById('btnDownloadPdfReport')?.addEventListener('click', () => {
          reportCard.classList.remove('d-none');
          window.print();
        });
      }
    } catch (err) {
      resultArea.innerHTML = `<div class="alert alert-warning"><i class="bi bi-exclamation-circle me-2"></i>${escapeHtml(err.message)}</div>`;
    }
  }

  document.getElementById('trackCodeForm').addEventListener('submit', (e) => {
    e.preventDefault();
    lookupCode(codeInput.value);
  });

  container.querySelectorAll('.demo-code-btn').forEach((btn) => {
    btn.addEventListener('click', () => lookupCode(btn.dataset.code));
  });

  if (initialCode) {
    await lookupCode(initialCode);
  }
}
