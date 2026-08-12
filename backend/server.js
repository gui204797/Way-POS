require('dotenv').config();
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');

// Same reasoning as backend/db/db.js - uploaded files need a writable folder
// outside the app's own install location once packaged as a desktop app.
const uploadsDir = process.env.WAYPOS_DATA_DIR
  ? path.join(process.env.WAYPOS_DATA_DIR, 'uploads')
  : path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const app = express();
app.use(cors());
app.use(express.json());

const { requireActiveLicense } = require('./middleware/auth');

// --- API routes ---
app.use('/api/auth', require('./routes/auth'));
app.use('/api/license', require('./routes/license'));
app.use('/api/settings', require('./routes/settings')); // stays reachable so the lock screen can show business info + take an activation code

app.use('/api/users', requireActiveLicense, require('./routes/users'));
app.use('/api/products', requireActiveLicense, require('./routes/products'));
app.use('/api/stock', requireActiveLicense, require('./routes/stock'));
app.use('/api/sales', requireActiveLicense, require('./routes/sales'));
app.use('/api/quotations', requireActiveLicense, require('./routes/quotations'));
app.use('/api/customers', requireActiveLicense, require('./routes/customers'));
app.use('/api/suppliers', requireActiveLicense, require('./routes/suppliers'));
app.use('/api/taxes', requireActiveLicense, require('./routes/taxes'));
app.use('/api/expenses', requireActiveLicense, require('./routes/expenses'));
app.use('/api/shifts', requireActiveLicense, require('./routes/shifts'));
app.use('/api/menu', require('./routes/menu'));
app.use('/api/upload', requireActiveLicense, require('./routes/upload'));
app.use('/api/reports', requireActiveLicense, require('./routes/reports'));
app.use('/api/backup', requireActiveLicense, require('./routes/backup'));

app.get('/api/health', (req, res) => res.json({ status: 'ok', name: 'Way POS' }));

// Serve uploaded product images and business logo
app.use('/uploads', express.static(uploadsDir));

// --- Serve the frontend (so the whole app runs from one server) ---
const frontendPath = path.join(__dirname, '..', 'frontend');
app.use(express.static(frontendPath));

// Any unknown non-API route -> send the frontend (so refreshing a page works)
app.get(/^(?!\/api).*/, (req, res) => {
  res.sendFile(path.join(frontendPath, 'index.html'));
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log('====================================================');
  console.log(`  Way POS is running!`);
  console.log(`  Open this in your browser:  http://localhost:${PORT}`);
  console.log(`  To let phones/other laptops on the same WiFi connect,`);
  console.log(`  use your computer's local IP address instead of localhost.`);
  console.log('====================================================');
  require('./utils/telemetry').start();
});
