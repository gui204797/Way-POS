const express = require('express');
const { db, uuid } = require('../db/db');
const { verifyToken, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(verifyToken);

router.get('/', (req, res) => res.json(db.get('customers').value()));

router.post('/', (req, res) => {
  const { name, phone, address, photo, birthDate, gender, nickname, email, notes, debtLimit } = req.body;
  if (!name) return res.status(400).json({ error: 'Customer name is required.' });
  const customer = {
    id: uuid(), name, phone: phone || '', address: address || '',
    photo: photo || null, birthDate: birthDate || null, gender: gender || '',
    nickname: nickname || '', email: email || '', notes: notes || '',
    debtLimit: debtLimit != null ? Number(debtLimit) : null,
    debt: 0, storeCredit: 0, createdAt: new Date().toISOString()
  };
  db.get('customers').push(customer).write();
  res.status(201).json(customer);
});

router.put('/:id', (req, res) => {
  const customer = db.get('customers').find({ id: req.params.id }).value();
  if (!customer) return res.status(404).json({ error: 'Customer not found.' });
  const fields = ['name', 'phone', 'address', 'photo', 'birthDate', 'gender', 'nickname', 'email', 'notes', 'debtLimit'];
  const updates = {};
  fields.forEach(f => { if (req.body[f] !== undefined) updates[f] = req.body[f]; });
  db.get('customers').find({ id: req.params.id }).assign(updates).write();
  res.json(db.get('customers').find({ id: req.params.id }).value());
});

router.delete('/:id', requireRole('admin', 'manager'), (req, res) => {
  db.get('customers').remove({ id: req.params.id }).write();
  res.json({ message: 'Customer removed.' });
});

// Record a debt repayment
router.post('/:id/repay', (req, res) => {
  const { amount, paymentMethod } = req.body;
  const customer = db.get('customers').find({ id: req.params.id }).value();
  if (!customer) return res.status(404).json({ error: 'Customer not found.' });
  const amt = Number(amount);
  if (!amt || amt <= 0) return res.status(400).json({ error: 'Enter a valid amount.' });

  db.get('customers').find({ id: req.params.id }).assign({ debt: Math.max(0, (customer.debt || 0) - amt) }).write();
  res.json({ message: 'Payment recorded.', debt: Math.max(0, (customer.debt || 0) - amt), paymentMethod });
});

// Add store credit (e.g. from a refund)
router.post('/:id/store-credit', (req, res) => {
  const { amount } = req.body;
  const customer = db.get('customers').find({ id: req.params.id }).value();
  if (!customer) return res.status(404).json({ error: 'Customer not found.' });
  const amt = Number(amount);
  db.get('customers').find({ id: req.params.id }).assign({ storeCredit: (customer.storeCredit || 0) + amt }).write();
  res.json({ message: 'Store credit updated.', storeCredit: (customer.storeCredit || 0) + amt });
});

module.exports = router;
