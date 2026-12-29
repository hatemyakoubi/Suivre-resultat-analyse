const express = require('express');
const path = require('node:path');
const { getDb } = require('./db/database');
const { seedDatabase } = require('../db/seed');

const dashboardRoutes = require('./routes/dashboard');
const analysesRoutes = require('./routes/analyses');
const referenceRangeRoutes = require('./routes/referenceRanges');
const historyRoutes = require('./routes/history');
const trackingRoutes = require('./routes/tracking');
const authRoutes = require('./routes/auth');

function createApp({ dbPath, seed = true } = {}) {
  const app = express();
  const db = getDb(dbPath);
  if (seed) {
    seedDatabase(db);
  }
  app.locals.db = db;

  app.use(express.json({ limit: '2mb' }));

  // Serve vendor assets locally from node_modules
  const rootDir = path.join(__dirname, '..');
  app.use('/vendor/bootstrap', express.static(path.join(rootDir, 'node_modules', 'bootstrap', 'dist')));
  app.use('/vendor/bootstrap-icons', express.static(path.join(rootDir, 'node_modules', 'bootstrap-icons', 'font')));
  app.use('/vendor/chart.js', express.static(path.join(rootDir, 'node_modules', 'chart.js', 'dist')));
  app.use('/vendor/sweetalert2', express.static(path.join(rootDir, 'node_modules', 'sweetalert2', 'dist')));

  // Serve frontend static files
  app.use(express.static(path.join(rootDir, 'public')));

  // Health check
  app.get('/api/health', (req, res) => {
    try {
      db.prepare('SELECT 1').get();
      res.json({ status: 'ok', db: 'connected' });
    } catch (err) {
      res.status(500).json({ status: 'error', error: err.message });
    }
  });

  // API routes
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api', analysesRoutes);
  app.use('/api', referenceRangeRoutes);
  app.use('/api', historyRoutes);
  app.use('/api', trackingRoutes);
  app.use('/api', authRoutes);

  // Global error handler
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: err.message || 'Internal server error' });
  });

  return app;
}

module.exports = { createApp };
