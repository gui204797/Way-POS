const express = require('express');
const { db, uuid } = require('../db/db');
const { verifyToken, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(verifyToken);

router.get('/', requireRole('admin', 'manager'), (req, res) => {
  res.json(db.get('expenses').orderBy(['createdAt'], ['desc']).value());
});

// A general business expense not tied to a supplier purchase (rent, electricity, transport...)
router.post('/', requireRole('admin', 'manager'), (req, res) => {
  const { description, amount, category } = req.body;
  if (!description || !amount) return res.status(400).json({ error: 'Description and amount are required.' });

  const expense = {
    id: uuid(),
    type: 'other',
    description,
    category: category || 'General',
    amount: Number(amount),
    supplierId: null,
    items: [],
    createdBy: req.user.id,
    createdByName: req.user.name,
    createdAt: new Date().toISOString()
  };
  db.get('expenses').push(expense).write();
  res.status(201).json(expense);
});

// Record a purchase FROM a supplier: receives stock into inventory, logs the cost as an
// expense, and (if not paid immediately) adds the amount to that supplier's payable balance.
router.post('/purchase', requireRole('admin', 'manager'), (req, res) => {
  const { supplierId, items, paymentStatus, paymentMethod, accountId, note } = req.body;
  if (!items || !items.length) return res.status(400).json({ error: 'Add at least one product to the purchase.' });

  const supplier = supplierId ? db.get('suppliers').find({ id: supplierId }).value() : null;
  let total = 0;
  const lineItems = [];

  for (const item of items) {
    const qty = Number(item.quantity);
    const unitCost = Number(item.unitCost);
    if (!qty || unitCost == null || isNaN(unitCost)) {
      return res.status(400).json({ error: 'Enter a quantity and cost for every line.' });
    }

    // Use the existing product if one was picked; otherwise find-or-create by the typed name
    let product = item.productId ? db.get('products').find({ id: item.productId }).value() : null;
    if (!product && item.productName) {
      const typedName = item.productName.trim();
      product = db.get('products').find(p => p.name.toLowerCase() === typedName.toLowerCase()).value();
      if (!product) {
        product = {
          id: uuid(),
          name: typedName,
          barcode: null,
          category: item.category || 'General',
          costPrice: unitCost,
          sellPrice: Number(item.sellPrice) || Math.round(unitCost * 1.3),
          stock: 0,
          minStock: 0,
          unit: item.unit || 'pcs',
          warehouseId: db.get('warehouses').first().value()?.id,
          isPerishable: false,
          expiryDate: null,
          image: null,
          createdAt: new Date().toISOString(),
          createdBy: req.user.id
        };
        db.get('products').push(product).write();
      }
    }
    if (!product) return res.status(400).json({ error: 'Each line needs either an existing product or a typed product name.' });

    total += qty * unitCost;
    lineItems.push({ productId: product.id, name: product.name, quantity: qty, unitCost, total: qty * unitCost });

    // receive the stock and update the product's cost price to the latest purchase price
    db.get('products').find({ id: product.id }).assign({ stock: product.stock + qty, costPrice: unitCost }).write();
    db.get('stockMovements').push({
      id: uuid(), productId: product.id, productName: product.name, type: 'in', quantity: qty,
      note: `Purchase from ${supplier ? supplier.name : 'supplier'}`, warehouseId: product.warehouseId,
      performedBy: req.user.id, performedByName: req.user.name, createdAt: new Date().toISOString()
    }).write();
  }

  const expense = {
    id: uuid(),
    type: 'purchase',
    description: `Purchase from ${supplier ? supplier.name : 'supplier'}`,
    category: 'Stock purchase',
    amount: total,
    supplierId: supplierId || null,
    supplierName: supplier ? supplier.name : null,
    items: lineItems,
    paymentStatus: paymentStatus === 'credit' ? 'credit' : 'paid',
    paymentMethod: paymentMethod || 'cash',
    accountId: paymentStatus === 'credit' ? null : (accountId || null),
    note: note || '',
    createdBy: req.user.id,
    createdByName: req.user.name,
    createdAt: new Date().toISOString()
  };
  db.get('expenses').push(expense).write();

  // If bought on credit, add to what we owe that supplier
  if (supplier && paymentStatus === 'credit') {
    db.get('suppliers').find({ id: supplier.id }).assign({ payable: (supplier.payable || 0) + total }).write();
  }

  res.status(201).json(expense);
});

router.delete('/:id', requireRole('admin'), (req, res) => {
  db.get('expenses').remove({ id: req.params.id }).write();
  res.json({ message: 'Expense removed.' });
});

module.exports = router;
