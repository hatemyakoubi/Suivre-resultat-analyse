import { t } from './i18n.js';

const chartRegistry = new WeakMap();

function destroyExisting(canvas) {
  const prev = chartRegistry.get(canvas);
  if (prev) {
    prev.destroy();
    chartRegistry.delete(canvas);
  }
}

export function renderStatusDonutChart(canvas, kpis) {
  if (!canvas) return;
  destroyExisting(canvas);
  const normal = kpis.normalCount || 0;
  const low = kpis.lowCount || 0;
  const high = kpis.highCount || 0;

  const chart = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: [t('statusNormal'), t('statusLow'), t('statusHigh')],
      datasets: [
        {
          data: [normal, low, high],
          backgroundColor: ['#10b981', '#f59e0b', '#ef4444'],
          borderWidth: 2,
          borderColor: '#ffffff'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '66%',
      plugins: {
        legend: { position: 'bottom' }
      }
    }
  });
  chartRegistry.set(canvas, chart);
  return chart;
}

export function renderCategoryBarChart(canvas, breakdown) {
  if (!canvas) return;
  destroyExisting(canvas);

  const chart = new Chart(canvas, {
    type: 'bar',
    data: {
      labels: breakdown.map((b) => b.category),
      datasets: [
        {
          label: t('statusNormal'),
          data: breakdown.map((b) => b.normal_count),
          backgroundColor: '#10b981',
          borderRadius: 4
        },
        {
          label: t('chartOutsideLabel'),
          data: breakdown.map((b) => b.abnormal_count),
          backgroundColor: '#ef4444',
          borderRadius: 4
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { stacked: true },
        y: { stacked: true, beginAtZero: true, ticks: { precision: 0 } }
      },
      plugins: {
        legend: { position: 'bottom' }
      }
    }
  });
  chartRegistry.set(canvas, chart);
  return chart;
}

export function renderHistoryLineChart(canvas, points, parameter) {
  if (!canvas) return;
  destroyExisting(canvas);

  const labels = points.map((p) => p.measured_at);
  const values = points.map((p) => p.measured_value);
  const refMins = points.map((p) => p.ref_min);
  const refMaxs = points.map((p) => p.ref_max);
  const pointColors = points.map((p) =>
    p.status === 'High' ? '#dc2626' : p.status === 'Low' ? '#d97706' : '#059669'
  );

  const chart = new Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: `${parameter.name} (${points[0]?.unit || parameter.default_unit})`,
          data: values,
          borderColor: '#1d4ed8',
          backgroundColor: 'rgba(29, 78, 216, 0.08)',
          borderWidth: 2.5,
          pointBackgroundColor: pointColors,
          pointBorderColor: '#ffffff',
          pointBorderWidth: 2,
          pointRadius: 6,
          tension: 0.25,
          fill: false
        },
        {
          label: 'Max Reference',
          data: refMaxs,
          borderColor: 'rgba(220, 38, 38, 0.45)',
          borderDash: [6, 4],
          borderWidth: 1.5,
          pointRadius: 0,
          fill: false
        },
        {
          label: 'Min Reference',
          data: refMins,
          borderColor: 'rgba(16, 185, 129, 0.55)',
          backgroundColor: 'rgba(16, 185, 129, 0.08)',
          borderDash: [6, 4],
          borderWidth: 1.5,
          pointRadius: 0,
          fill: '-1'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { position: 'bottom' },
        tooltip: {
          callbacks: {
            afterLabel: (ctx) => {
              if (ctx.datasetIndex !== 0) return '';
              const pt = points[ctx.dataIndex];
              return `Status: ${pt.status} (Ref: ${pt.ref_min}–${pt.ref_max} ${pt.unit})`;
            }
          }
        }
      },
      scales: {
        y: { beginAtZero: false }
      }
    }
  });
  chartRegistry.set(canvas, chart);
  return chart;
}
