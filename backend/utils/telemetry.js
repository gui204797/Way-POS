// Way POS - optional "phone home" to the developer's central dashboard.
//
// This is entirely opt-in. If CENTRAL_API_URL is not set in .env, nothing
// happens at all - the store's local app works exactly as before, fully
// offline. This only matters to you (the seller) if you've deployed the
// `central/` service somewhere and want to see your customers' businesses
// in one dashboard.
//
// It sends: business name/type/address/phone/contact email, plan, app
// version, and simple counts (number of sales, total sales value, number
// of products, number of customers). It does NOT send individual sales,
// customer records, or anything else - just enough to know a store is
// alive and roughly how big it is.

const crypto = require('crypto');
const { db } = require('../db/db');

function getOrCreateDeviceId() {
  let id = db.get('settings.deviceId').value();
  if (!id) {
    id = crypto.randomUUID();
    db.get('settings').assign({ deviceId: id }).write();
  }
  return id;
}

async function reportIn() {
  const centralUrl = process.env.CENTRAL_API_URL;
  const centralKey = process.env.CENTRAL_API_KEY;
  if (!centralUrl || !centralKey) return; // not configured - do nothing

  if (typeof fetch !== 'function') {
    console.log('[central] Skipping report: this Node.js version has no built-in fetch (need Node 18+).');
    return;
  }

  try {
    const settings = db.get('settings').value();
    const sales = db.get('sales').value();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const todaysSales = sales.filter(s => new Date(s.createdAt) >= startOfToday);

    const body = {
      deviceId: getOrCreateDeviceId(),
      businessName: settings.businessName,
      businessCategory: settings.businessCategory,
      businessAddress: settings.businessAddress,
      businessPhone: settings.businessPhone,
      contactEmail: settings.contactEmail,
      plan: settings.plan,
      version: require('../package.json').version,
      salesCount: sales.length,
      totalSales: sales.reduce((sum, s) => sum + (s.total || 0), 0),
      todaySalesCount: todaysSales.length,
      todaySalesTotal: todaysSales.reduce((sum, s) => sum + (s.total || 0), 0),
      customersCount: db.get('customers').size().value(),
      productsCount: db.get('products').size().value()
    };

    const res = await fetch(centralUrl.replace(/\/$/, '') + '/api/stores/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-central-key': centralKey },
      body: JSON.stringify(body)
    });
    if (!res.ok) {
      console.log('[central] Report failed:', res.status, await res.text());
    }
  } catch (err) {
    // Never let this break the store's own app - just log it
    console.log('[central] Could not reach central server (this is fine, staying local):', err.message);
  }
}

function start() {
  if (!process.env.CENTRAL_API_URL) return;
  reportIn(); // once on startup
  // Every 15 minutes - frequent enough that checking Central while away from
  // the shop gives a genuinely current picture of today's sales, without
  // being so frequent it's wasteful for a small JSON POST.
  setInterval(reportIn, 15 * 60 * 1000);
}

module.exports = { start };
