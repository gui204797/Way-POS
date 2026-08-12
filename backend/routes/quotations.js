const express = require('express');
const { db, uuid } = require('../db/db');
const { verifyToken } = require('../middleware/auth');

const router = express.Router();
router.use(verifyToken);

router.get('/', (req, res) => {
  res.json(db.get('quotations').orderBy(['createdAt'], ['desc']).value());
});

router.post('/', (req, res) => {
  const { customerId, items, notes, validDays } = req.body;
  if (!items || !items.length) return res.status(400).json({ error: 'Add at least one item to the quote.' });

  let total = 0;
  const quoteItems = items.map(item => {
    const product = db.get('products').find({ id: item.productId }).value();
    const price = product ? product.sellPrice : Number(item.unitPrice) || 0;
    const lineTotal = price * item.quantity;
    total += lineTotal;
    return { productId: item.productId, name: product ? product.name : item.name, quantity: item.quantity, unitPrice: price, total: lineTotal };
  });

  const quote = {
    id: uuid(),
    quoteNo: 'QT-' + Date.now().toString().slice(-8),
    customerId: customerId || null,
    items: quoteItems,
    total,
    notes: notes || '',
    status: 'open',
    validUntil: new Date(Date.now() + (Number(validDays) || 7) * 86400000).toISOString(),
    createdBy: req.user.id,
    createdAt: new Date().toISOString()
  };
  db.get('quotations').push(quote).write();
  res.status(201).json(quote);
});

// Convert an accepted quote into an actual sale record (does not touch stock automatically -
// cashier should complete it through the POS screen so stock is deducted correctly)
router.put('/:id/status', (req, res) => {
  const { status } = req.body;
  const quote = db.get('quotations').find({ id: req.params.id }).value();
  if (!quote) return res.status(404).json({ error: 'Quote not found.' });
  db.get('quotations').find({ id: req.params.id }).assign({ status }).write();
  res.json({ message: 'Quote updated.' });
});

module.exports = router;
