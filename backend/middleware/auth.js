const jwt = require('jsonwebtoken');
const { db } = require('../db/db');

const JWT_SECRET = process.env.JWT_SECRET || 'change-this-to-a-long-random-secret';

function verifyToken(req, res, next) {
  const header = req.headers['authorization'];
  const token = header && header.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token provided. Please log in.' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = db.get('users').find({ id: payload.id }).value();
    if (!user || !user.active) return res.status(401).json({ error: 'Account not found or disabled.' });
    req.user = user;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Session expired. Please log in again.' });
  }
}

// Restrict a route to specific roles, e.g. requireRole('admin') or requireRole('admin','manager')
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Not logged in.' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission to do this.' });
    }
    next();
  };
}

// Product master-data changes (add / edit / delete) are always allowed for admin.
// A manager may only do this if they supply a valid, unused, unexpired unlock code
// that was generated for them by the admin (sent in header 'x-unlock-code').
function requireProductEditPermission(req, res, next) {
  if (req.user.role === 'admin') return next();

  if (req.user.role !== 'manager') {
    return res.status(403).json({ error: 'Only the admin or an authorized manager can do this.' });
  }

  const code = req.headers['x-unlock-code'];
  if (!code) {
    return res.status(403).json({
      error: 'This action needs an authorization code from the admin.',
      code_required: true
    });
  }

  const record = db.get('managerCodes')
    .find({ code: String(code).trim(), issuedTo: req.user.id, used: false })
    .value();

  if (!record) {
    return res.status(403).json({ error: 'Invalid or already-used authorization code.', code_required: true });
  }

  if (new Date(record.expiresAt).getTime() < Date.now()) {
    return res.status(403).json({ error: 'That authorization code has expired.', code_required: true });
  }

  // Mark code as used (one-time use) after this request completes successfully
  res.on('finish', () => {
    if (res.statusCode < 400) {
      db.get('managerCodes').find({ code: record.code }).assign({ used: true, usedAt: new Date().toISOString() }).write();
    }
  });

  next();
}

// Blocks access once the 30-day free trial has ended and no valid activation is in
// place. Admin/auth/settings routes stay reachable so the business can still see the
// lock screen, log in, and enter an activation code.
function requireActiveLicense(req, res, next) {
  const license = db.get('settings.license').value() || {};
  const now = Date.now();
  const trialEnd = license.trialStartedAt ? new Date(license.trialStartedAt).getTime() + 30 * 86400000 : now;
  const trialActive = now < trialEnd;
  const paidActive = license.activatedUntil && now < new Date(license.activatedUntil).getTime();

  if (trialActive || paidActive) return next();
  return res.status(402).json({
    error: 'Your free trial has ended. Please contact the business owner to activate Way POS.',
    licenseRequired: true
  });
}

module.exports = { verifyToken, requireRole, requireProductEditPermission, requireActiveLicense, JWT_SECRET };
