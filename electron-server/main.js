// Way Server - the database/admin-utility app.
// Starts the same shared backend Way Admin uses (whichever app opens first
// wins - see electron-admin/main.js for the same check in reverse), and
// additionally exposes real database maintenance tools: backup, restore,
// repair, reset, and basic system info - all operating directly on the
// JSON database file, since that's genuinely all "the database" is here.

const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');

process.env.WAYPOS_DATA_DIR = app.getPath('userData');
process.env.PORT = process.env.PORT || '4000';

// In dev, backend/ sits one level up (sibling of this electron-server folder).
// When packaged, electron-builder copies it into the resources folder instead
// (see the "extraResources" entry in package.json) - so check both locations
// and use whichever actually exists, rather than assuming one layout.
function resolveBackendDir() {
  const devPath = path.join(__dirname, '..', 'backend');
  if (fs.existsSync(path.join(devPath, 'server.js'))) return devPath;
  const packagedPath = path.join(process.resourcesPath || '', 'backend');
  if (fs.existsSync(path.join(packagedPath, 'server.js'))) return packagedPath;
  throw new Error('Could not find the Way POS backend (looked in:\n' + devPath + '\n' + packagedPath + ')');
}
const backendDir = resolveBackendDir();

function dataDir() { return path.join(process.env.WAYPOS_DATA_DIR, 'data'); }
function dbFile() { return path.join(dataDir(), 'waypos.json'); }
function uploadsDir() { return path.join(process.env.WAYPOS_DATA_DIR, 'uploads'); }

function isServerUp() {
  return new Promise(resolve => {
    const req = http.get(`http://localhost:${process.env.PORT}/api/health`, res => resolve(res.statusCode === 200));
    req.on('error', () => resolve(false));
    req.setTimeout(800, () => { req.destroy(); resolve(false); });
  });
}

async function ensureBackendRunning() {
  const up = await isServerUp();
  if (!up) {
    require(path.join(backendDir, 'server.js'));
    await new Promise(r => setTimeout(r, 700));
  }
}

function readDb() {
  if (!fs.existsSync(dbFile())) return null;
  return JSON.parse(fs.readFileSync(dbFile(), 'utf-8'));
}
function writeDb(obj) {
  fs.writeFileSync(dbFile(), JSON.stringify(obj, null, 2), 'utf-8');
}

// ---- IPC: system info shown on the Overview screen ----
ipcMain.handle('server:getInfo', async () => {
  const db = readDb();
  return {
    computerName: os.hostname(),
    dataDir: dataDir(),
    port: process.env.PORT,
    businessName: db?.settings?.businessName || '(not set up yet)',
    deviceId: db?.settings?.deviceId || null,
    version: require('./package.json').version || '1.0.0',
    serverUp: await isServerUp()
  };
});

// ---- IPC: backup - copies the database file + uploads folder into a zip-free plain folder ----
ipcMain.handle('server:backup', async () => {
  const result = await dialog.showOpenDialog({
    title: 'Choose where to save the backup',
    properties: ['openDirectory', 'createDirectory']
  });
  if (result.canceled || !result.filePaths[0]) return { canceled: true };

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const destDir = path.join(result.filePaths[0], `WayPOS-Backup-${stamp}`);
  fs.mkdirSync(destDir, { recursive: true });

  if (fs.existsSync(dbFile())) fs.copyFileSync(dbFile(), path.join(destDir, 'waypos.json'));
  if (fs.existsSync(uploadsDir())) fs.cpSync(uploadsDir(), path.join(destDir, 'uploads'), { recursive: true });

  return { canceled: false, path: destDir };
});

// ---- IPC: restore - replaces the current database with one from a backup folder ----
ipcMain.handle('server:restore', async () => {
  const result = await dialog.showOpenDialog({
    title: 'Select a Way POS backup folder',
    properties: ['openDirectory']
  });
  if (result.canceled || !result.filePaths[0]) return { canceled: true };

  const src = result.filePaths[0];
  const srcDbFile = path.join(src, 'waypos.json');
  if (!fs.existsSync(srcDbFile)) {
    return { canceled: false, error: 'That folder does not contain a waypos.json backup file.' };
  }

  const confirm = await dialog.showMessageBox({
    type: 'warning',
    buttons: ['Cancel', 'Restore and overwrite current data'],
    defaultId: 0,
    cancelId: 0,
    message: 'This replaces all current data with the backup.',
    detail: 'This cannot be undone. Make sure you have a recent backup of the current data first if you need it.'
  });
  if (confirm.response !== 1) return { canceled: true };

  fs.copyFileSync(srcDbFile, dbFile());
  const srcUploads = path.join(src, 'uploads');
  if (fs.existsSync(srcUploads)) {
    fs.rmSync(uploadsDir(), { recursive: true, force: true });
    fs.cpSync(srcUploads, uploadsDir(), { recursive: true });
  }
  return { canceled: false, success: true };
});

// ---- IPC: repair - validates the JSON file and fixes obvious structural problems ----
ipcMain.handle('server:repair', async () => {
  try {
    if (!fs.existsSync(dbFile())) return { success: false, message: 'No database file found yet - nothing to repair.' };
    const raw = fs.readFileSync(dbFile(), 'utf-8');
    let obj;
    try {
      obj = JSON.parse(raw);
    } catch (parseErr) {
      // Corrupted JSON - try to salvage by truncating to the last valid closing brace
      const lastBrace = raw.lastIndexOf('}');
      if (lastBrace === -1) throw new Error('File is not recoverable JSON.');
      obj = JSON.parse(raw.slice(0, lastBrace + 1));
    }
    // Make sure every expected top-level collection exists (fills in anything missing)
    const required = ['users', 'products', 'customers', 'suppliers', 'taxes', 'sales', 'expenses',
      'stockMovements', 'warehouses', 'quotations', 'shifts', 'menuItems', 'menuOrders'];
    let fixedCount = 0;
    required.forEach(key => { if (!Array.isArray(obj[key])) { obj[key] = []; fixedCount++; } });
    if (typeof obj.settings !== 'object' || obj.settings === null) { obj.settings = {}; fixedCount++; }
    writeDb(obj);
    return { success: true, message: fixedCount ? `Repaired ${fixedCount} missing section(s).` : 'Database checked out fine - nothing needed fixing.' };
  } catch (err) {
    return { success: false, message: 'Could not repair automatically: ' + err.message + '. Please restore from a backup instead.' };
  }
});

// ---- IPC: reset - deletes chosen categories of data, keeps the rest ----
ipcMain.handle('server:reset', async (event, selections) => {
  const db = readDb();
  if (!db) return { success: false, message: 'No database found.' };

  const confirm = await dialog.showMessageBox({
    type: 'warning',
    buttons: ['Cancel', 'Delete selected data'],
    defaultId: 0,
    cancelId: 0,
    message: 'This permanently deletes the selected data.',
    detail: 'This cannot be undone.'
  });
  if (confirm.response !== 1) return { canceled: true };

  if (selections.transactions) { db.sales = []; db.expenses = []; db.stockMovements = []; db.shifts = []; db.quotations = []; }
  if (selections.settings) {
    db.settings = { ...db.settings, businessName: 'My Business', receiptFooter: '', logoUrl: null, plan: 'free' };
  }
  if (selections.products) { db.products = []; db.taxes = []; }
  if (selections.customersSuppliers) { db.customers = []; db.suppliers = []; }
  if (selections.menu) { db.menuItems = []; db.menuOrders = []; }

  writeDb(db);
  return { success: true };
});

ipcMain.handle('server:openDataFolder', () => { shell.openPath(dataDir()); });

function createWindow() {
  const win = new BrowserWindow({
    width: 860,
    height: 640,
    resizable: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    title: 'Way Server',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true
    }
  });
  win.loadFile(path.join(__dirname, 'server-ui', 'index.html'));
}

app.whenReady().then(async () => {
  await ensureBackendRunning();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
