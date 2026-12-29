import { api } from '../api.js';
import { state, escapeHtml, formatDate, statusBadgeHtml } from '../state.js';
import { renderStatusDonutChart, renderCategoryBarChart } from '../charts.js';
import { t } from '../i18n.js';

export async function renderDashboard(container, { openAnalysisModal }) {
  const data = await api.get('/api/dashboard');
  const { kpis, recentAnalyses, attentionResults, categoryBreakdown } = data;

  container.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
      <div>
        <h2 class="h4 fw-bold mb-1">${t('dashTitle')}</h2>
        <p class="text-muted small mb-0">${t('dashSubtitle')}</p>
      </div>
      <div class="d-flex gap-2">
        <a href="#history" class="btn btn-outline-primary btn-sm"><i class="bi bi-graph-up me-1"></i>${t('exploreTrends')}</a>
        <button id="dashNewAnalysisBtn" class="btn btn-primary btn-sm"><i class="bi bi-plus-lg me-1"></i>${t('addAnalysis')}</button>
      </div>
    </div>

    <!-- KPI Cards -->
    <div class="row g-3 mb-4">
      <div class="col-sm-6 col-xl-3">
        <div class="card kpi-card h-100 p-3">
          <div class="d-flex justify-content-between align-items-start">
            <div>
              <div class="text-muted small fw-medium">${t('kpiTotalAnalyses')}</div>
              <div class="fs-2 fw-bold tabular-nums mt-1">${kpis.totalAnalyses}</div>
            </div>
            <div class="kpi-icon bg-primary-subtle text-primary"><i class="bi bi-clipboard2-pulse"></i></div>
          </div>
          <div class="small text-muted mt-2">${kpis.totalResults} ${t('kpiTotalParams')}</div>
        </div>
      </div>

      <div class="col-sm-6 col-xl-3">
        <div class="card kpi-card h-100 p-3">
          <div class="d-flex justify-content-between align-items-start">
            <div>
              <div class="text-muted small fw-medium">${t('kpiLatestDate')}</div>
              <div class="fs-4 fw-bold mt-2">${kpis.latestAnalysisDate ? formatDate(kpis.latestAnalysisDate) : '—'}</div>
            </div>
            <div class="kpi-icon bg-info-subtle text-info"><i class="bi bi-calendar-check"></i></div>
          </div>
          <div class="small text-muted mt-2">${t('kpiLatestSub')}</div>
        </div>
      </div>

      <div class="col-sm-6 col-xl-3">
        <div class="card kpi-card h-100 p-3">
          <div class="d-flex justify-content-between align-items-start">
            <div>
              <div class="text-muted small fw-medium">${t('kpiNormal')}</div>
              <div class="fs-2 fw-bold text-success tabular-nums mt-1">${kpis.normalCount}</div>
            </div>
            <div class="kpi-icon bg-success-subtle text-success"><i class="bi bi-check-circle"></i></div>
          </div>
          <div class="small text-muted mt-2">${t('kpiNormalSub')}</div>
        </div>
      </div>

      <div class="col-sm-6 col-xl-3">
        <div class="card kpi-card h-100 p-3">
          <div class="d-flex justify-content-between align-items-start">
            <div>
              <div class="text-muted small fw-medium">${t('kpiAbnormal')}</div>
              <div class="fs-2 fw-bold text-danger tabular-nums mt-1">${kpis.abnormalCount}</div>
            </div>
            <div class="kpi-icon bg-danger-subtle text-danger"><i class="bi bi-exclamation-circle"></i></div>
          </div>
          <div class="small text-muted mt-2">${kpis.lowCount} ${t('kpiLow')} &middot; ${kpis.highCount} ${t('kpiHigh')}</div>
        </div>
      </div>
    </div>

    <!-- Charts Row -->
    <div class="row g-3 mb-4">
      <div class="col-lg-5">
        <div class="card h-100 p-3">
          <h3 class="h6 fw-bold mb-3">${t('chartDistTitle')}</h3>
          <div class="chart-box">
            <canvas id="dashStatusChart"></canvas>
          </div>
        </div>
      </div>
      <div class="col-lg-7">
        <div class="card h-100 p-3">
          <h3 class="h6 fw-bold mb-3">${t('chartCatTitle')}</h3>
          <div class="chart-box">
            <canvas id="dashCategoryChart"></canvas>
          </div>
        </div>
      </div>
    </div>

    <!-- Attention & Recent Analyses -->
    <div class="row g-3">
      <div class="col-lg-7">
        <div class="card h-100">
          <div class="card-header bg-white d-flex justify-content-between align-items-center py-3">
            <h3 class="h6 fw-bold mb-0"><i class="bi bi-activity text-danger me-2"></i>${t('attentionTitle')}</h3>
            <span class="small text-muted">${t('attentionHint')}</span>
          </div>
          <div class="table-responsive">
            <table class="table table-hover align-middle mb-0">
              <thead>
                <tr>
                  <th>${t('parameter')}</th>
                  <th>${t('value')}</th>
                  <th>${t('labRange')}</th>
                  <th>${t('status')}</th>
                  <th>${t('date')}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${
                  attentionResults.length
                    ? attentionResults
                        .map(
                          (r) => `
                  <tr>
                    <td>
                      <div class="fw-semibold">${escapeHtml(r.parameter_name)}</div>
                      <div class="small text-muted">${escapeHtml(r.laboratory_name)}</div>
                    </td>
                    <td class="fw-bold tabular-nums">${r.measured_value} <span class="text-muted fw-normal">${escapeHtml(r.unit)}</span></td>
                    <td class="small text-muted tabular-nums">${r.ref_min} – ${r.ref_max} ${escapeHtml(r.unit)}</td>
                    <td>${statusBadgeHtml(r.status)}</td>
                    <td class="small">${formatDate(r.measured_at)}</td>
                    <td class="text-end">
                      <a href="#history?param=${r.parameter_id}" class="btn btn-sm btn-light" title="${t('exploreTrends')}"><i class="bi bi-graph-up"></i></a>
                      <a href="#analysis/${r.analysis_id}" class="btn btn-sm btn-light"><i class="bi bi-arrow-right"></i></a>
                    </td>
                  </tr>`
                        )
                        .join('')
                    : `<tr><td colspan="6" class="text-center py-4 text-muted">${t('noAbnormal')}</td></tr>`
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="col-lg-5">
        <div class="card h-100">
          <div class="card-header bg-white d-flex justify-content-between align-items-center py-3">
            <h3 class="h6 fw-bold mb-0"><i class="bi bi-clock-history text-primary me-2"></i>${t('recentTitle')}</h3>
            <a href="#analyses" class="small text-decoration-none">${t('viewAll')}</a>
          </div>
          <div class="list-group list-group-flush">
            ${
              recentAnalyses.length
                ? recentAnalyses
                    .map(
                      (a) => `
              <a href="#analysis/${a.id}" class="list-group-item list-group-item-action py-3">
                <div class="d-flex justify-content-between align-items-start">
                  <div>
                    <div class="fw-semibold text-dark">${escapeHtml(a.title)}</div>
                    <div class="small text-muted">${escapeHtml(a.laboratory_name)} &middot; ${formatDate(a.analysis_date)}</div>
                  </div>
                  <div class="text-end">
                    <span class="badge bg-light text-dark border">${a.result_count} ${t('testsCount')}</span>
                    ${
                      a.abnormal_count > 0
                        ? `<div class="small text-danger fw-semibold mt-1">${a.abnormal_count} ${t('outsideCount')}</div>`
                        : `<div class="small text-success mt-1">${t('allNormal')}</div>`
                    }
                  </div>
                </div>
              </a>`
                    )
                    .join('')
                : `<div class="p-4 text-center text-muted">${t('noAnalyses')}</div>`
            }
          </div>
        </div>
      </div>
    </div>
  `;

  document.getElementById('dashNewAnalysisBtn')?.addEventListener('click', () => openAnalysisModal());
  renderStatusDonutChart(document.getElementById('dashStatusChart'), kpis);
  renderCategoryBarChart(document.getElementById('dashCategoryChart'), categoryBreakdown);
}
