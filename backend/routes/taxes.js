const express = require('express');
const { db, uuid } = require('../db/db');
const { verifyToken, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(verifyToken);

router.get('/', (req, res) => res.json(db.get('taxes').value()));

router.post('/', requireRole('admin', 'manager'), (req, res) => {
  const { name, percent } = req.body;
  if (!name || percent == null) return res.status(400).json({ error: 'Name and percent are required.' });
  const tax = { id: uuid(), name, percent: Number(percent) };
  db.get('taxes').push(tax).write();
  res.status(201).json(tax);
});

router.put('/:id', requireRole('admin', 'manager'), (req, res) => {
  const tax = db.get('taxes').find({ id: req.params.id }).value();
  if (!tax) return res.status(404).json({ error: 'Tax not found.' });
  const { name, percent } = req.body;
  const updates = {};
  if (name !== undefined) updates.name = name;
  if (percent !== undefined) updates.percent = Number(percent);
  db.get('taxes').find({ id: req.params.id }).assign(updates).write();
  res.json(db.get('taxes').find({ id: req.params.id }).value());
});

router.delete('/:id', requireRole('admin'), (req, res) => {
  db.get('taxes').remove({ id: req.params.id }).write();
  res.json({ message: 'Tax removed.' });
});

module.exports = router;
