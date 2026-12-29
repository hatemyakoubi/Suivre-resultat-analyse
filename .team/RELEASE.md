# Release Notes — Prototype v1.0.0 (R-001)

Date: 2026-12-29
Environment: `local` (`http://localhost:3000`)

## What Shipped
- **SQLite Schema & Fictional Seed Data**: 8-table relational schema (`db/schema.sql`) and realistic fictional sample data (`db/seed.js`) for 2 fictional profiles, 3 fictional labs, 10 parameters, configurable reference ranges, and 7 analyses.
- **Express REST API**: Modular routes for Dashboard, Analyses CRUD, Results CRUD, File Attachments (PDF/image with MIME/extension allowlist and UUID storage), Notes, Configurable Reference Ranges (lab/sex/age/condition resolution), Historical Trends, and Summary Reports.
- **Modular Vanilla JS + Bootstrap 5 + Chart.js Frontend**: Responsive sidebar shell, persistent medical disclaimer, KPI Dashboard, Analyses list with search/filter/sort, Analysis Details with previous-value comparison, Historical Trends with shaded reference bands, Reference Ranges manager, and Printable/PDF + CSV Reports.
- **Verification**: `npm test` (7/7 API & DB tests pass) and live HTTP smoke checks pass (200 OK across all static/vendor/API routes).
