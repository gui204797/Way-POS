const express = require('express');
const crypto = require('crypto');
const { db } = require('../db/db');
const { verifyToken, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(verifyToken);

router.get('/status', (req, res) => {
  const license = db.get('settings.license').value() || {};
  const now = Date.now();
  const trialEnd = license.trialStartedAt ? new Date(license.trialStartedAt).getTime() + 30 * 86400000 : now;
  const trialActive = now < trialEnd;
  const paidActive = license.activatedUntil && now < new Date(license.activatedUntil).getTime();
  const active = trialActive || paidActive;

  res.json({
    active,
    trialEndsAt: license.trialStartedAt ? new Date(trialEnd).toISOString() : null,
    activatedUntil: license.activatedUntil || null,
    daysLeft: active ? Math.ceil(((paidActive ? new Date(license.activatedUntil).getTime() : trialEnd) - now) / 86400000) : 0,
    message: active ? null : 'Your free trial has ended. Please contact the business owner to activate Way POS.'
  });
});

// Admin enters the code the seller/developer gave them after payment.
router.post('/activate', requireRole('admin'), (req, res) => {
  const { code } = req.body;
  if (!code) return res.status(400).json({ error: 'Enter the activation code.' });
  if (!process.env.LICENSE_SECRET) {
    return res.status(500).json({ error: 'Licensing is not configured on this server yet. Contact your Way POS provider.' });
  }

  const businessName = db.get('settings.businessName').value() || '';
  const now = new Date();
  // Accept a code generated for this month or next month, so it still works near a month boundary
  const validCodes = [0, 1].map(offset => {
    const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    const period = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return crypto.createHmac('sha256', process.env.LICENSE_SECRET)
      .update(`${businessName}-${period}`)
      .digest('hex')
      .slice(0, 8)
      .toUpperCase();
  });

  if (!validCodes.includes(String(code).trim().toUpperCase())) {
    return res.status(400).json({ error: 'That activation code is not valid.' });
  }

  const license = db.get('settings.license').value() || {};
  const base = license.activatedUntil && new Date(license.activatedUntil) > now ? new Date(license.activatedUntil) : now;
  const activatedUntil = new Date(base.getTime() + 30 * 86400000).toISOString();
  db.get('settings').assign({ license: { ...license, activatedUntil } }).write();

  res.json({ message: 'Way POS activated for another 30 days.', activatedUntil });
});

module.exports = router;
