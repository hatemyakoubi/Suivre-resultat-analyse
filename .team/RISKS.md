# Security Threat Model & Risk Register (T-002)

## Scope
Local prototype: Node.js/Express API + SQLite (`node:sqlite`) + Vanilla JS frontend + local file uploads (`uploads/`).

## STRIDE Threat Summary & Controls
| Threat | Surface | Mitigation | Status |
|---|---|---|---|
| SQL Injection | REST API query params & JSON bodies | Use `node:sqlite` prepared statements (`?` bindings) exclusively; zero string interpolation in SQL | Required in T-003 |
| Stored/Reflected XSS | Analysis titles, lab names, notes, filenames | Escape all dynamic text via `escapeHtml()` before DOM insertion; avoid `innerHTML` with unescaped user input | Required in T-004/T-005 |
| Malicious File Upload / Path Traversal | `POST /api/analyses/:id/attachments` & `GET /api/attachments/:id/file` | Allowlist MIME types (`application/pdf`, `image/png`, `image/jpeg`, `image/webp`) and extensions; max size 10 MB; store with `crypto.randomUUID()` filename outside `public/`; serve with `X-Content-Type-Options: nosniff` and `Content-Disposition: inline` safely | Required in T-003 |
| Prototype Medical Misuse | Result classification & UI copy | Never output diagnoses or treatment advice; always show original lab ranges and persistent medical disclaimer | Required in T-004/T-005 |
| Secrets / PII Exposure | Repo & `.team/` | `.env` and `uploads/*` and `data/*.db` gitignored; all sample data clearly labeled as fictional | Enforced |
