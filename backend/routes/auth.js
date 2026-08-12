const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { db, uuid } = require('../db/db');
const { verifyToken, JWT_SECRET } = require('../middleware/auth');
const { sendEmail } = require('../utils/email');

const router = express.Router();

// In-memory - codes are short-lived (10 min) so losing them on a server
// restart is fine, and it avoids ever writing a code to disk.
const pendingCodes = new Map();   // email -> { code, expiresAt }
const verifiedEmails = new Map(); // email -> expiresAt (valid for 30 min after verifying)

// Tells the frontend whether an admin account already exists.
// If not, the app shows the "Create your admin account" screen instead of login.
router.get('/setup/status', (req, res) => {
  const hasUsers = db.get('users').size().value() > 0;
  res.json({ setupComplete: hasUsers });
});

// Sends a 6-digit verification code to the email entered during signup.
router.post('/send-code', async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!email || !email.includes('@')) return res.status(400).json({ error: 'Enter a valid email address.' });

  const code = Math.floor(100000 + Math.random() * 900000).toString();
  pendingCodes.set(email, { code, expiresAt: Date.now() + 10 * 60 * 1000 });

  try {
    await sendEmail(
      email,
      'Your Way POS verification code',
      `<div style="font-family:sans-serif;padding:20px">
         <h2 style="color:#181A1F">Way POS</h2>
         <p>Your verification code is:</p>
         <p style="font-size:32px;font-weight:800;letter-spacing:6px;color:#FF6A3D">${code}</p>
         <p style="color:#6B7280;font-size:13px">This code expires in 10 minutes. If you didn't request this, you can ignore this email.</p>
       </div>`
    );
    res.json({ message: 'Verification code sent.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Confirms the code the user typed in matches what was sent.
router.post('/verify-code', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const code = String(req.body.code || '').trim();
  const entry = pendingCodes.get(email);
  if (!entry || entry.expiresAt < Date.now()) {
    return res.status(400).json({ error: 'That code expired. Request a new one.' });
  }
  if (entry.code !== code) return res.status(400).json({ error: 'Incorrect code.' });

  pendingCodes.delete(email);
  verifiedEmails.set(email, Date.now() + 30 * 60 * 1000);
  res.json({ message: 'Email verified.' });
});

// One-time signup: only works while there are zero accounts. Creates the
// first admin account and business name, then logs them straight in.
router.post('/setup', async (req, res) => {
  if (db.get('users').size().value() > 0) {
    return res.status(400).json({ error: 'Setup has already been completed. Please log in instead.' });
  }
  const { businessName, name, username, password, businessCategory, businessAddress, businessPhone, contactEmail, region } = req.body;
  if (!businessName || !name || !username || !password) {
    return res.status(400).json({ error: 'All fields are required.' });
  }
  if (password.length < 4) return res.status(400).json({ error: 'Password must be at least 4 characters.' });

  if (contactEmail) {
    const email = String(contactEmail).trim().toLowerCase();
    const exp = verifiedEmails.get(email);
    if (!exp || exp < Date.now()) {
      return res.status(400).json({ error: 'Please verify your email before finishing setup.' });
    }
    verifiedEmails.delete(email);
  }

  const user = {
    id: uuid(),
    name,
    username: String(username).trim(),
    role: 'admin',
    active: true,
    passwordHash: bcrypt.hashSync(password, 10),
    createdAt: new Date().toISOString()
  };
  db.get('users').push(user).write();
  db.get('settings').assign({
    businessName,
    businessCategory: businessCategory || 'general',
    businessAddress: businessAddress || '',
    businessPhone: businessPhone || '',
    contactEmail: contactEmail || '',
    region: region || 'TZ',
    license: { trialStartedAt: new Date().toISOString(), activatedUntil: null }
  }).write();

  const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: '12h' });

  // Best-effort welcome email - never block signup if this fails
  if (contactEmail) {
    sendEmail(
      contactEmail,
      `Welcome to Way POS, ${businessName}!`,
      `<div style="font-family:sans-serif;padding:20px">
         <h2 style="color:#181A1F">Welcome to Way POS 👋</h2>
         <p>Your account for <strong>${businessName}</strong> is ready. You can log in any time with the username <strong>${user.username}</strong>.</p>
       </div>`
    ).catch(() => {});
  }

  res.status(201).json({
    token,
    user: { id: user.id, name: user.name, username: user.username, role: user.role }
  });
});

router.post('/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Username and password are required.' });

  const user = db.get('users').find({ username: String(username).trim() }).value();
  if (!user || !user.active) return res.status(401).json({ error: 'Incorrect username or password.' });

  const ok = bcrypt.compareSync(password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: 'Incorrect username or password.' });

  const token = jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: '12h' });
  res.json({
    token,
    user: { id: user.id, name: user.name, username: user.username, role: user.role }
  });
});

router.get('/me', verifyToken, (req, res) => {
  const { id, name, username, role } = req.user;
  res.json({ id, name, username, role });
});

router.post('/change-password', verifyToken, (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!newPassword || newPassword.length < 4) {
    return res.status(400).json({ error: 'New password must be at least 4 characters.' });
  }
  const ok = bcrypt.compareSync(currentPassword || '', req.user.passwordHash);
  if (!ok) return res.status(401).json({ error: 'Current password is incorrect.' });

  db.get('users').find({ id: req.user.id }).assign({ passwordHash: bcrypt.hashSync(newPassword, 10) }).write();
  res.json({ message: 'Password updated.' });
});

module.exports = router;
