const express = require('express');
const fs = require('fs');
const multer = require('multer');
const { db, dbFile } = require('../db/db');
const { verifyToken, requireRole } = require('../middleware/auth');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });

// Downloads the entire database as one JSON file. Simple and reliable -
// note this does NOT include uploaded product/logo images (those live in
// backend/uploads separately). Restoring on the same install brings those
// back automatically since they're untouched; moving to a different
// computer would need that uploads folder copied over by hand too.
router.get('/', verifyToken, requireRole('admin'), (req, res) => {
  const businessName = db.get('settings.businessName').value() || 'waypos';
  const safeName = String(businessName).replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  const stamp = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}-backup-${stamp}.json"`);
  res.setHeader('Content-Type', 'application/json');
  res.send(fs.readFileSync(dbFile, 'utf-8'));
});

// Restores from a previously downloaded backup file. Overwrites everything
// currently in the database, so the frontend must confirm with the user
// before calling this.
router.post('/', verifyToken, requireRole('admin'), upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No backup file was uploaded.' });

  let parsed;
  try {
    parsed = JSON.parse(req.file.buffer.toString('utf-8'));
  } catch {
    return res.status(400).json({ error: 'That file is not a valid Way POS backup (not valid JSON).' });
  }

  const expectedKeys = ['users', 'products', 'sales', 'customers', 'settings'];
  const looksRight = expectedKeys.every(k => k in parsed);
  if (!looksRight) {
    return res.status(400).json({ error: 'That file does not look like a Way POS backup.' });
  }

  fs.writeFileSync(dbFile, JSON.stringify(parsed, null, 2));
  db.read(); // reload lowdb's in-memory copy from the file we just overwrote
  res.json({ message: 'Backup restored. Please log in again.' });
});

module.exports = router;
