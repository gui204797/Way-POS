const express = require('express');
const { db, uuid } = require('../db/db');
const { verifyToken, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(verifyToken);

// Create a sale (the core POS checkout action)
router.post('/', (req, res) => {
  const { items, paymentMethod, paymentReference, accountId, customerId, delivery, amountPaid, salespersonId } = req.body;
  if (!items || !items.length) return res.status(400).json({ error: 'Cart is empty.' });
  if (!paymentMethod) return res.status(400).json({ error: 'Select a payment method.' });

  const salesOptions = db.get('settings.salesOptions').value() || {};
  if (salesOptions.requireSalesperson && !salespersonId) {
    return res.status(400).json({ error: 'Select a salesperson before completing this sale.' });
  }

  let total = 0;
  const saleItems = [];
  const blockInsufficientStock = !!db.get('settings.blockInsufficientStock').value();

  // Validate stock and build sale line items
  for (const item of items) {
    const product = db.get('products').find({ id: item.productId }).value();
    if (!product) return res.status(404).json({ error: `Product not found: ${item.productId}` });
    if (blockInsufficientStock && product.stock < item.quantity) {
      return res.status(400).json({ error: `Not enough stock for ${product.name}. Available: ${product.stock}` });
    }
    const lineTotal = product.sellPrice * item.quantity;
    total += lineTotal;
    const defaultCommission = db.get('settings.salesOptions.defaultCommissionPct').value() || 0;
    const defaultCommissionBase = db.get('settings.salesOptions.defaultCommissionBase').value() || 'sellPrice';
    const commissionPct = product.commissionPct || defaultCommission;
    const commissionBase = product.commissionPct ? (product.commissionBase || 'sellPrice') : defaultCommissionBase;
    const commissionBaseAmount = commissionBase === 'costPrice' ? product.costPrice * item.quantity : lineTotal;
    const commissionEarned = commissionBaseAmount * (commissionPct / 100);
    saleItems.push({
      productId: product.id, name: product.name, quantity: item.quantity,
      unitPrice: product.sellPrice, total: lineTotal, commissionEarned
    });
  }

  // If paying by debt, a customer must be selected
  if (paymentMethod === 'debt' && !customerId) {
    return res.status(400).json({ error: 'Select a customer to record this sale as debt.' });
  }

  // Deduct stock and log movements
  saleItems.forEach(li => {
    const product = db.get('products').find({ id: li.productId }).value();
    db.get('products').find({ id: li.productId }).assign({ stock: product.stock - li.quantity }).write();
    db.get('stockMovements').push({
      id: uuid(), productId: li.productId, productName: li.name, type: 'out', quantity: li.quantity,
      note: 'Sale', warehouseId: product.warehouseId, performedBy: req.user.id, performedByName: req.user.name,
      createdAt: new Date().toISOString()
    }).write();
  });

  const paid = paymentMethod === 'debt' ? 0 : (amountPaid != null ? Number(amountPaid) : total);
  const account = accountId ? (db.get('settings.paymentAccounts').value() || []).find(a => a.id === accountId) : null;
  const sale = {
    id: uuid(),
    receiptNo: 'WP-' + Date.now().toString().slice(-8),
    items: saleItems,
    total,
    paymentMethod,
    paymentReference: paymentReference || '',
    accountId: account ? account.id : null,
    accountLabel: account ? `${account.label} (${account.accountNumber})` : null,
    amountPaid: paid,
    balance: total - paid,
    customerId: customerId || null,
    salespersonId: salespersonId || null,
    commissionTotal: saleItems.reduce((s, li) => s + (li.commissionEarned || 0), 0),
    delivery: delivery ? { address: delivery.address || '', status: 'pending', fee: Number(delivery.fee) || 0 } : null,
    cashierId: req.user.id,
    cashierName: req.user.name,
    createdAt: new Date().toISOString()
  };
  db.get('sales').push(sale).write();

  // If sold on debt or underpaid, add balance to customer's debt
  if (customerId && sale.balance > 0) {
    const customer = db.get('customers').find({ id: customerId }).value();
    if (customer) {
      db.get('customers').find({ id: customerId }).assign({ debt: (customer.debt || 0) + sale.balance }).write();
    }
  }

  res.status(201).json(sale);
});

router.get('/', (req, res) => {
  const { from, to } = req.query;
  let sales = db.get('sales').orderBy(['createdAt'], ['desc']).value();
  if (from) sales = sales.filter(s => new Date(s.createdAt) >= new Date(from));
  if (to) sales = sales.filter(s => new Date(s.createdAt) <= new Date(to));
  res.json(sales);
});

router.get('/:id', (req, res) => {
  const sale = db.get('sales').find({ id: req.params.id }).value();
  if (!sale) return res.status(404).json({ error: 'Sale not found.' });
  res.json(sale);
});

// Admin only: permanently clear all sales, expenses/purchases, and stock movement
// history. Product, customer and supplier records (and current stock levels) are kept -
// this resets the transaction log, not your inventory or accounts.
router.delete('/all', requireRole('admin'), (req, res) => {
  db.set('sales', []).write();
  db.set('expenses', []).write();
  db.set('stockMovements', []).write();
  res.json({ message: 'Sales, purchases and stock history have been cleared.' });
});

// Mark a delivery as completed
router.put('/:id/delivery-status', (req, res) => {
  const sale = db.get('sales').find({ id: req.params.id }).value();
  if (!sale || !sale.delivery) return res.status(404).json({ error: 'No delivery on this sale.' });
  db.get('sales').find({ id: req.params.id }).assign({ delivery: { ...sale.delivery, status: req.body.status } }).write();
  res.json({ message: 'Delivery status updated.' });
});

module.exports = router;
