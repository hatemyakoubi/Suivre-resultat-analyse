# MediTrack — Medical Analysis Tracking Application (Prototype)

A modern, responsive web application prototype for tracking and managing medical laboratory test results, monitoring changes over time, comparing historical values, and visualizing health indicators.

> **Important Medical Disclaimer:**  
> This application is designed exclusively for personal tracking and visualization of laboratory results. It does **not** diagnose medical conditions, prescribe medication or treatments, or interpret isolated laboratory values. Always review abnormal values and original laboratory reference ranges with a qualified healthcare professional.

> **Fictional Sample Data Notice:**  
> All preloaded user profiles, laboratories, analyses, and results are **100% fictional sample data** created for prototype demonstration.

---

## Technology Stack

- **Frontend:** HTML5, CSS3, Vanilla JavaScript (ES Modules), Bootstrap 5, Bootstrap Icons, Chart.js
- **Backend:** Node.js (v24+), Express, Multer v2 (for PDF/image attachments)
- **Database:** SQLite via Node.js built-in `node:sqlite` (`DatabaseSync`)

## Project Structure

```text
├── db/
│   ├── schema.sql              # Relational SQLite schema (8 tables + indexes)
│   └── seed.js                 # Fictional sample data seeder
├── public/
│   ├── index.html              # Responsive app shell & modals
│   ├── css/styles.css          # Healthcare palette & print styles
│   └── js/
│       ├── app.js              # Hash router & modal orchestration
│       ├── api.js              # REST API client
│       ├── state.js            # Shared state, HTML escaping, status helpers
│       ├── charts.js           # Chart.js visualizations
│       └── views/              # Dashboard, Analyses, Detail, History, Ranges, Reports
├── src/
│   ├── app.js                  # Express app factory & static vendor mounting
│   ├── server.js               # HTTP server entry point
│   ├── db/database.js          # SQLite connection, classification & range resolution
│   └── routes/                 # Modular REST API endpoints
├── tests/
│   └── api.test.js             # Automated API & database test suite
└── uploads/                    # Local attachment storage (gitignored)
```

## Database Schema

The SQLite schema (`db/schema.sql`) models:
- `users` — Profiles with sex and birth date (used for age/sex-aware reference ranges)
- `laboratories` — Laboratory directory
- `medical_analyses` — Analysis visits linked to a user and laboratory
- `analysis_parameters` — Standardized lab parameters (Glucose, Cholesterol, Hemoglobin, etc.)
- `reference_ranges` — Configurable ranges per parameter, laboratory, sex, age range, and clinical condition
- `analysis_results` — Individual measured values, preserving the original lab's `ref_min`, `ref_max`, `unit`, and `Normal`/`Low`/`High` status
- `attachments` — Uploaded PDF or image lab reports
- `notes` — Personal observations linked to analyses or results

## Installation & Running

1. **Prerequisites:** Node.js v22.5+ or v24+ (tested on Node v24.11.1).
2. **Install dependencies:**
   ```bash
   npm install
   ```
3. **Seed the sample database (optional — also auto-seeds on first start):**
   ```bash
   npm run seed
   ```
   To reset and re-seed sample data:
   ```bash
   node db/seed.js --force
   ```
4. **Start the application:**
   ```bash
   npm start
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

## Running Automated Tests

```bash
npm test
```

## Main Features Implemented

- **Dashboard:** KPIs (total analyses, latest date, normal vs. outside-range counts), Chart.js distribution & category charts, out-of-range indicators, and recent history.
- **Medical Analysis Management:** Create, edit, delete analyses; filter by search, laboratory, and date; sort columns; upload and preview PDF/image attachments.
- **Laboratory Results & Configurable Reference Ranges:** Auto-resolve reference ranges by laboratory, sex, age, and condition with manual override; automatic `Normal` / `Low` / `High` classification.
- **Analysis Details:** View all parameters, original ranges, status badges, and automatic **Previous Value Comparison** (delta & date).
- **Historical Tracking:** Interactive Chart.js line charts with shaded reference bands, 6M/12M/All presets, and trend detection (`increasing`, `decreasing`, `stable`).
- **Reports & Export:** Printable/PDF-ready summary report (`window.print()`) with embedded historical chart and CSV export.
