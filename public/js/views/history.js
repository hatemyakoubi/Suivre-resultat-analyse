import { api } from '../api.js';
import { state, escapeHtml, formatDate, statusBadgeHtml } from '../state.js';
import { renderHistoryLineChart } from '../charts.js';
import { t } from '../i18n.js';

export async function renderHistory(container, queryParamId = null) {
  const defaultParamId = queryParamId || state.parameters[0]?.id || 1;

  container.innerHTML = `
    <div class="d-flex flex-wrap justify-content-between align-items-center mb-4 gap-2">
      <div>
        <h2 class="h4 fw-bold mb-1">${t('historyTitle')}</h2>
        <p class="text-muted small mb-0">${t('historySubtitle')}</p>
      </div>
    </div>

    <div class="card p-3 mb-4">
      <div class="row g-3 align-items-end">
        <div class="col-md-4">
          <label for="histParamSelect" class="form-label small text-muted mb-1">${t('labParamLabel')}</label>
          <select id="histParamSelect" class="form-select form-select-sm">
            ${state.parameters
              .map(
                (p) =>
                  `<option value="${p.id}" ${Number(p.id) === Number(defaultParamId) ? 'selected' : ''}>${escapeHtml(p.name)} (${escapeHtml(p.default_unit)})</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="col-md-3">
          <label class="form-label small text-muted mb-1">${t('quickRange')}</label>
          <div class="btn-group btn-group-sm w-100" role="group">
            <button type="button" class="btn btn-outline-primary hist-preset" data-months="6">${t('months6')}</button>
            <button type="button" class="btn btn-outline-primary hist-preset" data-months="12">${t('months12')}</button>
            <button type="button" class="btn btn-outline-primary active hist-preset" data-months="all">${t('allTime')}</button>
          </div>
        </div>
        <div class="col-md-2">
          <label for="histFrom" class="form-label small text-muted mb-1">${t('from')}</label>
          <input type="date" id="histFrom" class="form-control form-control-sm" />
        </div>
        <div class="col-md-2">
          <label for="histTo" class="form-label small text-muted mb-1">${t('to')}</label>
          <input type="date" id="histTo" class="form-control form-control-sm" />
        </div>
        <div class="col-md-1 d-grid">
          <button id="histApplyBtn" class="btn btn-primary btn-sm">${t('apply')}</button>
        </div>
      </div>
    </div>

    <div id="histSummaryRow" class="row g-3 mb-4"></div>

    <div class="card p-3 mb-4">
      <h3 class="h6 fw-bold mb-3">${t('evolutionTitle')}</h3>
      <div class="chart-box-lg">
        <canvas id="historyLineChart"></canvas>
      </div>
    </div>

    <div class="card">
      <div class="card-header bg-white py-3">
        <h3 class="h6 fw-bold mb-0">${t('chronoTitle')}</h3>
      </div>
      <div class="table-responsive">
        <table class="table table-hover align-middle mb-0">
          <thead>
            <tr>
              <th>${t('date')}</th>
              <th>${t('colTitle')}</th>
              <th>${t('laboratory')}</th>
              <th>${t('colMeasuredValue')}</th>
              <th>${t('colRefRange')}</th>
              <th>${t('status')}</th>
            </tr>
          </thead>
          <tbody id="histTableBody"></tbody>
        </table>
      </div>
    </div>
  `;

  async function loadHistory() {
    const paramId = document.getElementById('histParamSelect').value;
    const from = document.getElementById('histFrom').value;
    const to = document.getElementById('histTo').value;
    const qs = new URLSearchParams({ userId: state.userId, parameterId: paramId });
    if (from) qs.set('from', from);
    if (to) qs.set('to', to);

    const data = await api.get(`/api/history?${qs.toString()}`);
    const summaryEl = document.getElementById('histSummaryRow');
    const tbody = document.getElementById('histTableBody');

    const trendBadge =
      data.trend === 'increasing'
        ? `<span class="badge bg-warning-subtle text-warning-emphasis"><i class="bi bi-graph-up-arrow me-1"></i>${t('trendIncreasing')}</span>`
        : data.trend === 'decreasing'
        ? `<span class="badge bg-info-subtle text-info-emphasis"><i class="bi bi-graph-down-arrow me-1"></i>${t('trendDecreasing')}</span>`
        : `<span class="badge bg-secondary-subtle text-secondary"><i class="bi bi-dash-lg me-1"></i>${t('trendStable')}</span>`;

    if (!data.points.length) {
      summaryEl.innerHTML = '';
      tbody.innerHTML = `<tr><td colspan="6" class="text-center py-4 text-muted">${t('noHistoryData')}</td></tr>`;
      renderHistoryLineChart(document.getElementById('historyLineChart'), [], data.parameter);
      return;
    }

    const sign = data.delta > 0 ? '+' : '';
    summaryEl.innerHTML = `
      <div class="col-sm-6 col-lg-3">
        <div class="card p-3 h-100">
          <div class="small text-muted">${t('observedTrend')}</div>
          <div class="mt-2 fs-5">${trendBadge}</div>
          <div class="small text-muted mt-1">${t('netChange')} <strong class="tabular-nums">${sign}${data.delta}</strong></div>
        </div>
      </div>
      <div class="col-sm-6 col-lg-3">
        <div class="card p-3 h-100">
          <div class="small text-muted">${t('avgValue')}</div>
          <div class="fs-3 fw-bold tabular-nums mt-1">${data.stats.avg}</div>
          <div class="small text-muted">${escapeHtml(data.points[0].unit)} (${data.stats.count} ${t('testsCount')})</div>
        </div>
      </div>
      <div class="col-sm-6 col-lg-3">
        <div class="card p-3 h-100">
          <div class="small text-muted">${t('minRecorded')}</div>
          <div class="fs-3 fw-bold tabular-nums mt-1">${data.stats.min}</div>
          <div class="small text-muted">${escapeHtml(data.points[0].unit)}</div>
        </div>
      </div>
      <div class="col-sm-6 col-lg-3">
        <div class="card p-3 h-100">
          <div class="small text-muted">${t('maxRecorded')}</div>
          <div class="fs-3 fw-bold tabular-nums mt-1">${data.stats.max}</div>
          <div class="small text-muted">${escapeHtml(data.points[0].unit)}</div>
        </div>
      </div>
    `;

    renderHistoryLineChart(document.getElementById('historyLineChart'), data.points, data.parameter);

    tbody.innerHTML = [...data.points]
      .reverse()
      .map(
        (p) => `
      <tr>
        <td class="fw-medium">${formatDate(p.measured_at)}</td>
        <td><a href="#analysis/${p.analysis_id}" class="text-decoration-none fw-semibold">${escapeHtml(p.analysis_title)}</a></td>
        <td>${escapeHtml(p.laboratory_name)}</td>
        <td class="fw-bold tabular-nums">${p.measured_value} <span class="fw-normal text-muted">${escapeHtml(p.unit)}</span></td>
        <td class="tabular-nums small">${p.ref_min} – ${p.ref_max} ${escapeHtml(p.unit)}</td>
        <td>${statusBadgeHtml(p.status)}</td>
      </tr>`
      )
      .join('');
  }

  document.getElementById('histParamSelect').addEventListener('change', loadHistory);
  document.getElementById('histApplyBtn').addEventListener('click', loadHistory);

  container.querySelectorAll('.hist-preset').forEach((btn) => {
    btn.addEventListener('click', () => {
      container.querySelectorAll('.hist-preset').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const months = btn.dataset.months;
      const fromEl = document.getElementById('histFrom');
      const toEl = document.getElementById('histTo');
      if (months === 'all') {
        fromEl.value = '';
        toEl.value = '';
      } else {
        const end = new Date();
        const start = new Date();
        start.setMonth(start.getMonth() - Number(months));
        fromEl.value = start.toISOString().slice(0, 10);
        toEl.value = end.toISOString().slice(0, 10);
      }
      loadHistory();
    });
  });

  await loadHistory();
}
