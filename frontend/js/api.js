// Way POS - shared frontend helpers
// Works from any device on the network: the browser just calls this same origin's /api

const API_BASE = '/api';

function getToken() { return sessionStorage.getItem('waypos_token'); }
function getUser() { try { return JSON.parse(sessionStorage.getItem('waypos_user')); } catch { return null; } }
function setSession(token, user) {
  sessionStorage.setItem('waypos_token', token);
  sessionStorage.setItem('waypos_user', JSON.stringify(user));
}
function clearSession() {
  sessionStorage.removeItem('waypos_token');
  sessionStorage.removeItem('waypos_user');
}
function requireLogin() {
  if (!getToken()) window.location.href = 'login.html';
}
function requireRoles(allowedRoles) {
  const user = getUser();
  if (!user || !allowedRoles.includes(user.role)) {
    toast('You do not have access to this page.', 'error');
    setTimeout(() => { window.location.href = 'pos.html'; }, 700);
  }
}
function logout() { clearSession(); window.location.href = 'login.html'; }

// Core request helper. Pass `unlockCode` to attach the manager one-time authorization code.
async function api(path, { method = 'GET', body, unlockCode } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers['Authorization'] = 'Bearer ' + token;
  if (unlockCode) headers['x-unlock-code'] = unlockCode;

  const res = await fetch(API_BASE + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });

  if (res.status === 401) {
    clearSession();
    if (!window.location.pathname.endsWith('login.html')) {
      window.location.href = 'login.html';
    }
    throw new Error('Session expired');
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Something went wrong');
    err.data = data;
    throw err;
  }
  return data;
}

// Currency formatting - Tanzanian Shillings by default
let CURRENCY = 'TZS';
function fmtMoney(amount) {
  const n = Number(amount) || 0;
  return CURRENCY + ' ' + n.toLocaleString('en-US', { maximumFractionDigits: 0 });
}
async function loadCurrency() {
  try {
    const s = await api('/settings');
    CURRENCY = s.currency || 'TZS';
    return s;
  } catch { return null; }
}

// Simple toast notifications
function toast(message, type = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

// Builds the left sidebar nav based on the logged-in user's role
async function renderSidebar(activePage) {
  const user = getUser();
  if (!user) return;
  const role = user.role;

  const icon = {
    dashboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/></svg>',
    pos: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="21" r="1.5"/><circle cx="19" cy="21" r="1.5"/><path d="M1 1h4l2.6 13.4a2 2 0 0 0 2 1.6h9.7a2 2 0 0 0 2-1.6L23 6H6"/></svg>',
    products: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.6 13.4L11 3.8A2 2 0 0 0 9.6 3.2H4a1 1 0 0 0-1 1v5.6a2 2 0 0 0 .6 1.4l9.6 9.6a2 2 0 0 0 2.8 0l4.6-4.6a2 2 0 0 0 0-2.8z"/><circle cx="7.5" cy="7.5" r="1.2"/></svg>',
    stock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 8L12 2 3 8v8l9 6 9-6z"/><path d="M3 8l9 6 9-6"/><path d="M12 22V14"/></svg>',
    quotations: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 13h6M9 17h4"/></svg>',
    customers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    suppliers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="7" width="14" height="10" rx="1"/><path d="M15 10h4l3 3v4h-7z"/><circle cx="6" cy="20" r="2"/><circle cx="18" cy="20" r="2"/></svg>',
    catalog: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 2h13l5 5v13a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"/><path d="M16 2v5h5"/><path d="M8 13h8M8 17h5"/></svg>',
    expenses: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 1v22"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>',
    reports: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18"/><path d="M7 15l4-6 4 3 5-8"/></svg>',
    settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>'
  };

  const links = [
    { href: 'index.html', label: 'Dashboard', icon: icon.dashboard, roles: ['admin', 'manager'] },
    { href: 'pos.html', label: 'Sell (POS)', icon: icon.pos, roles: ['admin', 'manager', 'cashier'] },
    { href: 'products.html', label: 'Products', icon: icon.products, roles: ['admin', 'manager'] },
    { href: 'stock.html', label: 'Stock & Warehouses', icon: icon.stock, roles: ['admin', 'manager'] },
    { href: 'quotations.html', label: 'Quotations', icon: icon.quotations, roles: ['admin', 'manager', 'cashier'] },
    { href: 'customers.html', label: 'Customers & Debt', icon: icon.customers, roles: ['admin', 'manager', 'cashier'] },
    { href: 'suppliers.html', label: 'Suppliers', icon: icon.suppliers, roles: ['admin', 'manager'] },
    { href: 'expenses.html', label: 'Expenses', icon: icon.expenses, roles: ['admin', 'manager'] },
    { href: 'reports.html', label: 'Reports', icon: icon.reports, roles: ['admin', 'manager'] },
    { href: 'settings.html', label: 'Settings & Users', icon: icon.settings, roles: ['admin'] }
  ];

  const nav = document.getElementById('sidebar-nav');
  if (!nav) return;
  nav.innerHTML = links
    .filter(l => l.roles.includes(role))
    .map(l => `<a href="${l.href}" class="${l.href === activePage ? 'active' : ''}"><span class="nav-icon">${l.icon}</span>${l.label}</a>`)
    .join('');

  // Restaurants/cafes get a "Digital Menu" link (for their QR code menu); every
  // other business type doesn't see this link at all - most retail/pharmacy/etc.
  // businesses have no use for a public ordering menu.
  if (['admin', 'manager'].includes(role) && await isRestaurantBusiness()) {
    const catalogLink = document.createElement('a');
    catalogLink.href = 'menu-admin.html';
    catalogLink.id = 'nav-catalog';
    catalogLink.innerHTML = `<span class="nav-icon">${icon.catalog}</span>Digital Menu`;
    catalogLink.className = ('menu-admin.html' === activePage) ? 'active' : '';
    const suppliersLink = nav.querySelector('a[href="suppliers.html"]');
    if (suppliersLink) suppliersLink.after(catalogLink); else nav.appendChild(catalogLink);
  }

  const roleTag = document.getElementById('role-tag');
  if (roleTag) {
    roleTag.innerHTML = `Logged in as<br><strong>${user.name}</strong><br>${user.role.toUpperCase()}<br><a href="#" onclick="logout()" style="color:#FF6A3D">Log out</a>`;
  }
}

document.addEventListener('DOMContentLoaded', loadCurrency);

// Shared naming rule: restaurants/cafes see "Digital Menu", everyone else sees
// "Online Catalog" - and non-restaurants don't see the link in the sidebar at all
// (see renderSidebar above). menu-admin.html uses this directly for its own heading.
let __isRestaurantCache = null;
async function isRestaurantBusiness() {
  if (__isRestaurantCache !== null) return __isRestaurantCache;
  try {
    const s = await api('/settings');
    __isRestaurantCache = s.businessCategory === 'restaurant';
  } catch {
    __isRestaurantCache = false;
  }
  return __isRestaurantCache;
}

// Checks the subscription/trial status. If expired, replaces the page with a lock
// screen (admins get an activation-code box; other roles see a message to ask the owner).
async function enforceLicense() {
  try {
    const status = await api('/license/status');
    if (status.active) return true;
    showLicenseLock(status.message);
    return false;
  } catch (err) {
    return true; // if the check itself fails, don't lock the user out over a network hiccup
  }
}

function showLicenseLock(message) {
  const isAdmin = getUser()?.role === 'admin';
  document.body.innerHTML = `
    <div class="login-wrap">
      <div class="login-card" style="width:380px;text-align:center">
        <div class="brand" style="justify-content:center"><img src="assets/logo.svg" alt="Way POS" style="height:44px"></div>
        <h3>Subscription needed</h3>
        <p style="font-size:13.5px;color:var(--muted)">${message || 'Your free trial has ended.'}</p>
        ${isAdmin ? `
          <div class="field" style="text-align:left"><label>Activation code</label><input type="text" id="license-code-input"></div>
          <button class="btn btn-primary btn-block" onclick="submitActivationCode()">Activate</button>
        ` : `<p style="font-size:13.5px;color:var(--muted)">Please ask the business owner/admin to activate Way POS.</p>`}
        <p class="login-hint"><a href="#" onclick="logout()">Log out</a></p>
      </div>
    </div>`;
}

async function submitActivationCode() {
  const code = document.getElementById('license-code-input').value.trim();
  if (!code) { toast('Enter the activation code', 'error'); return; }
  try {
    await api('/license/activate', { method: 'POST', body: { code } });
    toast('Activated! Reloading...', 'success');
    setTimeout(() => window.location.reload(), 800);
  } catch (err) { toast(err.message, 'error'); }
}

// --- Lightweight chart helpers (no external library needed) ---
const CHART_COLORS = ['#FF6A3D', '#22D3B8', '#15171C', '#E5484D', '#6B7280', '#E8562F'];

function renderPieChart(containerId, data) {
  const el = document.getElementById(containerId);
  if (!el) return;
  const total = data.reduce((s, d) => s + d.value, 0);
  if (!total) { el.innerHTML = '<p class="empty-state">No data yet.</p>'; return; }

  const cx = 90, cy = 90, r = 80;
  let angle = -90;
  const paths = data.map((d, i) => {
    const slice = (d.value / total) * 360;
    const x1 = cx + r * Math.cos(Math.PI * angle / 180);
    const y1 = cy + r * Math.sin(Math.PI * angle / 180);
    angle += slice;
    const x2 = cx + r * Math.cos(Math.PI * angle / 180);
    const y2 = cy + r * Math.sin(Math.PI * angle / 180);
    const largeArc = slice > 180 ? 1 : 0;
    const color = d.color || CHART_COLORS[i % CHART_COLORS.length];
    return `<path d="M${cx},${cy} L${x1},${y1} A${r},${r} 0 ${largeArc} 1 ${x2},${y2} Z" fill="${color}"><title>${d.label}: ${fmtMoney(d.value)}</title></path>`;
  }).join('');

  const legend = data.map((d, i) => `
    <div style="display:flex;align-items:center;gap:6px;font-size:12.5px;margin-bottom:4px">
      <span style="width:10px;height:10px;border-radius:2px;background:${d.color || CHART_COLORS[i % CHART_COLORS.length]};display:inline-block"></span>
      ${d.label} <strong style="margin-left:auto">${fmtMoney(d.value)}</strong>
    </div>`).join('');

  el.innerHTML = `
    <div style="display:flex;gap:18px;align-items:center;flex-wrap:wrap">
      <svg width="180" height="180" viewBox="0 0 180 180">${paths}</svg>
      <div style="flex:1;min-width:140px">${legend}</div>
    </div>`;
}

function renderBarChart(containerId, data) {
  const el = document.getElementById(containerId);
  if (!el) return;
  const max = Math.max(...data.map(d => Math.abs(d.value)), 1);
  const chartH = 180, barW = 56, gap = 26, labelH = 40;
  const width = data.length * (barW + gap) + gap;

  const bars = data.map((d, i) => {
    const h = Math.max(2, (Math.abs(d.value) / max) * chartH);
    const x = gap + i * (barW + gap);
    const y = chartH - h;
    const color = d.value < 0 ? '#E5484D' : (d.color || CHART_COLORS[i % CHART_COLORS.length]);
    const shortLabel = d.label.length > 14 ? d.label.slice(0, 13) + '…' : d.label;
    return `
      <g>
        <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="4" fill="${color}"><title>${d.label}</title></rect>
        <text x="${x + barW / 2}" y="${y - 6}" text-anchor="middle" font-size="11" fill="#15171C" font-weight="700">${fmtMoney(d.value)}</text>
        <text x="${x + barW / 2}" y="${chartH + 16}" text-anchor="middle" font-size="10.5" fill="#6B7280">${shortLabel}<title>${d.label}</title></text>
      </g>`;
  }).join('');

  el.innerHTML = `<svg viewBox="0 0 ${width} ${chartH + labelH}" width="100%" style="max-width:100%;height:auto">
    <line x1="0" y1="${chartH}" x2="${width}" y2="${chartH}" stroke="#E4DFD5" stroke-width="1"></line>
    ${bars}
  </svg>`;
}

// Register the service worker so the app can be installed like a native app
// on Windows, Android and iOS (Add to Home Screen / Install App).
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('service-worker.js').catch(() => {});
  });
}
