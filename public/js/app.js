import { api } from './api.js';
import { state, escapeHtml, classifyLocal, statusBadgeHtml, showToast } from './state.js';
import { applyLanguageDocument, setLang, t } from './i18n.js';
import { renderDashboard } from './views/dashboard.js';
import { renderAnalyses } from './views/analyses.js';
import { renderAnalysisDetail } from './views/analysisDetail.js';
import { renderHistory } from './views/history.js';
import { renderReferenceRanges } from './views/referenceRanges.js';
import { renderReports } from './views/reports.js';
import { renderPatientTrack } from './views/patientTrack.js';

const AUTH_KEY = 'meditrack_auth';
let analysisModalInstance;
let resultModalInstance;
let rangeModalInstance;
let onAnalysisSaved = null;
let onResultSaved = null;
let onRangeSaved = null;
let dataLoaded = false;

function getAuth() {
  try {
    return JSON.parse(sessionStorage.getItem(AUTH_KEY) || 'null');
  } catch {
    return null;
  }
}

function applyRoleVisibility(role) {
  const isAdmin = role === 'admin';
  document.querySelectorAll('[data-role="admin"]').forEach((el) => {
    el.classList.toggle('d-none', !isAdmin);
  });
}

function setActiveNav(route) {
  document.querySelectorAll('#desktopNav .nav-link, #mobileNav .nav-link').forEach((link) => {
    const r = link.dataset.route;
    const isActive = r === route || (route === 'analysis' && r === 'analyses');
    link.classList.toggle('active', isActive);
  });
}

async function route() {
  const auth = getAuth();
  const isAdmin = auth?.role === 'admin';
  applyRoleVisibility(auth?.role || null);

  const container = document.getElementById('viewContainer');
  const rawHash = window.location.hash.replace(/^#/, '') || (isAdmin ? 'dashboard' : 'track');
  const [pathPart, queryPart] = rawHash.split('?');
  const segments = pathPart.split('/');
  let mainRoute = segments[0];
  const params = new URLSearchParams(queryPart || '');

  if (mainRoute === 'admin') {
    if (isAdmin) {
      window.location.hash = '#dashboard';
      return;
    }
    document.getElementById('appShell').classList.add('d-none');
    document.getElementById('loginScreen').classList.remove('d-none');
    return;
  }

  document.getElementById('loginScreen').classList.add('d-none');
  document.getElementById('appShell').classList.remove('d-none');

  // Public / non-admin users only see Patient Tracker
  if (!isAdmin && mainRoute !== 'track') {
    mainRoute = 'track';
    if (window.location.hash !== '#track') {
      window.location.hash = '#track';
    }
  }

  if (isAdmin) {
    await loadAppData();
  }

  setActiveNav(mainRoute);

  // Close mobile offcanvas if open
  const offcanvasEl = document.getElementById('mobileSidebar');
  const offcanvas = bootstrap.Offcanvas.getInstance(offcanvasEl);
  if (offcanvas) offcanvas.hide();

  try {
    if (mainRoute === 'dashboard') {
      await renderDashboard(container, { openAnalysisModal });
    } else if (mainRoute === 'analyses') {
      await renderAnalyses(container, { openAnalysisModal });
    } else if (mainRoute === 'analysis' && segments[1]) {
      await renderAnalysisDetail(container, Number(segments[1]), { openAnalysisModal, openResultModal });
    } else if (mainRoute === 'history') {
      await renderHistory(container, params.get('param'));
    } else if (mainRoute === 'reference-ranges') {
      await renderReferenceRanges(container, { openRangeModal });
    } else if (mainRoute === 'reports') {
      await renderReports(container);
    } else if (mainRoute === 'track') {
      await renderPatientTrack(container, params.get('code') || '');
    } else {
      await renderDashboard(container, { openAnalysisModal });
    }
  } catch (err) {
    container.innerHTML = `<div class="alert alert-danger">Failed to load view: ${escapeHtml(err.message)}</div>`;
  }
}

function openAnalysisModal(existing = null, callback = null) {
  onAnalysisSaved = callback;
  document.getElementById('analysisModalTitle').textContent = existing ? t('modalEditAnalysis') : t('modalNewAnalysis');
  document.getElementById('analysisIdInput').value = existing ? existing.id : '';
  document.getElementById('analysisTitleInput').value = existing ? existing.title : '';
  document.getElementById('analysisDateInput').value = existing ? existing.analysis_date : new Date().toISOString().slice(0, 10);
  document.getElementById('analysisNotesInput').value = existing ? existing.summary_notes || '' : '';

  analysisModalInstance.show();
}

async function resolveResultRange(parameterId, laboratoryId, analysisDate) {
  const qs = new URLSearchParams({
    parameterId,
    userId: state.userId
  });
  if (laboratoryId) qs.set('laboratoryId', laboratoryId);
  if (analysisDate) qs.set('analysisDate', analysisDate);
  const res = await api.get(`/api/reference-ranges/resolve?${qs.toString()}`);
  return res;
}

function updateResultStatusPreview() {
  const val = document.getElementById('resultValueInput').value;
  const min = document.getElementById('resultMinInput').value;
  const max = document.getElementById('resultMaxInput').value;
  const preview = document.getElementById('resultLiveStatusPreview');
  if (val === '' || min === '' || max === '') {
    preview.outerHTML = `<span id="resultLiveStatusPreview" class="badge bg-secondary">Enter values</span>`;
    return;
  }
  const status = classifyLocal(val, min, max);
  if (!status) {
    preview.outerHTML = `<span id="resultLiveStatusPreview" class="badge bg-danger">Invalid range</span>`;
    return;
  }
  preview.outerHTML = `<span id="resultLiveStatusPreview">${statusBadgeHtml(status)}</span>`;
}

async function openResultModal({ analysisId, laboratoryId, analysisDate, existing = null }, callback = null) {
  onResultSaved = callback;
  document.getElementById('resultModalTitle').textContent = existing ? t('modalEditResult') : t('modalAddResult');
  document.getElementById('resultIdInput').value = existing ? existing.id : '';
  document.getElementById('resultAnalysisIdInput').value = analysisId;

  const paramSelect = document.getElementById('resultParamSelect');
  paramSelect.innerHTML = state.parameters
    .map((p) => `<option value="${p.id}">${escapeHtml(p.name)} (${escapeHtml(p.default_unit)})</option>`)
    .join('');

  paramSelect.dataset.labId = laboratoryId || '';
  paramSelect.dataset.analysisDate = analysisDate || '';

  if (existing) {
    paramSelect.value = existing.parameter_id;
    document.getElementById('resultValueInput').value = existing.measured_value;
    document.getElementById('resultUnitInput').value = existing.unit;
    document.getElementById('resultMinInput').value = existing.ref_min;
    document.getElementById('resultMaxInput').value = existing.ref_max;
    document.getElementById('resultNotesInput').value = existing.notes || '';
  } else {
    document.getElementById('resultValueInput').value = '';
    document.getElementById('resultNotesInput').value = '';
    const data = await resolveResultRange(paramSelect.value, laboratoryId, analysisDate);
    if (data.resolved) {
      document.getElementById('resultUnitInput').value = data.resolved.unit;
      document.getElementById('resultMinInput').value = data.resolved.min_value;
      document.getElementById('resultMaxInput').value = data.resolved.max_value;
    } else {
      const p = state.parameters.find((x) => x.id === Number(paramSelect.value));
      document.getElementById('resultUnitInput').value = p?.default_unit || '';
      document.getElementById('resultMinInput').value = '';
      document.getElementById('resultMaxInput').value = '';
    }
  }
  updateResultStatusPreview();
  resultModalInstance.show();
}

function openRangeModal(existing = null, callback = null) {
  onRangeSaved = callback;
  document.getElementById('rangeModalTitle').textContent = existing ? t('modalConfigRange') : t('addRange');
  document.getElementById('rangeIdInput').value = existing ? existing.id : '';

  const pSelect = document.getElementById('rangeParamSelect');
  pSelect.innerHTML = state.parameters.map((p) => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('');
  pSelect.disabled = Boolean(existing);

  if (existing) {
    pSelect.value = existing.parameter_id;
    document.getElementById('rangeSexSelect').value = existing.sex || 'Any';
    document.getElementById('rangeAgeMinInput').value = existing.age_min ?? 0;
    document.getElementById('rangeAgeMaxInput').value = existing.age_max ?? 120;
    document.getElementById('rangeMinInput').value = existing.min_value;
    document.getElementById('rangeMaxInput').value = existing.max_value;
    document.getElementById('rangeUnitInput').value = existing.unit;
    document.getElementById('rangeConditionInput').value = existing.condition_label || 'Standard';
    document.getElementById('rangeSourceInput').value = existing.source_note || '';
  } else {
    document.getElementById('rangeSexSelect').value = 'Any';
    document.getElementById('rangeAgeMinInput').value = 0;
    document.getElementById('rangeAgeMaxInput').value = 120;
    document.getElementById('rangeMinInput').value = '';
    document.getElementById('rangeMaxInput').value = '';
    const p = state.parameters[0];
    document.getElementById('rangeUnitInput').value = p?.default_unit || '';
    document.getElementById('rangeConditionInput').value = 'Standard';
    document.getElementById('rangeSourceInput').value = '';
  }
  rangeModalInstance.show();
}

async function loadAppData() {
  if (dataLoaded) return;
  const [users, labs, parameters] = await Promise.all([
    api.get('/api/users'),
    api.get('/api/laboratories'),
    api.get('/api/parameters')
  ]);
  state.users = users;
  state.labs = labs;
  state.parameters = parameters;
  state.userId = users[0]?.id || 1;
  dataLoaded = true;
}

async function init() {
  applyLanguageDocument();
  document.querySelectorAll('.lang-select').forEach((sel) => {
    sel.addEventListener('change', (e) => {
      setLang(e.target.value);
      route();
    });
  });

  analysisModalInstance = new bootstrap.Modal(document.getElementById('analysisModal'));
  resultModalInstance = new bootstrap.Modal(document.getElementById('resultModal'));
  rangeModalInstance = new bootstrap.Modal(document.getElementById('rangeModal'));

  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('loginError');
    errEl.classList.add('d-none');
    const username = document.getElementById('loginUsername').value.trim();
    const password = document.getElementById('loginPassword').value;
    try {
      const auth = await api.post('/api/auth/login', { username, password });
      if (auth.role !== 'admin') {
        throw new Error('Admin access required');
      }
      sessionStorage.setItem(AUTH_KEY, JSON.stringify(auth));
      document.getElementById('loginPassword').value = '';
      await loadAppData();
      window.location.hash = '#dashboard';
      await route();
    } catch {
      errEl.textContent = t('invalidCreds');
      errEl.classList.remove('d-none');
    }
  });

  document.getElementById('btnLogout').addEventListener('click', async () => {
    sessionStorage.removeItem(AUTH_KEY);
    document.getElementById('loginPassword').value = '';
    window.location.hash = '#track';
    await route();
  });

  document.getElementById('btnQuickNewAnalysis').addEventListener('click', () => openAnalysisModal());

  // Analysis form submit
  document.getElementById('analysisForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('analysisIdInput').value;
    const payload = {
      user_id: state.userId,
      laboratory_id: state.labs[0]?.id || 1,
      title: document.getElementById('analysisTitleInput').value.trim(),
      analysis_date: document.getElementById('analysisDateInput').value,
      summary_notes: document.getElementById('analysisNotesInput').value.trim()
    };
    try {
      if (id) {
        await api.put(`/api/analyses/${id}`, payload);
        showToast('Analysis updated');
      } else {
        const created = await api.post('/api/analyses', payload);
        showToast('Analysis created');
        analysisModalInstance.hide();
        if (onAnalysisSaved) {
          await onAnalysisSaved();
        } else {
          window.location.hash = `#analysis/${created.id}`;
        }
        return;
      }
      analysisModalInstance.hide();
      if (onAnalysisSaved) await onAnalysisSaved();
      else await route();
    } catch (err) {
      showToast(err.message, 'danger');
    }
  });

  // Result modal dynamic range lookup & live preview
  document.getElementById('resultParamSelect').addEventListener('change', async (e) => {
    if (document.getElementById('resultIdInput').value) return;
    const sel = e.target;
    const data = await resolveResultRange(sel.value, sel.dataset.labId, sel.dataset.analysisDate);
    if (data.resolved) {
      document.getElementById('resultUnitInput').value = data.resolved.unit;
      document.getElementById('resultMinInput').value = data.resolved.min_value;
      document.getElementById('resultMaxInput').value = data.resolved.max_value;
    }
    updateResultStatusPreview();
  });
  ['resultValueInput', 'resultMinInput', 'resultMaxInput'].forEach((id) => {
    document.getElementById(id).addEventListener('input', updateResultStatusPreview);
  });

  document.getElementById('resultForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('resultIdInput').value;
    const analysisId = document.getElementById('resultAnalysisIdInput').value;
    const payload = {
      parameter_id: Number(document.getElementById('resultParamSelect').value),
      measured_value: Number(document.getElementById('resultValueInput').value),
      unit: document.getElementById('resultUnitInput').value.trim(),
      ref_min: Number(document.getElementById('resultMinInput').value),
      ref_max: Number(document.getElementById('resultMaxInput').value),
      notes: document.getElementById('resultNotesInput').value.trim()
    };
    try {
      if (id) {
        await api.put(`/api/results/${id}`, payload);
        showToast('Result updated');
      } else {
        await api.post(`/api/analyses/${analysisId}/results`, payload);
        showToast('Result added');
      }
      resultModalInstance.hide();
      if (onResultSaved) await onResultSaved();
    } catch (err) {
      showToast(err.message, 'danger');
    }
  });

  document.getElementById('rangeForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('rangeIdInput').value;
    const payload = {
      parameter_id: Number(document.getElementById('rangeParamSelect').value),
      laboratory_id: state.labs[0]?.id || null,
      sex: document.getElementById('rangeSexSelect').value,
      age_min: Number(document.getElementById('rangeAgeMinInput').value),
      age_max: Number(document.getElementById('rangeAgeMaxInput').value),
      min_value: Number(document.getElementById('rangeMinInput').value),
      max_value: Number(document.getElementById('rangeMaxInput').value),
      unit: document.getElementById('rangeUnitInput').value.trim(),
      condition_label: document.getElementById('rangeConditionInput').value.trim(),
      source_note: document.getElementById('rangeSourceInput').value.trim()
    };
    try {
      if (id) {
        await api.put(`/api/reference-ranges/${id}`, payload);
        showToast('Reference range updated');
      } else {
        await api.post('/api/reference-ranges', payload);
        showToast('Reference range created');
      }
      rangeModalInstance.hide();
      if (onRangeSaved) await onRangeSaved();
    } catch (err) {
      showToast(err.message, 'danger');
    }
  });

  window.addEventListener('hashchange', route);
  await route();
}

init();
