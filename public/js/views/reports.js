import { api } from '../api.js';
import { state, escapeHtml, formatDate, statusBadgeHtml } from '../state.js';
import { renderHistoryLineChart } from '../charts.js';
import { t } from '../i18n.js';

export async function renderReports(container) {
  container.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2 no-print">
      <div>
        <h2 class="h4 fw-bold mb-1">${t('reportsTitle')}</h2>
        <p class="text-muted small mb-0">${t('reportsSubtitle')}</p>
      </div>
      <div class="d-flex gap-2">
        <button id="btnPrintReport" class="btn btn-primary btn-sm"><i class="bi bi-printer me-1"></i>${t('printPdf')}</button>
      </div>
    </div>

    <div class="card p-3 mb-4 no-print">
      <div class="row g-2 align-items-end">
        <div class="col-md-3">
          <label class="form-label small text-muted mb-1">${t('from')}</label>
          <input type="date" id="repFrom" class="form-control form-control-sm" />
        </div>
        <div class="col-md-3">
          <label class="form-label small text-muted mb-1">${t('to')}</label>
          <input type="date" id="repTo" class="form-control form-control-sm" />
        </div>
        <div class="col-md-4">
          <label class="form-label small text-muted mb-1">${t('chartParam')}</label>
          <select id="repParamSelect" class="form-select form-select-sm">
            ${state.parameters.map((p) => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('')}
          </select>
        </div>
        <div class="col-md-2 d-grid">
          <button id="repGenerateBtn" class="btn btn-primary btn-sm">${t('generate')}</button>
        </div>
      </div>
    </div>

    <div id="reportSheet"></div>
  `;

  let latestReport = null;

  async function loadReport() {
    const from = document.getElementById('repFrom').value;
    const to = document.getElementById('repTo').value;
    const paramId = document.getElementById('repParamSelect').value;

    const qs = new URLSearchParams({ userId: state.userId });
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);

    const histQs = new URLSearchParams({ userId: state.userId, parameterId: paramId });
    if (from) histQs.set('from', from);
    if (to) histQs.set('to', to);

    const [report, history] = await Promise.all([
      api.get(`/api/reports/summary?${qs.toString()}`),
      api.get(`/api/history?${histQs.toString()}`)
    ]);
    latestReport = report;

    const sheet = document.getElementById('reportSheet');
    sheet.innerHTML = `
      <div class="card p-4 mb-4">
        <div class="d-flex flex-wrap justify-content-between align-items-start border-bottom pb-3 mb-3">
          <div>
            <h3 class="h5 fw-bold mb-1">${t('reportHeader')}</h3>
            <div class="small text-muted">
              ${t('profileLabel')} <strong>${escapeHtml(report.user?.full_name || 'N/A')}</strong> &middot;
              ${t('sexLabel')}: ${escapeHtml(report.user?.sex || 'N/A')} &middot;
              DOB: ${escapeHtml(report.user?.birth_date || 'N/A')}
            </div>
          </div>
          <div class="text-end small text-muted">
            <div>${t('generatedLabel')} ${new Date(report.generatedAt).toLocaleString()}</div>
            <div>${t('kpiTotalAnalyses')}: <strong>${report.stats.totalAnalyses}</strong> &middot; ${t('colResults')}: <strong>${report.stats.totalResults}</strong></div>
          </div>
        </div>

        <div class="row g-3 mb-4 text-center">
          <div class="col-4">
            <div class="p-2 rounded bg-light border">
              <div class="small text-muted">${t('statusNormal')}</div>
              <div class="fs-4 fw-bold text-success tabular-nums">${report.stats.normalCount}</div>
            </div>
          </div>
          <div class="col-4">
            <div class="p-2 rounded bg-light border">
              <div class="small text-muted">${t('statusLow')}</div>
              <div class="fs-4 fw-bold text-warning tabular-nums">${report.stats.lowCount}</div>
            </div>
          </div>
          <div class="col-4">
            <div class="p-2 rounded bg-light border">
              <div class="small text-muted">${t('statusHigh')}</div>
              <div class="fs-4 fw-bold text-danger tabular-nums">${report.stats.highCount}</div>
            </div>
          </div>
        </div>

        <h4 class="h6 fw-bold mb-2">${t('evolutionTitle')}: ${escapeHtml(history.parameter.name)}</h4>
        <div class="chart-box mb-4">
          <canvas id="reportHistoryChart"></canvas>
        </div>

        <h4 class="h6 fw-bold mb-3">${t('detailedAnalyses')}</h4>
        ${
          report.analyses.length
            ? report.analyses
                .map(
                  (a) => `
          <div class="mb-4">
            <div class="d-flex justify-content-between align-items-center bg-light px-3 py-2 rounded border mb-2">
              <strong>${escapeHtml(a.title)}</strong>
              <span class="small text-muted">${escapeHtml(a.laboratory_name)} &middot; ${formatDate(a.analysis_date)}</span>
            </div>
            <div class="table-responsive">
              <table class="table table-sm table-bordered align-middle mb-0">
                <thead>
                  <tr>
                    <th>Parameter</th>
                    <th>Value</th>
                    <th>Original Lab Range</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${
                    a.results.length
                      ? a.results
                          .map(
                            (r) => `
                    <tr>
                      <td>${escapeHtml(r.parameter_name)}</td>
                      <td class="fw-bold tabular-nums">${r.measured_value} ${escapeHtml(r.unit)}</td>
                      <td class="tabular-nums small">${r.ref_min} – ${r.ref_max} ${escapeHtml(r.unit)}</td>
                      <td>${statusBadgeHtml(r.status)}</td>
                    </tr>`
                          )
                          .join('')
                      : `<tr><td colspan="4" class="text-muted small text-center">No results recorded</td></tr>`
                  }
                </tbody>
              </table>
            </div>
          </div>`
                )
                .join('')
            : `<p class="text-muted">No analyses in the selected period.</p>`
        }

        <div class="alert alert-light border mt-4 mb-0 small text-muted">
          <i class="bi bi-info-circle me-1"></i>${escapeHtml(report.disclaimer)}
        </div>
      </div>
    `;

    renderHistoryLineChart(document.getElementById('reportHistoryChart'), history.points, history.parameter);
  }

  document.getElementById('repGenerateBtn').addEventListener('click', loadReport);
  document.getElementById('repParamSelect').addEventListener('change', loadReport);
  document.getElementById('btnPrintReport').addEventListener('click', () => window.print());

  await loadReport();
}
