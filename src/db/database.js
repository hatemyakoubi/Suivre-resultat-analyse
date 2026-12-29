const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const DEFAULT_DB_PATH = path.join(__dirname, '..', '..', 'data', 'medical_tracker.db');
const SCHEMA_PATH = path.join(__dirname, '..', '..', 'db', 'schema.sql');
const VALID_STAGES = ['pre-analytic', 'analytic', 'post-analytic'];

let dbInstance = null;

function ensureDir(filePath) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function migrateTrackingColumns(db) {
  const cols = db.prepare('PRAGMA table_info(medical_analyses)').all().map((c) => c.name);
  if (!cols.includes('tracking_code')) {
    db.exec('ALTER TABLE medical_analyses ADD COLUMN tracking_code TEXT;');
    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_analyses_tracking_code ON medical_analyses(tracking_code);');
  }
  if (!cols.includes('workflow_stage')) {
    db.exec("ALTER TABLE medical_analyses ADD COLUMN workflow_stage TEXT NOT NULL DEFAULT 'post-analytic';");
  }
  if (!cols.includes('stage_updated_at')) {
    db.exec("ALTER TABLE medical_analyses ADD COLUMN stage_updated_at TEXT NOT NULL DEFAULT '';");
  }
  // Backfill any existing rows missing a tracking_code
  const missing = db.prepare('SELECT id, analysis_date FROM medical_analyses WHERE tracking_code IS NULL').all();
  const upd = db.prepare('UPDATE medical_analyses SET tracking_code = ?, stage_updated_at = COALESCE(NULLIF(stage_updated_at, \'\'), created_at) WHERE id = ?');
  for (const row of missing) {
    const year = String(row.analysis_date || '2026').slice(0, 4);
    upd.run(`LAB-${year}-${String(1000 + row.id)}`, row.id);
  }
}

function getDb(dbPath = process.env.DB_PATH || DEFAULT_DB_PATH) {
  if (dbInstance && dbInstance.__path === dbPath) {
    return dbInstance;
  }
  if (dbPath !== ':memory:') {
    ensureDir(dbPath);
  }
  const db = new DatabaseSync(dbPath);
  db.__path = dbPath;
  db.exec('PRAGMA foreign_keys = ON;');
  const schema = fs.readFileSync(SCHEMA_PATH, 'utf8');
  db.exec(schema);
  migrateTrackingColumns(db);
  dbInstance = db;
  return db;
}

function generateTrackingCode(db, dateStr) {
  const year = String(dateStr || new Date().toISOString()).slice(0, 4);
  for (let i = 0; i < 10; i++) {
    const suffix = crypto.randomInt(1000, 9999);
    const code = `LAB-${year}-${suffix}`;
    const exists = db.prepare('SELECT 1 FROM medical_analyses WHERE tracking_code = ?').get(code);
    if (!exists) return code;
  }
  return `LAB-${year}-${Date.now().toString().slice(-6)}`;
}

function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

function classifyResult(value, min, max) {
  const num = Number(value);
  const lo = Number(min);
  const hi = Number(max);
  if (!Number.isFinite(num) || !Number.isFinite(lo) || !Number.isFinite(hi)) {
    throw new Error('Measured value and reference min/max must be valid numbers');
  }
  if (lo > hi) {
    throw new Error('Minimum reference value cannot exceed maximum reference value');
  }
  if (num < lo) return 'Low';
  if (num > hi) return 'High';
  return 'Normal';
}

function calculateAge(birthDateStr, referenceDateStr) {
  if (!birthDateStr) return null;
  const birth = new Date(birthDateStr);
  const ref = referenceDateStr ? new Date(referenceDateStr) : new Date();
  if (Number.isNaN(birth.getTime()) || Number.isNaN(ref.getTime())) return null;
  let age = ref.getFullYear() - birth.getFullYear();
  const m = ref.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && ref.getDate() < birth.getDate())) {
    age--;
  }
  return Math.max(0, age);
}

/**
 * Resolves the most specific reference range for a parameter given optional lab, user sex, age, and condition.
 * Priority: exact lab match > generic lab; exact sex match > Any; narrowest age span; matching condition.
 */
function resolveReferenceRange(db, { parameterId, laboratoryId = null, sex = 'Any', age = null, conditionLabel = null }) {
  const ranges = db.prepare(`
    SELECT rr.*, l.name AS laboratory_name, p.name AS parameter_name, p.default_unit
    FROM reference_ranges rr
    JOIN analysis_parameters p ON p.id = rr.parameter_id
    LEFT JOIN laboratories l ON l.id = rr.laboratory_id
    WHERE rr.parameter_id = ?
  `).all(Number(parameterId));

  if (!ranges.length) return null;

  const scored = ranges
    .filter((r) => {
      if (r.sex !== 'Any' && sex && sex !== 'Any' && r.sex !== sex) return false;
      if (age !== null && (age < r.age_min || age > r.age_max)) return false;
      return true;
    })
    .map((r) => {
      let score = 0;
      if (laboratoryId) {
        if (r.laboratory_id === Number(laboratoryId)) score += 100;
        else if (r.laboratory_id === null) score += 10;
        else return null; // different lab's specific range does not apply
      } else if (r.laboratory_id === null) {
        score += 10;
      }

      if (sex && r.sex === sex && sex !== 'Any') score += 50;
      else if (r.sex === 'Any') score += 5;

      if (conditionLabel && r.condition_label && r.condition_label.toLowerCase() === conditionLabel.toLowerCase()) {
        score += 30;
      } else if (r.condition_label === 'Standard' || !r.condition_label) {
        score += 5;
      }

      const ageSpan = (r.age_max ?? 120) - (r.age_min ?? 0);
      score += Math.max(0, 20 - Math.floor(ageSpan / 10));

      return { range: r, score };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score);

  return scored.length ? scored[0].range : ranges[0];
}

module.exports = {
  getDb,
  closeDb,
  classifyResult,
  calculateAge,
  resolveReferenceRange,
  generateTrackingCode,
  VALID_STAGES
};
