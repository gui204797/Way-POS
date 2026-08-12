const express = require('express');
const { db, uuid } = require('../db/db');
const { verifyToken, requireRole, requireActiveLicense } = require('../middleware/auth');

const router = express.Router();

// --- Public endpoints: no login needed, this is what a customer's phone hits after
// scanning the QR code. Kept outside requireActiveLicense too, on purpose - a locked
// subscription shouldn't strand a customer mid-order at the table.
router.get('/public', (req, res) => {
  const settings = db.get('settings').value();
  const items = db.get('menuItems').filter({ available: true }).value();
  res.json({
    businessName: settings.businessName,
    logoUrl: settings.logoUrl,
    menuImageUrl: settings.menuImageUrl,
    currency: settings.currency,
    items
  });
});

router.post('/public/order', (req, res) => {
  const { tableNumber, items, customerNote } = req.body;
  if (!items || !items.length) return res.status(400).json({ error: 'Add at least one item to your order.' });

  const menuItems = db.get('menuItems').value();
  let total = 0;
  const orderItems = items.map(i => {
    const item = menuItems.find(m => m.id === i.itemId);
    if (!item) return null;
    const lineTotal = item.price * i.quantity;
    total += lineTotal;
    return { itemId: item.id, name: item.name, quantity: i.quantity, unitPrice: item.price, total: lineTotal };
  }).filter(Boolean);

  if (!orderItems.length) return res.status(400).json({ error: 'Could not find those menu items.' });

  const order = {
    id: uuid(),
    orderNo: 'ORD-' + Date.now().toString().slice(-8),
    tableNumber: tableNumber || null,
    items: orderItems,
    total,
    customerNote: customerNote || '',
    status: 'pending', // pending -> preparing -> ready -> served (or cancelled)
    createdAt: new Date().toISOString()
  };
  db.get('menuOrders').push(order).write();
  res.status(201).json(order);
});

// --- Staff endpoints: managing menu items and the incoming order queue
router.use(verifyToken);

router.get('/items', (req, res) => res.json(db.get('menuItems').value()));

router.post('/items', requireActiveLicense, requireRole('admin', 'manager'), (req, res) => {
  const { name, description, price, image, category } = req.body;
  if (!name || price == null) return res.status(400).json({ error: 'Name and price are required.' });
  const item = {
    id: uuid(), name, description: description || '', price: Number(price),
    image: image || null, category: category || 'Menu', available: true,
    createdAt: new Date().toISOString()
  };
  db.get('menuItems').push(item).write();
  res.status(201).json(item);
});

router.put('/items/:id', requireActiveLicense, requireRole('admin', 'manager'), (req, res) => {
  const item = db.get('menuItems').find({ id: req.params.id }).value();
  if (!item) return res.status(404).json({ error: 'Menu item not found.' });
  const fields = ['name', 'description', 'price', 'image', 'category', 'available'];
  const updates = {};
  fields.forEach(f => { if (req.body[f] !== undefined) updates[f] = req.body[f]; });
  db.get('menuItems').find({ id: req.params.id }).assign(updates).write();
  res.json(db.get('menuItems').find({ id: req.params.id }).value());
});

router.delete('/items/:id', requireActiveLicense, requireRole('admin', 'manager'), (req, res) => {
  db.get('menuItems').remove({ id: req.params.id }).write();
  res.json({ message: 'Menu item removed.' });
});

router.get('/orders', requireActiveLicense, (req, res) => {
  res.json(db.get('menuOrders').orderBy(['createdAt'], ['desc']).value());
});

router.put('/orders/:id/status', requireActiveLicense, (req, res) => {
  const { status } = req.body;
  const order = db.get('menuOrders').find({ id: req.params.id }).value();
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  db.get('menuOrders').find({ id: req.params.id }).assign({ status }).write();
  res.json({ message: 'Order updated.' });
});

module.exports = router;
