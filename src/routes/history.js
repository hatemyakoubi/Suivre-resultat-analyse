const express = require('express');
const router = express.Router();

// Historical values & trend for a specific parameter
router.get('/history', (req, res) => {
  const db = req.app.locals.db;
  const { userId, parameterId, from, to } = req.query;

  if (!parameterId) {
    return res.status(400).json({ error: 'parameterId is required' });
  }

  const parameter = db.prepare('SELECT * FROM analysis_parameters WHERE id = ?').get(Number(parameterId));
  if (!parameter) return res.status(404).json({ error: 'Parameter not found' });

  const where = ['ar.parameter_id = ?'];
  const params = [Number(parameterId)];

  if (userId) {
    where.push('ma.user_id = ?');
    params.push(Number(userId));
  }
  if (from) {
    where.push('ar.measured_at >= ?');
    params.push(from);
  }
  if (to) {
    where.push('ar.measured_at <= ?');
    params.push(to);
  }

  const points = db.prepare(`
    SELECT
      ar.id, ar.analysis_id, ar.measured_value, ar.unit, ar.ref_min, ar.ref_max,
      ar.status, ar.notes, ar.measured_at,
      ma.title AS analysis_title, l.name AS laboratory_name
    FROM analysis_results ar
    JOIN medical_analyses ma ON ma.id = ar.analysis_id
    JOIN laboratories l ON l.id = ma.laboratory_id
    WHERE ${where.join(' AND ')}
    ORDER BY ar.measured_at ASC, ar.id ASC
  `).all(...params);

  let trend = 'stable';
  let delta = 0;
  let stats = null;

  if (points.length > 0) {
    const values = points.map((p) => p.measured_value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const avg = Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(2));
    stats = { min, max, avg, count: points.length };

    if (points.length >= 2) {
      const first = points[0].measured_value;
      const last = points[points.length - 1].measured_value;
      delta = Number((last - first).toFixed(2));
      const pctChange = first !== 0 ? Math.abs(delta / first) : 0;
      if (pctChange < 0.02) trend = 'stable';
      else trend = delta > 0 ? 'increasing' : 'decreasing';
    }
  }

  res.json({ parameter, points, trend, delta, stats });
});

// Summary report endpoint
router.get('/reports/summary', (req, res) => {
  const db = req.app.locals.db;
  const { userId, from, to } = req.query;

  const user = userId
    ? db.prepare('SELECT * FROM users WHERE id = ?').get(Number(userId))
    : db.prepare('SELECT * FROM users ORDER BY id ASC LIMIT 1').get();

  const where = [];
  const params = [];
  if (user) {
    where.push('ma.user_id = ?');
    params.push(user.id);
  }
  if (from) {
    where.push('ma.analysis_date >= ?');
    params.push(from);
  }
  if (to) {
    where.push('ma.analysis_date <= ?');
    params.push(to);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const analyses = db.prepare(`
    SELECT ma.*, l.name AS laboratory_name
    FROM medical_analyses ma
    JOIN laboratories l ON l.id = ma.laboratory_id
    ${whereSql}
    ORDER BY ma.analysis_date DESC, ma.id DESC
  `).all(...params);

  const resultsStmt = db.prepare(`
    SELECT ar.*, ap.name AS parameter_name, ap.code AS parameter_code, ap.category
    FROM analysis_results ar
    JOIN analysis_parameters ap ON ap.id = ar.parameter_id
    WHERE ar.analysis_id = ?
    ORDER BY ap.category ASC, ap.name ASC
  `);

  let totalResults = 0;
  let normalCount = 0;
  let lowCount = 0;
  let highCount = 0;

  const detailedAnalyses = analyses.map((a) => {
    const results = resultsStmt.all(a.id);
    for (const r of results) {
      totalResults++;
      if (r.status === 'Normal') normalCount++;
      else if (r.status === 'Low') lowCount++;
      else if (r.status === 'High') highCount++;
    }
    return { ...a, results };
  });

  res.json({
    generatedAt: new Date().toISOString(),
    disclaimer:
      'Informational tracking summary only. This application does not diagnose medical conditions or prescribe treatments. Discuss abnormal values and original laboratory reference ranges with a qualified healthcare professional.',
    user,
    stats: {
      totalAnalyses: analyses.length,
      totalResults,
      normalCount,
      lowCount,
      highCount
    },
    analyses: detailedAnalyses
  });
});

module.exports = router;
