require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const { getDb } = require('./db/schema');

const app = express();
const PORT = process.env.PORT || 5000;

// CORS — only needed in development (production is same-origin via single server)
if (process.env.NODE_ENV !== 'production') {
  const devOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173')
    .split(',').map(o => o.trim());
  app.use(cors({ origin: devOrigins, credentials: true }));
}

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Health check (used by PM2, monitoring, and cloud platforms)
app.get('/api/health', (req, res) => res.json({ status: 'ok', uptime: process.uptime() }));

// Initialize DB
getDb();

// Google Drive sync (runs after DB is ready)
const { initDriveSync } = require('./utils/driveSync');
initDriveSync();

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/companies', require('./routes/company'));
app.use('/api/masters', require('./routes/masters'));
app.use('/api/sales', require('./routes/sales'));
app.use('/api/purchases', require('./routes/purchases'));
app.use('/api/gst', require('./routes/gst'));
app.use('/api/banking', require('./routes/banking'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/accounting', require('./routes/accounting'));
app.use('/api/vouchers', require('./routes/vouchers'));
app.use('/api/excel', require('./routes/excel'));

// Serve static uploads
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Serve React build in production
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../client/dist')));
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '../client/dist/index.html'));
  });
}

// Error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

app.listen(PORT, () => {
  const displayUrl = process.env.NODE_ENV === 'production'
    ? `port ${PORT} (production mode)`
    : `http://localhost:${PORT}`;
  console.log(`\n BharatBooks Server running on ${displayUrl}`);
  console.log(` API ready at ${process.env.NODE_ENV === 'production' ? 'port ' + PORT : 'http://localhost:' + PORT}/api`);
  console.log(` Default login: admin / admin123\n`);
});

module.exports = app;
