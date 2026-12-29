const express = require('express');
const { VALID_STAGES } = require('../db/database');

const router = express.Router();

const STAGE_META = [
  {
    key: 'pre-analytic',
    label: 'Pre-analytic',
    subtitle: 'Registration, Sample Collection & Transport',
    description: 'Your sample has been registered, labeled with your tracking code, and prepared for laboratory processing.'
  },
  {
    key: 'analytic',
    label: 'Analytic',
    subtitle: 'Laboratory Testing & Technical Run',
    description: 'Your sample is currently being analyzed by laboratory instruments and undergoing technical quality checks.'
  },
  {
    key: 'post-analytic',
    label: 'Post-analytic',
    subtitle: 'Validation & Results Ready',
    description: 'A laboratory specialist has verified the results and your report is ready for review.'
  }
];

// Public/patient lookup by scanned or entered registration code
router.get('/track/:code', (req, res) => {
  const db = req.app.locals.db;
  const rawCode = String(req.params.code || '').trim().toUpperCase();
  if (!rawCode) {
    return res.status(400).json({ error: 'Tracking code is required' });
  }

  const analysis = db.prepare(`
    SELECT ma.id, ma.title, ma.analysis_date, ma.summary_notes, ma.tracking_code, ma.workflow_stage, ma.stage_updated_at, ma.is_sample,
           l.name AS laboratory_name, l.address AS laboratory_address, l.phone AS laboratory_phone,
           u.full_name AS patient_name
    FROM medical_analyses ma
    JOIN laboratories l ON l.id = ma.laboratory_id
    JOIN users u ON u.id = ma.user_id
    WHERE UPPER(ma.tracking_code) = ?
  `).get(rawCode);

  if (!analysis) {
    return res.status(404).json({ error: `No analysis found for registration code "${rawCode}".` });
  }

  const events = db.prepare(`
    SELECT stage, note, occurred_at
    FROM analysis_stage_events
    WHERE analysis_id = ?
    ORDER BY occurred_at ASC, id ASC
  `).all(analysis.id);

  const currentIdx = Math.max(0, VALID_STAGES.indexOf(analysis.workflow_stage));
  const stages = STAGE_META.map((meta, idx) => {
    const matchingEvents = events.filter((e) => e.stage === meta.key);
    const latestEvent = matchingEvents.length ? matchingEvents[matchingEvents.length - 1] : null;
    let state = 'pending';
    if (idx < currentIdx || (idx === currentIdx && analysis.workflow_stage === 'post-analytic')) {
      state = 'completed';
    } else if (idx === currentIdx) {
      state = 'active';
    }
    return {
      ...meta,
      state,
      occurred_at: latestEvent?.occurred_at || null,
      note: latestEvent?.note || null
    };
  });

  const isComplete = analysis.workflow_stage === 'post-analytic';
  const results = isComplete
    ? db
        .prepare(`
          SELECT ar.id, ar.measured_value, ar.unit, ar.ref_min, ar.ref_max, ar.status, ar.notes,
                 ap.name AS parameter_name, ap.category
          FROM analysis_results ar
          JOIN analysis_parameters ap ON ap.id = ar.parameter_id
          WHERE ar.analysis_id = ?
          ORDER BY ap.category ASC, ap.name ASC
        `)
        .all(analysis.id)
    : [];

  const attachments = isComplete
    ? db
        .prepare('SELECT id, original_name, mime_type, size_bytes FROM attachments WHERE analysis_id = ? ORDER BY uploaded_at DESC')
        .all(analysis.id)
    : [];

  res.json({
    analysis_id: analysis.id,
    tracking_code: analysis.tracking_code,
    title: analysis.title,
    analysis_date: analysis.analysis_date,
    summary_notes: analysis.summary_notes,
    patient_name: isComplete ? analysis.patient_name : null,
    workflow_stage: analysis.workflow_stage,
    stage_updated_at: analysis.stage_updated_at,
    is_sample: Boolean(analysis.is_sample),
    laboratory: {
      name: analysis.laboratory_name,
      address: analysis.laboratory_address,
      phone: analysis.laboratory_phone
    },
    stages,
    events,
    results,
    attachments
  });
});

// Lab staff / prototype control to update workflow stage
router.patch('/analyses/:id/stage', (req, res) => {
  const db = req.app.locals.db;
  const id = Number(req.params.id);
  const { stage, note } = req.body;

  if (!VALID_STAGES.includes(stage)) {
    return res.status(400).json({ error: `Invalid stage. Must be one of: ${VALID_STAGES.join(', ')}` });
  }

  const existing = db.prepare('SELECT id, tracking_code FROM medical_analyses WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Analysis not found' });

  db.prepare(`
    UPDATE medical_analyses
    SET workflow_stage = ?, stage_updated_at = datetime('now'), updated_at = datetime('now')
    WHERE id = ?
  `).run(stage, id);

  db.prepare(`
    INSERT INTO analysis_stage_events (analysis_id, stage, note)
    VALUES (?, ?, ?)
  `).run(id, stage, note ? String(note).trim() : `Stage updated to ${stage}.`);

  const updated = db.prepare('SELECT id, tracking_code, workflow_stage, stage_updated_at FROM medical_analyses WHERE id = ?').get(id);
  res.json(updated);
});

module.exports = router;
