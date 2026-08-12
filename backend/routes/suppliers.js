const express = require('express');
const { db, uuid } = require('../db/db');
const { verifyToken, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(verifyToken);

router.get('/', (req, res) => res.json(db.get('suppliers').value()));

router.post('/', requireRole('admin', 'manager'), (req, res) => {
  const { name, phone, address } = req.body;
  if (!name) return res.status(400).json({ error: 'Supplier name is required.' });
  const supplier = { id: uuid(), name, phone: phone || '', address: address || '', payable: 0, createdAt: new Date().toISOString() };
  db.get('suppliers').push(supplier).write();
  res.status(201).json(supplier);
});

router.put('/:id', requireRole('admin', 'manager'), (req, res) => {
  const supplier = db.get('suppliers').find({ id: req.params.id }).value();
  if (!supplier) return res.status(404).json({ error: 'Supplier not found.' });
  const { name, phone, address } = req.body;
  db.get('suppliers').find({ id: req.params.id }).assign({ name, phone, address }).write();
  res.json(db.get('suppliers').find({ id: req.params.id }).value());
});

router.delete('/:id', requireRole('admin'), (req, res) => {
  db.get('suppliers').remove({ id: req.params.id }).write();
  res.json({ message: 'Supplier removed.' });
});

// Record money owed to a supplier (accounts payable) - Premium feature
router.post('/:id/payable', requireRole('admin', 'manager'), (req, res) => {
  const { amount } = req.body;
  const supplier = db.get('suppliers').find({ id: req.params.id }).value();
  if (!supplier) return res.status(404).json({ error: 'Supplier not found.' });
  db.get('suppliers').find({ id: req.params.id }).assign({ payable: (supplier.payable || 0) + Number(amount) }).write();
  res.json({ message: 'Updated.', payable: (supplier.payable || 0) + Number(amount) });
});

// Record a payment made to a supplier
router.post('/:id/pay', requireRole('admin', 'manager'), (req, res) => {
  const { amount } = req.body;
  const supplier = db.get('suppliers').find({ id: req.params.id }).value();
  if (!supplier) return res.status(404).json({ error: 'Supplier not found.' });
  const newPayable = Math.max(0, (supplier.payable || 0) - Number(amount));
  db.get('suppliers').find({ id: req.params.id }).assign({ payable: newPayable }).write();
  res.json({ message: 'Payment recorded.', payable: newPayable });
});

module.exports = router;
