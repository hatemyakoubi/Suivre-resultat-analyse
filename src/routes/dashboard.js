const express = require('express');
const router = express.Router();

router.get('/', (req, res) => {
  const db = req.app.locals.db;
  const userId = Number(req.query.userId) || null;

  const userFilter = userId ? 'WHERE ma.user_id = ?' : '';
  const params = userId ? [userId] : [];

  const totals = db.prepare(`
    SELECT
      COUNT(DISTINCT ma.id) AS totalAnalyses,
      MAX(ma.analysis_date) AS latestAnalysisDate
    FROM medical_analyses ma
    ${userFilter}
  `).get(...params);

  const statusCounts = db.prepare(`
    SELECT
      SUM(CASE WHEN ar.status = 'Normal' THEN 1 ELSE 0 END) AS normalCount,
      SUM(CASE WHEN ar.status IN ('Low', 'High') THEN 1 ELSE 0 END) AS abnormalCount,
      SUM(CASE WHEN ar.status = 'Low' THEN 1 ELSE 0 END) AS lowCount,
      SUM(CASE WHEN ar.status = 'High' THEN 1 ELSE 0 END) AS highCount,
      COUNT(ar.id) AS totalResults
    FROM analysis_results ar
    JOIN medical_analyses ma ON ma.id = ar.analysis_id
    ${userFilter}
  `).get(...params);

  const recentAnalyses = db.prepare(`
    SELECT
      ma.id, ma.title, ma.analysis_date, ma.summary_notes, ma.is_sample,
      l.name AS laboratory_name,
      COUNT(ar.id) AS result_count,
      SUM(CASE WHEN ar.status IN ('Low', 'High') THEN 1 ELSE 0 END) AS abnormal_count
    FROM medical_analyses ma
    JOIN laboratories l ON l.id = ma.laboratory_id
    LEFT JOIN analysis_results ar ON ar.analysis_id = ma.id
    ${userFilter}
    GROUP BY ma.id
    ORDER BY ma.analysis_date DESC, ma.id DESC
    LIMIT 6
  `).all(...params);

  const attentionResults = db.prepare(`
    SELECT
      ar.id, ar.analysis_id, ar.parameter_id, ar.measured_value, ar.unit,
      ar.ref_min, ar.ref_max, ar.status, ar.measured_at,
      ap.name AS parameter_name, ap.category,
      ma.title AS analysis_title, l.name AS laboratory_name
    FROM analysis_results ar
    JOIN analysis_parameters ap ON ap.id = ar.parameter_id
    JOIN medical_analyses ma ON ma.id = ar.analysis_id
    JOIN laboratories l ON l.id = ma.laboratory_id
    ${userId ? 'WHERE ma.user_id = ? AND' : 'WHERE'} ar.status IN ('Low', 'High')
    ORDER BY ar.measured_at DESC, ar.id DESC
    LIMIT 10
  `).all(...params);

  const categoryBreakdown = db.prepare(`
    SELECT
      ap.category,
      SUM(CASE WHEN ar.status = 'Normal' THEN 1 ELSE 0 END) AS normal_count,
      SUM(CASE WHEN ar.status IN ('Low', 'High') THEN 1 ELSE 0 END) AS abnormal_count
    FROM analysis_results ar
    JOIN analysis_parameters ap ON ap.id = ar.parameter_id
    JOIN medical_analyses ma ON ma.id = ar.analysis_id
    ${userFilter}
    GROUP BY ap.category
    ORDER BY ap.category ASC
  `).all(...params);

  res.json({
    kpis: {
      totalAnalyses: totals.totalAnalyses || 0,
      latestAnalysisDate: totals.latestAnalysisDate || null,
      normalCount: statusCounts.normalCount || 0,
      abnormalCount: statusCounts.abnormalCount || 0,
      lowCount: statusCounts.lowCount || 0,
      highCount: statusCounts.highCount || 0,
      totalResults: statusCounts.totalResults || 0
    },
    recentAnalyses,
    attentionResults,
    categoryBreakdown
  });
});

module.exports = router;
