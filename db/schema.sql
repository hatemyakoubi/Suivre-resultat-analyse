-- Medical Analysis Tracking Application - SQLite Schema
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL,
  sex TEXT NOT NULL CHECK (sex IN ('F', 'M', 'Other')),
  birth_date TEXT NOT NULL,
  email TEXT,
  is_sample INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS laboratories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  address TEXT,
  phone TEXT,
  website TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS medical_analyses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  laboratory_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  analysis_date TEXT NOT NULL,
  summary_notes TEXT,
  tracking_code TEXT UNIQUE,
  workflow_stage TEXT NOT NULL DEFAULT 'pre-analytic' CHECK (workflow_stage IN ('pre-analytic', 'analytic', 'post-analytic')),
  stage_updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  is_sample INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (laboratory_id) REFERENCES laboratories(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS analysis_stage_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  analysis_id INTEGER NOT NULL,
  stage TEXT NOT NULL CHECK (stage IN ('pre-analytic', 'analytic', 'post-analytic')),
  note TEXT,
  occurred_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (analysis_id) REFERENCES medical_analyses(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS analysis_parameters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  default_unit TEXT NOT NULL,
  description TEXT
);

CREATE TABLE IF NOT EXISTS reference_ranges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  parameter_id INTEGER NOT NULL,
  laboratory_id INTEGER,
  sex TEXT NOT NULL DEFAULT 'Any' CHECK (sex IN ('Any', 'F', 'M')),
  age_min INTEGER NOT NULL DEFAULT 0,
  age_max INTEGER NOT NULL DEFAULT 120,
  condition_label TEXT DEFAULT 'Standard',
  min_value REAL NOT NULL,
  max_value REAL NOT NULL,
  unit TEXT NOT NULL,
  source_note TEXT,
  FOREIGN KEY (parameter_id) REFERENCES analysis_parameters(id) ON DELETE CASCADE,
  FOREIGN KEY (laboratory_id) REFERENCES laboratories(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS analysis_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  analysis_id INTEGER NOT NULL,
  parameter_id INTEGER NOT NULL,
  measured_value REAL NOT NULL,
  unit TEXT NOT NULL,
  ref_min REAL NOT NULL,
  ref_max REAL NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('Normal', 'Low', 'High')),
  notes TEXT,
  measured_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (analysis_id) REFERENCES medical_analyses(id) ON DELETE CASCADE,
  FOREIGN KEY (parameter_id) REFERENCES analysis_parameters(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS attachments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  analysis_id INTEGER NOT NULL,
  original_name TEXT NOT NULL,
  stored_name TEXT NOT NULL UNIQUE,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  uploaded_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (analysis_id) REFERENCES medical_analyses(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  analysis_id INTEGER NOT NULL,
  result_id INTEGER,
  author_label TEXT NOT NULL DEFAULT 'User',
  content TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (analysis_id) REFERENCES medical_analyses(id) ON DELETE CASCADE,
  FOREIGN KEY (result_id) REFERENCES analysis_results(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_analyses_user_date ON medical_analyses(user_id, analysis_date DESC);
CREATE INDEX IF NOT EXISTS idx_results_analysis ON analysis_results(analysis_id);
CREATE INDEX IF NOT EXISTS idx_results_param_date ON analysis_results(parameter_id, measured_at);
CREATE INDEX IF NOT EXISTS idx_ref_ranges_param ON reference_ranges(parameter_id, laboratory_id, sex);
