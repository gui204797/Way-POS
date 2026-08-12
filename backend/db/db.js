// Way POS - simple file-based database (no server/database install needed)
// Uses lowdb: everything is stored in backend/data/waypos.json
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const uuid = () => crypto.randomUUID();
const low = require('lowdb');
const FileSync = require('lowdb/adapters/FileSync');

// Where the database file lives. When running as a packaged desktop app,
// electron/main.js sets WAYPOS_DATA_DIR to the OS's proper per-user app-data
// folder (e.g. ~/Library/Application Support/Way POS on Mac, %APPDATA%\Way POS
// on Windows) - installed apps generally can't (and shouldn't) write inside
// their own install folder. When running as a plain `node server.js` (local
// dev, or a normal web/VPS deployment), it falls back to a `data` folder next
// to the backend, same as before.
const dataDir = process.env.WAYPOS_DATA_DIR
  ? path.join(process.env.WAYPOS_DATA_DIR, 'data')
  : path.join(__dirname, '..', 'data');
const dbFile = path.join(dataDir, 'waypos.json');

const fs = require('fs');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const adapter = new FileSync(dbFile);
const db = low(adapter);

db.defaults({
  settings: {
    businessName: process.env.BUSINESS_NAME || 'My Business',
    businessCategory: 'general',
    businessAddress: '',
    businessPhone: '',
    contactEmail: '',
    region: 'TZ',
    // Stored as a preference for now - the interface itself is English-only in this
    // build, so changing this doesn't translate the UI yet. It's here so a real
    // translation pass later has a real setting to read from.
    language: 'en',
    currency: process.env.CURRENCY || 'TZS',
    plan: 'free', // 'free' or 'premium'
    receiptFooter: 'Asante kwa kununua nasi!',
    logoUrl: null, // shown only on printed receipts, not in the app's own branding
    paymentAccounts: [], // named mobile money numbers / bank accounts (see routes/settings.js)
    menuImageUrl: null, // optional single "photo of the menu" shown on the public digital menu
    blockInsufficientStock: false, // shared by Products/Stock/Sales gear-icon pages
    customerOptions: { defaultDebtLimit: 0, printReceipt: false, printAutomatically: false, printerName: '', format: 'plain' },
    productOptions: { autoCodeDigits: 6, quickRegistration: true, allowDuplicateCodes: false, autoPrice: false, defaultMarkupPct: 0 },
    salesOptions: {
      requireSalesperson: false,
      printReceiptAutomatically: false,
      printOrderAutomatically: false,
      showSuccessScreen: true,
      defaultCommissionPct: 0,
      defaultCommissionBase: 'sellPrice',
      maxChangeAllowed: 0,
      // Hardware-dependent settings below are stored for future use - this build
      // doesn't yet talk to serial scales or cash drawer hardware directly.
      scaleBarcodeEnabled: false,
      directScaleCommEnabled: false,
      cashDrawerCommand: '#27,#118,#140'
    },
    registerOptions: {
      openingMode: 'enter_amount', // 'enter_amount' | 'zero' | 'carry_over'
      requireClosingBalance: true,
      generateCsvExport: false,
      autoReportOnClose: true,
      closeBy: 'total', // 'total' | 'payment_method'
      reportPrinterName: '',
      reportFormat: 'plain',
      emailReport: false,
      emailReportTo: '',
      emailReportSubjectStore: ''
    },
    license: { trialStartedAt: null, activatedUntil: null } // see routes/license.js
  },
  users: [],
  warehouses: [],
  products: [],
  stockMovements: [],
  customers: [],
  suppliers: [],
  taxes: [],
  sales: [],
  quotations: [],
  expenses: [],
  shifts: [],
  menuItems: [],
  menuOrders: [],
  managerCodes: [],
  paymentMethods: [
    { id: 'cash', name: 'Cash' },
    { id: 'mpesa', name: 'M-Pesa' },
    { id: 'tigopesa', name: 'Tigo Pesa' },
    { id: 'airtelmoney', name: 'Airtel Money' },
    { id: 'halopesa', name: 'HaloPesa' },
    { id: 'bank', name: 'Bank Transfer' },
    { id: 'card', name: 'Card' },
    { id: 'store_credit', name: 'Store Credit' },
    { id: 'debt', name: 'Debt / Pay Later' }
  ]
}).write();

// Seed a default warehouse
if (db.get('warehouses').size().value() === 0) {
  db.get('warehouses').push({
    id: uuid(),
    name: 'Main Warehouse',
    location: 'Head Office',
    createdAt: new Date().toISOString()
  }).write();
}

// No default admin is seeded anymore - the frontend shows a "Create your admin
// account" setup screen the first time the app runs (see /api/setup routes in auth.js).

module.exports = { db, uuid, dbFile };
