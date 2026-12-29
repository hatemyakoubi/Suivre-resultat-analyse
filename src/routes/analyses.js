const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const multer = require('multer');
const { classifyResult, generateTrackingCode } = require('../db/database');

const router = express.Router();

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');
const ALLOWED_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp'
]);
const ALLOWED_EXTS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp']);

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    cb(null, `${crypto.randomUUID()}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_MIMES.has(file.mimetype) || !ALLOWED_EXTS.has(ext)) {
      return cb(new Error('Only PDF, PNG, JPG, and WEBP files are allowed'));
    }
    cb(null, true);
  }
});

// List analyses with optional filters
router.get('/analyses', (req, res) => {
  const db = req.app.locals.db;
  const { userId, labId, search, from, to } = req.query;

  const where = [];
  const params = [];

  if (userId) {
    where.push('ma.user_id = ?');
    params.push(Number(userId));
  }
  if (labId) {
    where.push('ma.laboratory_id = ?');
    params.push(Number(labId));
  }
  if (from) {
    where.push('ma.analysis_date >= ?');
    params.push(from);
  }
  if (to) {
    where.push('ma.analysis_date <= ?');
    params.push(to);
  }
  if (search) {
    where.push('(ma.title LIKE ? OR l.name LIKE ? OR ma.summary_notes LIKE ?)');
    const q = `%${search}%`;
    params.push(q, q, q);
  }

  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const rows = db.prepare(`
    SELECT
      ma.*, l.name AS laboratory_name, u.full_name AS user_name,
      COUNT(DISTINCT ar.id) AS result_count,
      SUM(CASE WHEN ar.status IN ('Low', 'High') THEN 1 ELSE 0 END) AS abnormal_count,
      COUNT(DISTINCT att.id) AS attachment_count
    FROM medical_analyses ma
    JOIN laboratories l ON l.id = ma.laboratory_id
    JOIN users u ON u.id = ma.user_id
    LEFT JOIN analysis_results ar ON ar.analysis_id = ma.id
    LEFT JOIN attachments att ON att.analysis_id = ma.id
    ${whereSql}
    GROUP BY ma.id
    ORDER BY ma.analysis_date DESC, ma.id DESC
  `).all(...params);

  res.json(rows);
});

// Create analysis
router.post('/analyses', (req, res) => {
  const db = req.app.locals.db;
  const { user_id, title, analysis_date, summary_notes } = req.body;
  let { laboratory_id } = req.body;

  if (!laboratory_id) {
    const defaultLab = db.prepare('SELECT id FROM laboratories ORDER BY id ASC LIMIT 1').get();
    laboratory_id = defaultLab?.id;
  }

  if (!user_id || !laboratory_id || !title || !analysis_date) {
    return res.status(400).json({ error: 'user_id, title, and analysis_date are required' });
  }

  const trackingCode = generateTrackingCode(db, analysis_date);
  const info = db.prepare(`
    INSERT INTO medical_analyses (user_id, laboratory_id, title, analysis_date, summary_notes, tracking_code, workflow_stage, is_sample)
    VALUES (?, ?, ?, ?, ?, ?, 'pre-analytic', 0)
  `).run(Number(user_id), Number(laboratory_id), String(title).trim(), analysis_date, summary_notes || null, trackingCode);

  db.prepare(`
    INSERT INTO analysis_stage_events (analysis_id, stage, note)
    VALUES (?, 'pre-analytic', 'Sample registered and tracking code issued.')
  `).run(info.lastInsertRowid);

  const created = db.prepare('SELECT * FROM medical_analyses WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(created);
});

// Get single analysis with results (+ previous values), attachments, notes
router.get('/analyses/:id', (req, res) => {
  const db = req.app.locals.db;
  const id = Number(req.params.id);

  const analysis = db.prepare(`
    SELECT ma.*, l.name AS laboratory_name, l.address AS laboratory_address, l.phone AS laboratory_phone,
           u.full_name AS user_name, u.sex AS user_sex, u.birth_date AS user_birth_date
    FROM medical_analyses ma
    JOIN laboratories l ON l.id = ma.laboratory_id
    JOIN users u ON u.id = ma.user_id
    WHERE ma.id = ?
  `).get(id);

  if (!analysis) {
    return res.status(404).json({ error: 'Analysis not found' });
  }

  const results = db.prepare(`
    SELECT ar.*, ap.code AS parameter_code, ap.name AS parameter_name, ap.category
    FROM analysis_results ar
    JOIN analysis_parameters ap ON ap.id = ar.parameter_id
    WHERE ar.analysis_id = ?
    ORDER BY ap.category ASC, ap.name ASC
  `).all(id);

  const prevStmt = db.prepare(`
    SELECT ar.measured_value, ar.unit, ar.measured_at, ar.status
    FROM analysis_results ar
    JOIN medical_analyses ma ON ma.id = ar.analysis_id
    WHERE ma.user_id = ? AND ar.parameter_id = ? AND (ar.measured_at < ? OR (ar.measured_at = ? AND ar.analysis_id < ?))
    ORDER BY ar.measured_at DESC, ar.id DESC
    LIMIT 1
  `);

  const enrichedResults = results.map((r) => {
    const prev = prevStmt.get(analysis.user_id, r.parameter_id, r.measured_at, r.measured_at, id);
    return {
      ...r,
      previous: prev
        ? {
            value: prev.measured_value,
            unit: prev.unit,
            date: prev.measured_at,
            status: prev.status,
            delta: Number((r.measured_value - prev.measured_value).toFixed(2))
          }
        : null
    };
  });

  const attachments = db.prepare('SELECT * FROM attachments WHERE analysis_id = ? ORDER BY uploaded_at DESC').all(id);
  const notes = db.prepare('SELECT * FROM notes WHERE analysis_id = ? ORDER BY created_at DESC').all(id);

  res.json({
    ...analysis,
    results: enrichedResults,
    attachments,
    notes
  });
});

// Update analysis
router.put('/analyses/:id', (req, res) => {
  const db = req.app.locals.db;
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM medical_analyses WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Analysis not found' });

  const { laboratory_id, title, analysis_date, summary_notes } = req.body;
  db.prepare(`
    UPDATE medical_analyses
    SET laboratory_id = ?, title = ?, analysis_date = ?, summary_notes = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    Number(laboratory_id ?? existing.laboratory_id),
    String(title ?? existing.title).trim(),
    analysis_date ?? existing.analysis_date,
    summary_notes !== undefined ? summary_notes : existing.summary_notes,
    id
  );

  // Keep measured_at synced if analysis_date changed
  if (analysis_date && analysis_date !== existing.analysis_date) {
    db.prepare('UPDATE analysis_results SET measured_at = ? WHERE analysis_id = ?').run(analysis_date, id);
  }

  const updated = db.prepare('SELECT * FROM medical_analyses WHERE id = ?').get(id);
  res.json(updated);
});

// Delete analysis + physical attachments
router.delete('/analyses/:id', (req, res) => {
  const db = req.app.locals.db;
  const id = Number(req.params.id);
  const attachments = db.prepare('SELECT stored_name FROM attachments WHERE analysis_id = ?').all(id);
  const info = db.prepare('DELETE FROM medical_analyses WHERE id = ?').run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'Analysis not found' });

  for (const att of attachments) {
    const filePath = path.join(UPLOAD_DIR, path.basename(att.stored_name));
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }
  res.json({ deleted: true, id });
});

// Add result to analysis
router.post('/analyses/:id/results', (req, res) => {
  const db = req.app.locals.db;
  const analysisId = Number(req.params.id);
  const analysis = db.prepare('SELECT * FROM medical_analyses WHERE id = ?').get(analysisId);
  if (!analysis) return res.status(404).json({ error: 'Analysis not found' });

  const { parameter_id, measured_value, unit, ref_min, ref_max, notes, measured_at } = req.body;
  if (!parameter_id || measured_value === undefined || !unit || ref_min === undefined || ref_max === undefined) {
    return res.status(400).json({ error: 'parameter_id, measured_value, unit, ref_min, and ref_max are required' });
  }

  let status;
  try {
    status = classifyResult(measured_value, ref_min, ref_max);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }

  const info = db.prepare(`
    INSERT INTO analysis_results (analysis_id, parameter_id, measured_value, unit, ref_min, ref_max, status, notes, measured_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    analysisId,
    Number(parameter_id),
    Number(measured_value),
    String(unit).trim(),
    Number(ref_min),
    Number(ref_max),
    status,
    notes || null,
    measured_at || analysis.analysis_date
  );

  const created = db.prepare(`
    SELECT ar.*, ap.code AS parameter_code, ap.name AS parameter_name, ap.category
    FROM analysis_results ar
    JOIN analysis_parameters ap ON ap.id = ar.parameter_id
    WHERE ar.id = ?
  `).get(info.lastInsertRowid);
  res.status(201).json(created);
});

// Update result
router.put('/results/:id', (req, res) => {
  const db = req.app.locals.db;
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM analysis_results WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Result not found' });

  const measured_value = req.body.measured_value !== undefined ? Number(req.body.measured_value) : existing.measured_value;
  const ref_min = req.body.ref_min !== undefined ? Number(req.body.ref_min) : existing.ref_min;
  const ref_max = req.body.ref_max !== undefined ? Number(req.body.ref_max) : existing.ref_max;
  const unit = req.body.unit !== undefined ? String(req.body.unit).trim() : existing.unit;
  const notes = req.body.notes !== undefined ? req.body.notes : existing.notes;
  const parameter_id = req.body.parameter_id !== undefined ? Number(req.body.parameter_id) : existing.parameter_id;

  let status;
  try {
    status = classifyResult(measured_value, ref_min, ref_max);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }

  db.prepare(`
    UPDATE analysis_results
    SET parameter_id = ?, measured_value = ?, unit = ?, ref_min = ?, ref_max = ?, status = ?, notes = ?
    WHERE id = ?
  `).run(parameter_id, measured_value, unit, ref_min, ref_max, status, notes, id);

  const updated = db.prepare(`
    SELECT ar.*, ap.code AS parameter_code, ap.name AS parameter_name, ap.category
    FROM analysis_results ar
    JOIN analysis_parameters ap ON ap.id = ar.parameter_id
    WHERE ar.id = ?
  `).get(id);
  res.json(updated);
});

// Delete result
router.delete('/results/:id', (req, res) => {
  const db = req.app.locals.db;
  const info = db.prepare('DELETE FROM analysis_results WHERE id = ?').run(Number(req.params.id));
  if (info.changes === 0) return res.status(404).json({ error: 'Result not found' });
  res.json({ deleted: true });
});

// Upload attachment
router.post('/analyses/:id/attachments', (req, res) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: err.message });
    }
    const db = req.app.locals.db;
    const analysisId = Number(req.params.id);
    const analysis = db.prepare('SELECT id FROM medical_analyses WHERE id = ?').get(analysisId);
    if (!analysis) {
      if (req.file && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
      return res.status(404).json({ error: 'Analysis not found' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const info = db.prepare(`
      INSERT INTO attachments (analysis_id, original_name, stored_name, mime_type, size_bytes)
      VALUES (?, ?, ?, ?, ?)
    `).run(analysisId, req.file.originalname, req.file.filename, req.file.mimetype, req.file.size);

    const created = db.prepare('SELECT * FROM attachments WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json(created);
  });
});

// Serve attachment safely
router.get('/attachments/:id/file', (req, res) => {
  const db = req.app.locals.db;
  const att = db.prepare('SELECT * FROM attachments WHERE id = ?').get(Number(req.params.id));
  if (!att) return res.status(404).json({ error: 'Attachment not found' });

  const safeName = path.basename(att.stored_name);
  const filePath = path.join(UPLOAD_DIR, safeName);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File missing on disk' });

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Type', att.mime_type);
  res.sendFile(filePath);
});

// Delete attachment
router.delete('/attachments/:id', (req, res) => {
  const db = req.app.locals.db;
  const id = Number(req.params.id);
  const att = db.prepare('SELECT * FROM attachments WHERE id = ?').get(id);
  if (!att) return res.status(404).json({ error: 'Attachment not found' });

  db.prepare('DELETE FROM attachments WHERE id = ?').run(id);
  const filePath = path.join(UPLOAD_DIR, path.basename(att.stored_name));
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  res.json({ deleted: true });
});

// Add note
router.post('/analyses/:id/notes', (req, res) => {
  const db = req.app.locals.db;
  const analysisId = Number(req.params.id);
  const { content, author_label, result_id } = req.body;
  if (!content || !String(content).trim()) {
    return res.status(400).json({ error: 'Note content is required' });
  }
  const info = db.prepare(`
    INSERT INTO notes (analysis_id, result_id, author_label, content)
    VALUES (?, ?, ?, ?)
  `).run(analysisId, result_id || null, author_label || 'User', String(content).trim());
  const created = db.prepare('SELECT * FROM notes WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(created);
});

router.delete('/notes/:id', (req, res) => {
  const db = req.app.locals.db;
  const info = db.prepare('DELETE FROM notes WHERE id = ?').run(Number(req.params.id));
  if (info.changes === 0) return res.status(404).json({ error: 'Note not found' });
  res.json({ deleted: true });
});

module.exports = router;
