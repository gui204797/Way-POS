const express = require('express');
const { db, uuid } = require('../db/db');
const { verifyToken, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(verifyToken);

// --- Warehouses ---
router.get('/warehouses', (req, res) => res.json(db.get('warehouses').value()));

router.post('/warehouses', requireRole('admin'), (req, res) => {
  const { name, location } = req.body;
  if (!name) return res.status(400).json({ error: 'Warehouse name is required.' });
  const wh = { id: uuid(), name, location: location || '', createdAt: new Date().toISOString() };
  db.get('warehouses').push(wh).write();
  res.status(201).json(wh);
});

router.delete('/warehouses/:id', requireRole('admin'), (req, res) => {
  db.get('warehouses').remove({ id: req.params.id }).write();
  res.json({ message: 'Warehouse removed.' });
});

// --- Stock movements: receiving stock, transferring, adjusting ---
// Admin AND manager can do this (this is "managing stock", not editing the product record itself)
router.get('/movements', requireRole('admin', 'manager'), (req, res) => {
  res.json(db.get('stockMovements').orderBy(['createdAt'], ['desc']).take(200).value());
});

router.post('/movements', requireRole('admin', 'manager'), (req, res) => {
  const { productId, type, quantity, note, warehouseId } = req.body;
  if (!productId || !type || !quantity) return res.status(400).json({ error: 'Product, type and quantity are required.' });

  const product = db.get('products').find({ id: productId }).value();
  if (!product) return res.status(404).json({ error: 'Product not found.' });

  const qty = Number(quantity);
  let newStock = product.stock;
  if (type === 'in') newStock += qty;
  else if (type === 'out') newStock -= qty;
  else if (type === 'adjustment') newStock = qty;
  else return res.status(400).json({ error: "Type must be 'in', 'out' or 'adjustment'." });

  if (newStock < 0) return res.status(400).json({ error: 'Not enough stock for this action.' });

  db.get('products').find({ id: productId }).assign({ stock: newStock, warehouseId: warehouseId || product.warehouseId }).write();

  const movement = {
    id: uuid(), productId, productName: product.name, type, quantity: qty,
    note: note || '', warehouseId: warehouseId || product.warehouseId,
    performedBy: req.user.id, performedByName: req.user.name,
    createdAt: new Date().toISOString()
  };
  db.get('stockMovements').push(movement).write();
  res.status(201).json(movement);
});

module.exports = router;
