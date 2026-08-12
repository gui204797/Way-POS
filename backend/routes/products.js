const express = require('express');
const { db, uuid } = require('../db/db');
const { verifyToken, requireRole, requireProductEditPermission } = require('../middleware/auth');

const router = express.Router();
router.use(verifyToken);

// Anyone logged in can view products (POS screen needs this)
router.get('/', (req, res) => {
  res.json(db.get('products').value());
});

router.get('/low-stock', (req, res) => {
  const products = db.get('products').filter(p => p.stock <= (p.minStock || 0)).value();
  res.json(products);
});

router.get('/expiring', (req, res) => {
  const days = Number(req.query.days) || 30;
  const cutoff = Date.now() + days * 86400000;
  const products = db.get('products')
    .filter(p => p.expiryDate && new Date(p.expiryDate).getTime() <= cutoff)
    .value();
  res.json(products);
});

router.get('/barcode/:code', (req, res) => {
  const product = db.get('products').find({ barcode: req.params.code }).value();
  if (!product) return res.status(404).json({ error: 'No product with that barcode.' });
  res.json(product);
});

// Add / edit / delete require admin, or manager + valid unlock code
router.post('/', requireRole('admin', 'manager'), requireProductEditPermission, (req, res) => {
  const { name, barcode, category, costPrice, sellPrice, stock, minStock, unit, warehouseId, expiryDate, isPerishable, image,
    taxRate, supplierId, supplierRefCode, commissionPct, commissionBase, scaleLabelMode, soldByWeight,
    loyaltyRedeemable, loyaltyPointsRequired, bundleItems } = req.body;

  const productOptions = db.get('settings.productOptions').value() || {};
  let finalBarcode = barcode || null;
  let finalSellPrice = sellPrice;

  // Auto-generate a code if the field was left blank, using the configured digit length
  if (!finalBarcode) {
    const digits = productOptions.autoCodeDigits || 6;
    const max = Math.pow(10, digits);
    let candidate;
    do { candidate = String(Math.floor(Math.random() * max)).padStart(digits, '0'); }
    while (db.get('products').find({ barcode: candidate }).value());
    finalBarcode = candidate;
  } else if (!productOptions.allowDuplicateCodes && db.get('products').find({ barcode: finalBarcode }).value()) {
    return res.status(400).json({ error: 'A product with this code already exists. Turn on "allow duplicate codes" in Product options if you sell variants under the same code.' });
  }

  // Auto-calculate the sell price from cost + markup, if that's turned on and no price was typed
  if ((finalSellPrice === undefined || finalSellPrice === null || finalSellPrice === '') && productOptions.autoPrice && costPrice) {
    const markup = productOptions.defaultMarkupPct || 0;
    finalSellPrice = Number(costPrice) * (1 + markup / 100);
  }

  if (!name || finalSellPrice == null || finalSellPrice === '') return res.status(400).json({ error: 'Name and selling price are required.' });

  const product = {
    id: uuid(),
    name,
    barcode: finalBarcode,
    category: category || 'General',
    costPrice: Number(costPrice) || 0,
    sellPrice: Number(finalSellPrice),
    stock: Number(stock) || 0,
    minStock: Number(minStock) || 0,
    unit: unit || 'pcs',
    warehouseId: warehouseId || db.get('warehouses').first().value()?.id,
    isPerishable: !!isPerishable,
    expiryDate: expiryDate || null,
    image: image || null,
    taxRate: taxRate != null ? Number(taxRate) : 0,
    supplierId: supplierId || null,
    supplierRefCode: supplierRefCode || null,
    commissionPct: commissionPct != null ? Number(commissionPct) : 0,
    commissionBase: commissionBase || 'sellPrice',
    scaleLabelMode: scaleLabelMode || 'off',
    soldByWeight: !!soldByWeight,
    loyaltyRedeemable: !!loyaltyRedeemable,
    loyaltyPointsRequired: loyaltyPointsRequired != null ? Number(loyaltyPointsRequired) : 0,
    bundleItems: Array.isArray(bundleItems) ? bundleItems : [],
    createdAt: new Date().toISOString(),
    createdBy: req.user.id
  };
  db.get('products').push(product).write();
  res.status(201).json(product);
});

router.put('/:id', requireRole('admin', 'manager'), requireProductEditPermission, (req, res) => {
  const product = db.get('products').find({ id: req.params.id }).value();
  if (!product) return res.status(404).json({ error: 'Product not found.' });

  const fields = ['name', 'barcode', 'category', 'costPrice', 'sellPrice', 'stock', 'minStock', 'unit', 'warehouseId', 'expiryDate', 'isPerishable', 'image',
    'taxRate', 'supplierId', 'supplierRefCode', 'commissionPct', 'commissionBase', 'scaleLabelMode', 'soldByWeight',
    'loyaltyRedeemable', 'loyaltyPointsRequired', 'bundleItems'];
  const updates = {};
  fields.forEach(f => { if (req.body[f] !== undefined) updates[f] = req.body[f]; });

  db.get('products').find({ id: req.params.id }).assign(updates).write();
  res.json(db.get('products').find({ id: req.params.id }).value());
});

router.delete('/:id', requireRole('admin', 'manager'), requireProductEditPermission, (req, res) => {
  const product = db.get('products').find({ id: req.params.id }).value();
  if (!product) return res.status(404).json({ error: 'Product not found.' });
  db.get('products').remove({ id: req.params.id }).write();
  res.json({ message: 'Product deleted.' });
});

// Print a barcode label (returns label data; actual printing is done in the browser)
router.get('/:id/label', (req, res) => {
  const product = db.get('products').find({ id: req.params.id }).value();
  if (!product) return res.status(404).json({ error: 'Product not found.' });
  const settings = db.get('settings').value();
  res.json({
    name: product.name,
    barcode: product.barcode,
    price: product.sellPrice,
    currency: settings.currency
  });
});

module.exports = router;
