const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { createApp } = require('../src/app');
const { closeDb, classifyResult } = require('../src/db/database');

let server;
let baseUrl;

async function reqJson(path, options = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const data = await res.json();
  return { status: res.status, data };
}

describe('Medical Analysis Tracker API', () => {
  before(async () => {
    const app = createApp({ dbPath: ':memory:', seed: true });
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    closeDb();
  });

  it('classifies Normal, Low, High accurately', () => {
    assert.equal(classifyResult(70, 70, 99), 'Normal');
    assert.equal(classifyResult(99, 70, 99), 'Normal');
    assert.equal(classifyResult(69.9, 70, 99), 'Low');
    assert.equal(classifyResult(100, 70, 99), 'High');
    assert.throws(() => classifyResult(50, 100, 50));
  });

  it('GET /api/health returns ok', async () => {
    const { status, data } = await reqJson('/api/health');
    assert.equal(status, 200);
    assert.equal(data.status, 'ok');
  });

  it('GET /api/dashboard returns seeded KPIs and attention results', async () => {
    const { status, data } = await reqJson('/api/dashboard?userId=1');
    assert.equal(status, 200);
    assert.ok(data.kpis.totalAnalyses >= 5);
    assert.ok(data.kpis.normalCount > 0);
    assert.ok(data.kpis.abnormalCount > 0);
    assert.ok(Array.isArray(data.attentionResults));
  });

  it('resolves sex- and lab-specific reference ranges', async () => {
    // Hemoglobin (id=5): Female vs Male
    const paramsRes = await reqJson('/api/parameters');
    const hgb = paramsRes.data.find((p) => p.code === 'HGB');
    assert.ok(hgb);

    const femaleRange = await reqJson(`/api/reference-ranges/resolve?parameterId=${hgb.id}&userId=1`);
    const maleRange = await reqJson(`/api/reference-ranges/resolve?parameterId=${hgb.id}&userId=2`);
    assert.equal(femaleRange.data.resolved.sex, 'F');
    assert.equal(maleRange.data.resolved.sex, 'M');
    assert.notEqual(femaleRange.data.resolved.min_value, maleRange.data.resolved.min_value);
  });

  it('creates, reads, updates, and deletes an analysis and its results', async () => {
    const createRes = await reqJson('/api/analyses', {
      method: 'POST',
      body: JSON.stringify({
        user_id: 1,
        laboratory_id: 1,
        title: 'Test Follow-up Panel',
        analysis_date: '2026-12-28',
        summary_notes: 'Automated test note'
      })
    });
    assert.equal(createRes.status, 201);
    const analysisId = createRes.data.id;

    // Add result
    const addResult = await reqJson(`/api/analyses/${analysisId}/results`, {
      method: 'POST',
      body: JSON.stringify({
        parameter_id: 1,
        measured_value: 112,
        unit: 'mg/dL',
        ref_min: 70,
        ref_max: 99,
        notes: 'High test value'
      })
    });
    assert.equal(addResult.status, 201);
    assert.equal(addResult.data.status, 'High');

    // Get detail with previous value comparison
    const detail = await reqJson(`/api/analyses/${analysisId}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.data.results.length, 1);
    assert.ok(detail.data.results[0].previous);

    // Update result to Normal
    const updateRes = await reqJson(`/api/results/${addResult.data.id}`, {
      method: 'PUT',
      body: JSON.stringify({ measured_value: 88 })
    });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.data.status, 'Normal');

    // Delete analysis
    const delRes = await reqJson(`/api/analyses/${analysisId}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);
    assert.equal(delRes.data.deleted, true);
  });

  it('returns parameter history with trend calculation and report summary', async () => {
    const hist = await reqJson('/api/history?userId=1&parameterId=1');
    assert.equal(hist.status, 200);
    assert.ok(hist.data.points.length >= 4);
    assert.ok(['increasing', 'decreasing', 'stable'].includes(hist.data.trend));

    const rep = await reqJson('/api/reports/summary?userId=1');
    assert.equal(rep.status, 200);
    assert.ok(rep.data.disclaimer.includes('qualified healthcare professional'));
    assert.ok(rep.data.analyses.length >= 5);
  });

  it('rejects disallowed file upload extensions', async () => {
    const form = new FormData();
    form.append('file', new Blob(['#!/bin/sh'], { type: 'application/x-sh' }), 'evil.sh');
    const res = await fetch(`${baseUrl}/api/analyses/1/attachments`, {
      method: 'POST',
      body: form
    });
    assert.equal(res.status, 400);
  });

  it('tracks patient analysis status by registration code and updates workflow stages', async () => {
    // Lookup seeded in-progress analytic analysis
    const track1 = await reqJson('/api/track/LAB-2026-2041');
    assert.equal(track1.status, 200);
    assert.equal(track1.data.workflow_stage, 'analytic');
    assert.equal(track1.data.stages.length, 3);
    assert.equal(track1.data.stages[0].state, 'completed');
    assert.equal(track1.data.stages[1].state, 'active');
    assert.equal(track1.data.stages[2].state, 'pending');

    // Advance stage to post-analytic
    const patchRes = await reqJson(`/api/analyses/${track1.data.analysis_id}/stage`, {
      method: 'PATCH',
      body: JSON.stringify({ stage: 'post-analytic', note: 'Biologist signed off' })
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.data.workflow_stage, 'post-analytic');

    const track2 = await reqJson('/api/track/lab-2026-2041');
    assert.equal(track2.status, 200);
    assert.equal(track2.data.stages[2].state, 'completed');

    // Completed analysis includes report results; pre-analytic does not
    const completed = await reqJson('/api/track/LAB-2026-1005');
    assert.equal(completed.status, 200);
    assert.ok(completed.data.results.length > 0);

    const pre = await reqJson('/api/track/LAB-2026-2099');
    assert.equal(pre.status, 200);
    assert.equal(pre.data.results.length, 0);

    // Unknown code returns 404
    const notFound = await reqJson('/api/track/LAB-9999-0000');
    assert.equal(notFound.status, 404);
  });

  it('seeds 50 French patients and authenticates user vs admin', async () => {
    const usersRes = await reqJson('/api/users');
    assert.equal(usersRes.status, 200);
    assert.equal(usersRes.data.length, 50);

    const userLogin = await reqJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: 'user', password: 'user' })
    });
    assert.equal(userLogin.status, 200);
    assert.equal(userLogin.data.role, 'user');

    const adminLogin = await reqJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: 'admin', password: 'admin' })
    });
    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.data.role, 'admin');

    const badLogin = await reqJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: 'admin', password: 'wrong' })
    });
    assert.equal(badLogin.status, 401);
  });
});
