const express = require('express');
const { db, uuid } = require('../db/db');
const { verifyToken, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(verifyToken);

// The logged-in user's currently open shift, if any
router.get('/current', (req, res) => {
  const shift = db.get('shifts').find({ cashierId: req.user.id, status: 'open' }).value();
  res.json(shift || null);
});

router.post('/open', (req, res) => {
  const existing = db.get('shifts').find({ cashierId: req.user.id, status: 'open' }).value();
  if (existing) return res.status(400).json({ error: 'You already have an open shift.' });

  const shift = {
    id: uuid(),
    cashierId: req.user.id,
    cashierName: req.user.name,
    openedAt: new Date().toISOString(),
    closedAt: null,
    openingCash: Number(req.body.openingCash) || 0,
    closingCash: null,
    status: 'open'
  };
  db.get('shifts').push(shift).write();
  res.status(201).json(shift);
});

router.post('/close', (req, res) => {
  const shift = db.get('shifts').find({ cashierId: req.user.id, status: 'open' }).value();
  if (!shift) return res.status(400).json({ error: 'You do not have an open shift.' });

  // Cash sales made during this shift, so the cashier can compare expected vs counted cash
  const cashSalesDuringShift = db.get('sales')
    .filter(s => s.cashierId === req.user.id && s.paymentMethod === 'cash' && new Date(s.createdAt) >= new Date(shift.openedAt))
    .value()
    .reduce((sum, s) => sum + s.amountPaid, 0);

  const closingCash = Number(req.body.closingCash) || 0;
  const expectedCash = shift.openingCash + cashSalesDuringShift;

  db.get('shifts').find({ id: shift.id }).assign({
    closedAt: new Date().toISOString(),
    closingCash,
    cashSalesDuringShift,
    expectedCash,
    variance: closingCash - expectedCash,
    status: 'closed'
  }).write();

  res.json(db.get('shifts').find({ id: shift.id }).value());
});

// Admin/manager: full shift history. Cashiers only see their own.
router.get('/', (req, res) => {
  let shifts = db.get('shifts').orderBy(['openedAt'], ['desc']).value();
  if (req.user.role === 'cashier') shifts = shifts.filter(s => s.cashierId === req.user.id);
  res.json(shifts);
});

module.exports = router;
