const express = require('express');
const bcrypt = require('bcryptjs');
const router = express.Router();
const { getDb } = require('../db/schema');
const { generateToken, authenticateToken } = require('../middleware/auth');

// Login
router.post('/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Username and password required' });
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE (username = ? OR email = ?) AND is_active = 1').get(username, username);
  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const token = generateToken(user);
  // Get user's companies
  const companies = db.prepare(`
    SELECT c.* FROM companies c
    JOIN user_companies uc ON c.id = uc.company_id
    WHERE uc.user_id = ? AND c.is_active = 1
  `).all(user.id);
  res.json({ token, user: { id: user.id, username: user.username, email: user.email, full_name: user.full_name, role: user.role }, companies });
});

// Register
router.post('/register', (req, res) => {
  const { username, email, password, full_name } = req.body;
  if (!username || !email || !password) return res.status(400).json({ error: 'All fields required' });
  const db = getDb();
  const exists = db.prepare('SELECT id FROM users WHERE username = ? OR email = ?').get(username, email);
  if (exists) return res.status(400).json({ error: 'Username or email already exists' });
  const hashed = bcrypt.hashSync(password, 10);
  const result = db.prepare('INSERT INTO users (username, email, password, full_name, role) VALUES (?, ?, ?, ?, ?)').run(username, email, hashed, full_name || username, 'admin');
  const token = generateToken({ id: result.lastInsertRowid, username, email, role: 'admin' });
  res.json({ token, user: { id: result.lastInsertRowid, username, email, full_name: full_name || username, role: 'admin' } });
});

// Get current user
router.get('/me', authenticateToken, (req, res) => {
  const db = getDb();
  const user = db.prepare('SELECT id, username, email, full_name, role FROM users WHERE id = ?').get(req.user.id);
  const companies = db.prepare(`
    SELECT c.* FROM companies c
    JOIN user_companies uc ON c.id = uc.company_id
    WHERE uc.user_id = ? AND c.is_active = 1
  `).all(req.user.id);
  res.json({ user, companies });
});

// Change password
router.put('/change-password', authenticateToken, (req, res) => {
  const { current_password, new_password } = req.body;
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!bcrypt.compareSync(current_password, user.password)) {
    return res.status(400).json({ error: 'Current password incorrect' });
  }
  const hashed = bcrypt.hashSync(new_password, 10);
  db.prepare('UPDATE users SET password = ? WHERE id = ?').run(hashed, req.user.id);
  res.json({ message: 'Password changed successfully' });
});

module.exports = router;
