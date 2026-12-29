const express = require('express');
const { calculateAge, resolveReferenceRange } = require('../db/database');

const router = express.Router();

// Users
router.get('/users', (req, res) => {
  const db = req.app.locals.db;
  res.json(db.prepare('SELECT * FROM users ORDER BY id ASC').all());
});

router.post('/users', (req, res) => {
  const db = req.app.locals.db;
  const { full_name, sex, birth_date, email } = req.body;
  if (!full_name || !sex || !birth_date) {
    return res.status(400).json({ error: 'full_name, sex, and birth_date are required' });
  }
  const info = db.prepare(
    'INSERT INTO users (full_name, sex, birth_date, email, is_sample) VALUES (?, ?, ?, ?, 0)'
  ).run(String(full_name).trim(), sex, birth_date, email || null);
  res.status(201).json(db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid));
});

// Laboratories
router.get('/laboratories', (req, res) => {
  const db = req.app.locals.db;
  res.json(db.prepare('SELECT * FROM laboratories ORDER BY name ASC').all());
});

router.post('/laboratories', (req, res) => {
  const db = req.app.locals.db;
  const { name, address, phone, website, notes } = req.body;
  if (!name) return res.status(400).json({ error: 'Laboratory name is required' });
  const info = db.prepare(
    'INSERT INTO laboratories (name, address, phone, website, notes) VALUES (?, ?, ?, ?, ?)'
  ).run(String(name).trim(), address || null, phone || null, website || null, notes || null);
  res.status(201).json(db.prepare('SELECT * FROM laboratories WHERE id = ?').get(info.lastInsertRowid));
});

// Parameters
router.get('/parameters', (req, res) => {
  const db = req.app.locals.db;
  res.json(db.prepare('SELECT * FROM analysis_parameters ORDER BY category ASC, name ASC').all());
});

router.post('/parameters', (req, res) => {
  const db = req.app.locals.db;
  const { code, name, category, default_unit, description } = req.body;
  if (!code || !name || !category || !default_unit) {
    return res.status(400).json({ error: 'code, name, category, and default_unit are required' });
  }
  try {
    const info = db.prepare(
      'INSERT INTO analysis_parameters (code, name, category, default_unit, description) VALUES (?, ?, ?, ?, ?)'
    ).run(String(code).trim().toUpperCase(), String(name).trim(), String(category).trim(), String(default_unit).trim(), description || null);
    res.status(201).json(db.prepare('SELECT * FROM analysis_parameters WHERE id = ?').get(info.lastInsertRowid));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Reference Ranges
router.get('/reference-ranges', (req, res) => {
  const db = req.app.locals.db;
  const { parameterId, laboratoryId, sex } = req.query;
  const where = [];
  const params = [];
  if (parameterId) {
    where.push('rr.parameter_id = ?');
    params.push(Number(parameterId));
  }
  if (laboratoryId) {
    where.push('(rr.laboratory_id = ? OR rr.laboratory_id IS NULL)');
    params.push(Number(laboratoryId));
  }
  if (sex && sex !== 'Any') {
    where.push('(rr.sex = ? OR rr.sex = \'Any\')');
    params.push(sex);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = db.prepare(`
    SELECT rr.*, ap.name AS parameter_name, ap.code AS parameter_code, ap.category, l.name AS laboratory_name
    FROM reference_ranges rr
    JOIN analysis_parameters ap ON ap.id = rr.parameter_id
    LEFT JOIN laboratories l ON l.id = rr.laboratory_id
    ${whereSql}
    ORDER BY ap.name ASC, rr.laboratory_id DESC, rr.sex ASC
  `).all(...params);
  res.json(rows);
});

router.get('/reference-ranges/resolve', (req, res) => {
  const db = req.app.locals.db;
  const { parameterId, laboratoryId, userId, analysisDate, conditionLabel } = req.query;
  if (!parameterId) return res.status(400).json({ error: 'parameterId is required' });

  let sex = 'Any';
  let age = null;
  if (userId) {
    const user = db.prepare('SELECT sex, birth_date FROM users WHERE id = ?').get(Number(userId));
    if (user) {
      sex = user.sex === 'Other' ? 'Any' : user.sex;
      age = calculateAge(user.birth_date, analysisDate);
    }
  }

  const resolved = resolveReferenceRange(db, {
    parameterId,
    laboratoryId: laboratoryId ? Number(laboratoryId) : null,
    sex,
    age,
    conditionLabel: conditionLabel || null
  });

  if (!resolved) {
    const param = db.prepare('SELECT * FROM analysis_parameters WHERE id = ?').get(Number(parameterId));
    return res.json({ resolved: null, parameter: param || null });
  }
  res.json({ resolved, age, sex });
});

router.post('/reference-ranges', (req, res) => {
  const db = req.app.locals.db;
  const { parameter_id, laboratory_id, sex, age_min, age_max, condition_label, min_value, max_value, unit, source_note } = req.body;
  if (!parameter_id || min_value === undefined || max_value === undefined || !unit) {
    return res.status(400).json({ error: 'parameter_id, min_value, max_value, and unit are required' });
  }
  if (Number(min_value) > Number(max_value)) {
    return res.status(400).json({ error: 'min_value cannot exceed max_value' });
  }
  const info = db.prepare(`
    INSERT INTO reference_ranges
      (parameter_id, laboratory_id, sex, age_min, age_max, condition_label, min_value, max_value, unit, source_note)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    Number(parameter_id),
    laboratory_id ? Number(laboratory_id) : null,
    sex || 'Any',
    age_min !== undefined ? Number(age_min) : 0,
    age_max !== undefined ? Number(age_max) : 120,
    condition_label || 'Standard',
    Number(min_value),
    Number(max_value),
    String(unit).trim(),
    source_note || null
  );
  res.status(201).json(db.prepare('SELECT * FROM reference_ranges WHERE id = ?').get(info.lastInsertRowid));
});

router.put('/reference-ranges/:id', (req, res) => {
  const db = req.app.locals.db;
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM reference_ranges WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Reference range not found' });

  const minVal = req.body.min_value !== undefined ? Number(req.body.min_value) : existing.min_value;
  const maxVal = req.body.max_value !== undefined ? Number(req.body.max_value) : existing.max_value;
  if (minVal > maxVal) return res.status(400).json({ error: 'min_value cannot exceed max_value' });

  db.prepare(`
    UPDATE reference_ranges
    SET laboratory_id = ?, sex = ?, age_min = ?, age_max = ?, condition_label = ?,
        min_value = ?, max_value = ?, unit = ?, source_note = ?
    WHERE id = ?
  `).run(
    req.body.laboratory_id !== undefined ? (req.body.laboratory_id ? Number(req.body.laboratory_id) : null) : existing.laboratory_id,
    req.body.sex ?? existing.sex,
    req.body.age_min !== undefined ? Number(req.body.age_min) : existing.age_min,
    req.body.age_max !== undefined ? Number(req.body.age_max) : existing.age_max,
    req.body.condition_label ?? existing.condition_label,
    minVal,
    maxVal,
    req.body.unit ?? existing.unit,
    req.body.source_note !== undefined ? req.body.source_note : existing.source_note,
    id
  );
  res.json(db.prepare('SELECT * FROM reference_ranges WHERE id = ?').get(id));
});

router.delete('/reference-ranges/:id', (req, res) => {
  const db = req.app.locals.db;
  const info = db.prepare('DELETE FROM reference_ranges WHERE id = ?').run(Number(req.params.id));
  if (info.changes === 0) return res.status(404).json({ error: 'Reference range not found' });
  res.json({ deleted: true });
});

module.exports = router;
