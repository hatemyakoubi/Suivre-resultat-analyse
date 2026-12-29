# ADR 001: Node.js + Express + Built-in `node:sqlite` + Modular Vanilla JS

- **Status**: Accepted
- **Date**: 2026-12-29
- **Context**: Need a lightweight, clean, modular prototype for medical analysis tracking with SQLite, Bootstrap 5, and Chart.js, runnable on Windows without native C++ build toolchains.
- **Options**:
  1. Node.js + Express + `better-sqlite3`: fast, synchronous, but requires native C++ compilation if prebuild is missing for Node 24.
  2. Node.js v24 + Express + built-in `node:sqlite` (`DatabaseSync`): synchronous, zero native build dependencies, standard SQLite.
  3. Python Flask + `sqlite3`: also viable, but Node/npm lets us install and serve `bootstrap`, `bootstrap-icons`, and `chart.js` directly from `node_modules`.
- **Decision**: Use Node.js v24 + Express + `node:sqlite` (`DatabaseSync`) + `multer`, serving Bootstrap 5, Bootstrap Icons, and Chart.js from `node_modules` alongside modular Vanilla JS (ES modules).
- **Trade-offs**: `node:sqlite` emits an ExperimentalWarning in Node 24 (harmless); easily swappable with `better-sqlite3` in `src/db/database.js` if needed later (Two-Way Door).
