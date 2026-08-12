const express = require('express');
const { db } = require('../db/db');
const { verifyToken, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(verifyToken);

router.get('/summary', requireRole('admin', 'manager'), (req, res) => {
  const { from, to } = req.query;
  let sales = db.get('sales').value();
  if (from) sales = sales.filter(s => new Date(s.createdAt) >= new Date(from));
  if (to) sales = sales.filter(s => new Date(s.createdAt) <= new Date(to));

  const totalSales = sales.reduce((sum, s) => sum + s.total, 0);
  const totalReceived = sales.reduce((sum, s) => sum + s.amountPaid, 0);
  const outstanding = sales.reduce((sum, s) => sum + s.balance, 0);

  const products = db.get('products').value();
  let profit = 0;
  sales.forEach(s => s.items.forEach(li => {
    const p = products.find(pr => pr.id === li.productId);
    const cost = p ? p.costPrice : 0;
    profit += (li.unitPrice - cost) * li.quantity;
  }));

  const byMethod = {};
  sales.forEach(s => { byMethod[s.paymentMethod] = (byMethod[s.paymentMethod] || 0) + s.total; });

  const stockValue = products.reduce((sum, p) => sum + p.stock * p.costPrice, 0);

  // "Other" expenses only (rent, utilities, etc.) - purchases from suppliers are already
  // reflected inside `profit` via cost price, so they're not subtracted again here.
  let expenses = db.get('expenses').value();
  if (from) expenses = expenses.filter(e => new Date(e.createdAt) >= new Date(from));
  if (to) expenses = expenses.filter(e => new Date(e.createdAt) <= new Date(to));
  const otherExpenses = expenses.filter(e => e.type === 'other').reduce((sum, e) => sum + e.amount, 0);
  const purchaseExpenses = expenses.filter(e => e.type === 'purchase').reduce((sum, e) => sum + e.amount, 0);
  const netProfit = profit - otherExpenses;

  res.json({
    salesCount: sales.length,
    totalSales, totalReceived, outstanding, profit, byMethod, stockValue,
    otherExpenses, purchaseExpenses, netProfit
  });
});

router.get('/top-products', requireRole('admin', 'manager'), (req, res) => {
  const sales = db.get('sales').value();
  const tally = {};
  sales.forEach(s => s.items.forEach(li => {
    if (!tally[li.productId]) tally[li.productId] = { name: li.name, quantity: 0, revenue: 0 };
    tally[li.productId].quantity += li.quantity;
    tally[li.productId].revenue += li.total;
  }));
  const list = Object.values(tally).sort((a, b) => b.quantity - a.quantity).slice(0, 10);
  res.json(list);
});

router.get('/cashier-performance', requireRole('admin', 'manager'), (req, res) => {
  const sales = db.get('sales').value();
  const tally = {};
  sales.forEach(s => {
    if (!tally[s.cashierId]) tally[s.cashierId] = { name: s.cashierName, sales: 0, total: 0 };
    tally[s.cashierId].sales += 1;
    tally[s.cashierId].total += s.total;
  });
  res.json(Object.values(tally));
});

router.get('/account-balances', requireRole('admin', 'manager'), (req, res) => {
  const sales = db.get('sales').value();
  const expenses = db.get('expenses').value();
  const configured = db.get('settings.paymentAccounts').value() || [];

  // Cash is always tracked automatically; other accounts are whatever the owner set up in Settings
  const accounts = [{ id: 'cash', label: 'Cash', network: 'cash', accountNumber: null }, ...configured];

  const results = accounts.map(acc => {
    const moneyIn = sales
      .filter(s => acc.id === 'cash' ? s.paymentMethod === 'cash' : s.accountId === acc.id)
      .reduce((sum, s) => sum + s.amountPaid, 0);

    const moneyOut = expenses
      .filter(e => e.paymentStatus !== 'credit' && (acc.id === 'cash' ? e.paymentMethod === 'cash' : e.accountId === acc.id))
      .reduce((sum, e) => sum + e.amount, 0);

    return { id: acc.id, label: acc.label, network: acc.network, accountNumber: acc.accountNumber, moneyIn, moneyOut, balance: moneyIn - moneyOut };
  });

  res.json(results);
});

router.get('/by-customer', requireRole('admin', 'manager'), (req, res) => {
  const sales = db.get('sales').value();
  const customers = db.get('customers').value();
  const tally = {};
  sales.forEach(s => {
    const key = s.customerId || 'walk-in';
    if (!tally[key]) {
      const c = customers.find(c => c.id === s.customerId);
      tally[key] = { name: c ? c.name : 'Walk-in customer', sales: 0, total: 0 };
    }
    tally[key].sales += 1;
    tally[key].total += s.total;
  });
  res.json(Object.values(tally).sort((a, b) => b.total - a.total));
});

router.get('/by-category', requireRole('admin', 'manager'), (req, res) => {
  const sales = db.get('sales').value();
  const products = db.get('products').value();
  const tally = {};
  sales.forEach(s => s.items.forEach(li => {
    const p = products.find(pr => pr.id === li.productId);
    const cat = p ? p.category : 'General';
    if (!tally[cat]) tally[cat] = { category: cat, quantity: 0, revenue: 0 };
    tally[cat].quantity += li.quantity;
    tally[cat].revenue += li.total;
  }));
  res.json(Object.values(tally).sort((a, b) => b.revenue - a.revenue));
});

router.get('/purchases-by-supplier', requireRole('admin', 'manager'), (req, res) => {
  const expenses = db.get('expenses').filter({ type: 'purchase' }).value();
  const suppliers = db.get('suppliers').value();
  const tally = {};
  expenses.forEach(e => {
    const key = e.supplierId || 'unknown';
    if (!tally[key]) {
      const s = suppliers.find(s => s.id === e.supplierId);
      tally[key] = { name: s ? s.name : 'No supplier set', purchases: 0, total: 0 };
    }
    tally[key].purchases += 1;
    tally[key].total += e.amount;
  });
  res.json(Object.values(tally).sort((a, b) => b.total - a.total));
});

module.exports = router;
