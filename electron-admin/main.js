// Way Admin - the day-to-day POS app (Sales, Products, Customers, Reports...).
// Shares the same backend as Way Server. Whichever of the two apps opens
// first starts the backend; the other one detects it's already running and
// just opens its window pointed at the same local server.
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');

process.env.WAYPOS_DATA_DIR = app.getPath('userData');
process.env.PORT = process.env.PORT || '4000';

// See electron-server/main.js for why this checks two locations - same
// backend, same reasoning, both apps need to find it the same way.
function resolveBackendDir() {
  const devPath = path.join(__dirname, '..', 'backend');
  if (fs.existsSync(path.join(devPath, 'server.js'))) return devPath;
  const packagedPath = path.join(process.resourcesPath || '', 'backend');
  if (fs.existsSync(path.join(packagedPath, 'server.js'))) return packagedPath;
  throw new Error('Could not find the Way POS backend (looked in:\n' + devPath + '\n' + packagedPath + ')');
}
const backendDir = resolveBackendDir();

function isServerUp() {
  return new Promise(resolve => {
    const req = http.get(`http://localhost:${process.env.PORT}/api/health`, res => {
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(800, () => { req.destroy(); resolve(false); });
  });
}

async function ensureBackendRunning() {
  const up = await isServerUp();
  if (up) return true;
  try {
    require(path.join(backendDir, 'server.js'));
    // give it a moment to bind the port before we load the window
    await new Promise(r => setTimeout(r, 900));
    return await isServerUp();
  } catch (err) {
    console.error('Failed to start the Way POS backend:', err);
    return false;
  }
}

function notRunningHtml() {
  return `data:text/html;charset=utf-8,${encodeURIComponent(`
    <html><head><title>Way Admin</title></head>
    <body style="margin:0;font-family:-apple-system,'Segoe UI',sans-serif;background:#15171C;color:#fff;
      display:flex;align-items:center;justify-content:center;height:100vh;text-align:center;">
      <div style="max-width:380px;padding:30px;">
        <div style="width:52px;height:52px;border-radius:14px;background:linear-gradient(145deg,#FF6A3D,#ff8a5f);
          display:flex;align-items:center;justify-content:center;font-weight:800;font-size:22px;margin:0 auto 18px;">W</div>
        <h2 style="margin:0 0 10px;">Way Server isn't running yet</h2>
        <p style="color:#A6ABB8;font-size:13.5px;line-height:1.6;margin:0 0 22px;">
          Way Admin tried to start things on its own but couldn't. Try opening the
          <strong>Way Server</strong> app from your desktop directly, then come back here -
          or just try again below.
        </p>
        <button onclick="location.reload()" style="padding:12px 22px;border-radius:11px;border:none;
          background:#FF6A3D;color:#fff;font-weight:700;font-size:13.5px;cursor:pointer;">Try again</button>
      </div>
    </body></html>
  `)}`;
}

function createWindow(backendOk) {
  const win = new BrowserWindow({
    width: 1320,
    height: 840,
    icon: path.join(__dirname, 'build', 'icon.png'),
    title: 'Way Admin',
    webPreferences: { contextIsolation: true }
  });
  if (backendOk) {
    win.loadURL(`http://localhost:${process.env.PORT}/login.html`);
  } else {
    win.loadURL(notRunningHtml());
  }
  return win;
}

app.whenReady().then(async () => {
  const backendOk = await ensureBackendRunning();
  createWindow(backendOk);
  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow(await isServerUp());
    }
  });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
