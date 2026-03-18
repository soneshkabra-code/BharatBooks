const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { authenticateToken } = require('../middleware/auth');

const DB_PATH = path.join(__dirname, '../data/bharatbooks.db');
const BACKUP_DIR = path.join(__dirname, '../data/backups');
const { manualSync } = require('../utils/driveSync');

// ─── GOOGLE DRIVE SYNC (manual trigger) ──────────────────────────────────────
router.post('/drive-sync', authenticateToken, async (req, res) => {
  const result = await manualSync();
  res.json(result);
});

// Backup upload config
const backupStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });
    cb(null, BACKUP_DIR);
  },
  filename: (req, file, cb) => cb(null, `restore-${Date.now()}.db`)
});
const uploadBackup = multer({ storage: backupStorage, limits: { fileSize: 500 * 1024 * 1024 } });

// ─── DOWNLOAD BACKUP ─────────────────────────────────────────────────────────
router.get('/backup/download', authenticateToken, (req, res) => {
  if (!fs.existsSync(DB_PATH)) return res.status(404).json({ error: 'Database not found' });
  const date = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `BharatBooks-Backup-${date}.db`;
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Content-Type', 'application/octet-stream');
  res.sendFile(DB_PATH);
});

// ─── LIST BACKUPS ─────────────────────────────────────────────────────────────
router.get('/backup/list', authenticateToken, (req, res) => {
  if (!fs.existsSync(BACKUP_DIR)) return res.json([]);
  const files = fs.readdirSync(BACKUP_DIR)
    .filter(f => f.endsWith('.db'))
    .map(f => {
      const stats = fs.statSync(path.join(BACKUP_DIR, f));
      return { name: f, size: stats.size, created: stats.birthtime };
    })
    .sort((a, b) => new Date(b.created) - new Date(a.created));
  res.json(files);
});

// ─── CREATE LOCAL BACKUP ──────────────────────────────────────────────────────
router.post('/backup/create', authenticateToken, (req, res) => {
  if (!fs.existsSync(DB_PATH)) return res.status(404).json({ error: 'Database not found' });
  if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const date = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const backupPath = path.join(BACKUP_DIR, `backup-${date}.db`);
  fs.copyFileSync(DB_PATH, backupPath);
  const stats = fs.statSync(backupPath);
  res.json({ message: 'Backup created successfully', file: `backup-${date}.db`, size: stats.size, path: backupPath });
});

// ─── RESTORE FROM UPLOAD ──────────────────────────────────────────────────────
router.post('/backup/restore', authenticateToken, uploadBackup.single('backup'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No backup file uploaded' });
  try {
    // Keep a safety copy of current DB before restore
    if (fs.existsSync(DB_PATH)) {
      if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });
      const safeCopy = path.join(BACKUP_DIR, `pre-restore-${Date.now()}.db`);
      fs.copyFileSync(DB_PATH, safeCopy);
    }
    // Replace database
    fs.copyFileSync(req.file.path, DB_PATH);
    fs.unlinkSync(req.file.path);
    res.json({ message: 'Database restored successfully. Please restart the server for changes to take effect.' });
  } catch(err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
