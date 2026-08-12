const express = require('express');
const bcrypt = require('bcryptjs');
const { db, uuid } = require('../db/db');
const { verifyToken, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(verifyToken);

// Minimal active-staff list (id + name only) - any logged-in role can call this,
// used to populate the salesperson picker at checkout. No sensitive fields exposed.
router.get('/active-staff', (req, res) => {
  const users = db.get('users').filter({ active: true }).value().map(u => ({ id: u.id, name: u.name }));
  res.json(users);
});

// List all staff accounts (admin only)
router.get('/', requireRole('admin'), (req, res) => {
  const users = db.get('users').value().map(u => ({
    id: u.id, name: u.name, username: u.username, role: u.role, active: u.active, createdAt: u.createdAt
  }));
  res.json(users);
});

// Create a new staff account: role = manager | cashier (admin only)
router.post('/', requireRole('admin'), (req, res) => {
  const { name, username, password, role } = req.body;
  if (!name || !username || !password || !role) return res.status(400).json({ error: 'All fields are required.' });
  if (!['manager', 'cashier', 'admin'].includes(role)) return res.status(400).json({ error: 'Invalid role.' });
  if (db.get('users').find({ username }).value()) return res.status(400).json({ error: 'That username is already taken.' });

  const user = {
    id: uuid(), name, username, role, active: true,
    passwordHash: bcrypt.hashSync(password, 10),
    createdAt: new Date().toISOString()
  };
  db.get('users').push(user).write();
  res.status(201).json({ id: user.id, name: user.name, username: user.username, role: user.role });
});

// Enable / disable a staff account (admin only)
router.put('/:id/status', requireRole('admin'), (req, res) => {
  const { active } = req.body;
  const user = db.get('users').find({ id: req.params.id }).value();
  if (!user) return res.status(404).json({ error: 'User not found.' });
  if (user.role === 'admin') return res.status(400).json({ error: 'Cannot disable the admin account.' });
  db.get('users').find({ id: req.params.id }).assign({ active: !!active }).write();
  res.json({ message: 'Updated.' });
});

router.delete('/:id', requireRole('admin'), (req, res) => {
  const user = db.get('users').find({ id: req.params.id }).value();
  if (!user) return res.status(404).json({ error: 'User not found.' });
  if (user.role === 'admin') return res.status(400).json({ error: 'Cannot delete the admin account.' });
  db.get('users').remove({ id: req.params.id }).write();
  res.json({ message: 'Account deleted.' });
});

// Admin generates a one-time authorization code that lets a manager
// add / edit / delete a product for a limited time.
router.post('/generate-code', requireRole('admin'), (req, res) => {
  const { managerId, minutes } = req.body;
  const manager = db.get('users').find({ id: managerId, role: 'manager' }).value();
  if (!manager) return res.status(404).json({ error: 'Manager not found.' });

  const code = Math.floor(100000 + Math.random() * 900000).toString(); // 6-digit code
  const expiresAt = new Date(Date.now() + (Number(minutes) || 15) * 60000).toISOString();

  db.get('managerCodes').push({
    code, issuedTo: managerId, issuedBy: req.user.id, used: false, expiresAt,
    createdAt: new Date().toISOString()
  }).write();

  res.json({ code, expiresAt, message: `Share this code with ${manager.name}. It expires in ${Number(minutes) || 15} minutes and can be used once.` });
});

// Admin can view active codes issued
router.get('/codes', requireRole('admin'), (req, res) => {
  res.json(db.get('managerCodes').orderBy(['createdAt'], ['desc']).take(30).value());
});

module.exports = router;
