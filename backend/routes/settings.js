const express = require('express');
const { db, uuid } = require('../db/db');
const { verifyToken, requireRole } = require('../middleware/auth');

const router = express.Router();

// Public: the login/signup screens need the currency/business name before anyone is logged in
router.get('/', (req, res) => res.json(db.get('settings').value()));
router.get('/payment-methods', (req, res) => res.json(db.get('paymentMethods').value()));

router.put('/', verifyToken, requireRole('admin'), (req, res) => {
  const { businessName, currency, receiptFooter, plan, logoUrl, menuImageUrl, businessCategory, businessAddress, region, language, blockInsufficientStock, customerOptions, registerOptions, productOptions, salesOptions } = req.body;
  const updates = {};
  if (businessName !== undefined) updates.businessName = businessName;
  if (currency !== undefined) updates.currency = currency;
  if (receiptFooter !== undefined) updates.receiptFooter = receiptFooter;
  if (plan !== undefined) updates.plan = plan;
  if (logoUrl !== undefined) updates.logoUrl = logoUrl;
  if (menuImageUrl !== undefined) updates.menuImageUrl = menuImageUrl;
  if (businessCategory !== undefined) updates.businessCategory = businessCategory;
  if (businessAddress !== undefined) updates.businessAddress = businessAddress;
  if (region !== undefined) updates.region = region;
  if (language !== undefined) updates.language = language;
  if (blockInsufficientStock !== undefined) updates.blockInsufficientStock = !!blockInsufficientStock;
  db.get('settings').assign(updates).write();
  // Nested groups: merge instead of overwrite so a partial save from one settings
  // page doesn't wipe fields set from a different page.
  if (customerOptions) db.get('settings.customerOptions').assign(customerOptions).write();
  if (salesOptions) db.get('settings.salesOptions').assign(salesOptions).write();
  if (registerOptions) db.get('settings.registerOptions').assign(registerOptions).write();
  if (productOptions) db.get('settings.productOptions').assign(productOptions).write();
  res.json(db.get('settings').value());
});

// --- Payment accounts: named mobile money numbers / bank accounts the business owns.
// A cashier picks one of these at checkout so sales/purchases can be traced to the
// exact account, and the dashboard can show each account's running balance.
router.get('/payment-accounts', verifyToken, (req, res) => {
  res.json(db.get('settings.paymentAccounts').value() || []);
});

router.post('/payment-accounts', verifyToken, requireRole('admin'), (req, res) => {
  const { label, network, accountNumber } = req.body;
  if (!label || !network || !accountNumber) return res.status(400).json({ error: 'Label, network and account/phone number are required.' });
  const account = { id: uuid(), label, network, accountNumber };
  const list = db.get('settings.paymentAccounts').value() || [];
  db.get('settings').assign({ paymentAccounts: [...list, account] }).write();
  res.status(201).json(account);
});

router.delete('/payment-accounts/:id', verifyToken, requireRole('admin'), (req, res) => {
  const list = (db.get('settings.paymentAccounts').value() || []).filter(a => a.id !== req.params.id);
  db.get('settings').assign({ paymentAccounts: list }).write();
  res.json({ message: 'Account removed.' });
});

module.exports = router;
