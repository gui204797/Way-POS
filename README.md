# Way POS

A point-of-sale system built for any type of business — retail shop, pharmacy, restaurant,
hardware store, salon, wholesaler, whatever you sell. Track stock across warehouses, sell
from a till, manage customer debt and supplier accounts, and check on the business from
anywhere, on any device.

**Colors:** Charcoal `#15171C` (structure), Coral `#FF6A3D` (money/action), Teal `#22D3B8` (growth).
The logo is `frontend/assets/logo.svg` — edit it any time in the same file.

---

## 1. What's inside this folder

```
WayPOS/
├── backend/              <- the server (API + database)
│   ├── server.js          the main entry point
│   ├── db/db.js           the database (a single JSON file, no install needed)
│   ├── middleware/auth.js login checks + the manager "authorization code" rule
│   ├── routes/            one file per feature (products, sales, customers, ...)
│   ├── data/waypos.json   your actual business data lives here once the app runs
│   ├── package.json
│   └── .env.example       copy to .env and edit before going live
├── frontend/              <- everything you see in the browser
│   ├── login.html, index.html (dashboard), pos.html (the till), products.html,
│   │   stock.html, customers.html, suppliers.html, quotations.html, reports.html,
│   │   settings.html
│   ├── css/style.css      colors, spacing, layout - edit this to restyle the app
│   ├── js/api.js          shared code: login, currency formatting, navigation
│   ├── assets/logo.svg    the logo
│   ├── icons/             app icons used when installed on a phone/desktop
│   ├── manifest.json      PWA settings (name, colors, icons)
│   └── service-worker.js  lets the app be "installed" like a native app
├── electron-server/       <- "Way Server" desktop app - database/admin utility
│   │                         (backup, restore, repair, reset, system info)
├── electron-admin/        <- "Way Admin" desktop app - the day-to-day POS
│                              (this is the one your staff actually use)
├── central/                <- YOUR remote monitoring dashboard (separate deploy - see central/README.md)
├── .github/workflows/      <- CI that builds real Windows/Mac installers for both apps
├── Start-WayPOS-Windows.bat     double-click this on Windows to run everything (dev/testing)
└── Start-WayPOS-Mac-Linux.sh    the same, for Mac/Linux (dev/testing)
```

There is no separate database to install (no MySQL, no Postgres). Your data is stored in
one plain file: `backend/data/waypos.json`. Back that file up regularly (copy it
somewhere safe, e.g. Google Drive) — it **is** your business data.

---

## 2. Running it on a Windows computer (fastest way to start selling)

1. Install **Node.js** (one-time, free): go to https://nodejs.org and install the
   "LTS" version. Just click Next through the installer.
2. Unzip this whole `WayPOS` folder anywhere, e.g. `C:\WayPOS`.
3. Double-click **`Start-WayPOS-Windows.bat`**.
   - The first time, it will take a minute to set itself up.
   - It will then open your browser automatically to `http://localhost:4000`.
4. The very first time, you'll land on a **"Set up your business"** screen instead of
   a login page — fill in your business name and create your own admin username and
   password. Submitting it takes you straight into the dashboard, no separate login step.
   The next time you close and reopen the app, you'll see a normal login screen and use
   the same username/password you just created.
5. Keep that black window open while you're selling — closing it stops the app.
   Minimize it instead.

To let a phone or another laptop **on the same WiFi** see the same data (so the owner
can watch sales from their phone while the till runs on the counter computer):
- On the computer running Way POS, find its local network address
  (Windows: open Command Prompt, type `ipconfig`, look for "IPv4 Address", e.g. `192.168.1.42`).
- On the phone/laptop, open a browser and go to `http://192.168.1.42:4000`.
- Everyone must be on the same WiFi network for this to work.

### Installing it like an app (on the phone or the till computer)
Open the site in Chrome/Edge/Safari, then:
- **Android/Windows Chrome:** tap the menu → "Install app" / "Add to Home screen".
- **iPhone Safari:** tap Share → "Add to Home Screen".

It will then open in its own window/icon, like a normal app, without a browser address
bar — this uses the PWA setup already included (`manifest.json` + `service-worker.js`).

---

## 3. Editing the code in VS Code

1. Open VS Code → File → Open Folder → select the `WayPOS` folder.
2. The two things you'll edit most:
   - **Look and feel:** `frontend/css/style.css` (colors are defined once at the top
     as CSS variables — change `--navy`, `--gold`, `--teal` and the whole app updates)
     and `frontend/assets/logo.svg`.
   - **Behavior/features:** each page in `frontend/*.html` has its own `<script>` at the
     bottom; each backend feature is its own file in `backend/routes/`.
3. While editing, run the backend with live-reload:
   ```
   cd backend
   npm install
   npm run dev
   ```
   (this uses `nodemon`, so the server restarts itself whenever you save a file)
4. Open `http://localhost:4000` in your browser and refresh to see changes.

---

## 4. Deploying it online (so the owner can check it from anywhere, anytime)

Way POS is a normal Node.js app, so it runs on any of these free/cheap hosts.
**Render** is the simplest for a beginner:

1. Push this whole folder to a GitHub repository (create a free GitHub account if needed,
   create a new repository, upload/commit these files).
2. Go to https://render.com → New → Web Service → connect your GitHub repo.
3. Settings:
   - Root Directory: `backend`
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Add environment variables from `.env.example` (at least `JWT_SECRET` — use a long
     random string).
4. Click Deploy. Render gives you a URL like `https://way-pos.onrender.com` — that's
   your app, reachable from any phone or computer, anywhere with internet.
5. Open that URL — you'll land on the "Set up your business" screen to create your
   admin account, same as running it locally.

**Important:** Render's free tier resets its filesystem on redeploy, which would erase
`data/waypos.json`. For real business use, either:
- upgrade to a paid instance with a persistent disk (Render → Disks), or
- ask to have the database swapped for a hosted database (e.g. MongoDB Atlas free tier) —
  this only requires changing `backend/db/db.js`.

Railway, Fly.io, and a basic VPS (DigitalOcean, Hostinger VPS) work the same way — install
Node, copy the `backend` folder, run `npm install && npm start`, keep it running with
`pm2` (`npm i -g pm2 && pm2 start server.js`).

---

## 5. Packaging it as a real desktop app for Windows and Mac

The `electron/` folder wraps the same app into a double-click desktop program -
no browser tab, just an icon like any other installed app. To test it locally:
```
npm install
npm start
```

Producing the actual `.exe` (Windows) and `.dmg` (Mac) installers has to happen
*on* Windows and *on* Mac - that can't be done from just any computer. This
project has that fully automated via GitHub Actions (free, and it's already
set up in `.github/workflows/build-installers.yml`) - **see `INSTALLERS.md`
for the full walkthrough**, including where the app stores its data once
installed, and what to put on your website for customers to download.

---

## 6. How the roles work

| Role      | Can do |
|-----------|--------|
| **Admin** (owner) | Everything: add/edit/delete products, manage stock, manage all accounts, create manager/cashier logins, change business settings, see all reports. |
| **Manager** | Sell, manage stock movements (receiving stock, adjustments), manage customers/suppliers, view reports. **Cannot** add, edit, or delete a product unless the admin sends them a one-time authorization code (Settings → Manager authorization codes). The code expires after the chosen number of minutes and can only be used once. |
| **Cashier** | Sell at the till, create quotations, register customers. Cannot touch products or stock directly. |

To create staff accounts: log in as admin → **Settings** → Staff accounts → **+ Add staff**.

---

## 7. Payment methods (Tanzanian Shillings by default)

Built in: **Cash**, **Lipa kwa Simu** (M-Pesa / Tigo Pesa / Airtel Money / HaloPesa —
recorded with an optional transaction reference number), **Bank Transfer**, **Card**,
and **Debt / Pay Later** (added to the customer's account, tracked in Customers & Debt).

To change the currency code (e.g. to USD or KES), go to Settings → Business info.

---

## 8. Barcode scanning & receipt printing

- **Barcode scanner (USB or Bluetooth):** these work like a keyboard. Plug it in, click
  into the "Scan barcode" box on the POS screen, and scan — no extra setup needed.
- **Phone camera as scanner:** for now, type the code manually or use your phone's
  built-in camera scanner app to read the number, then type/paste it in.
- **Receipts:** after every sale, a receipt preview opens and the browser's print dialog
  appears automatically — connect any receipt printer (thermal or regular) as your
  default printer and it will print straight to it.
- **Product labels:** on the Products page, click "Label" next to any product to print
  a small barcode + price label.

---

## 9. Free vs Premium

The system ships with everything unlocked so you can try it all. `backend/db/db.js` has
a `settings.plan` field (`free` or `premium`) if you want to gate specific features
(multiple terminals, unlimited staff accounts, etc.) later — the groundwork is there,
you would add the checks in the relevant route file.

---

## 10. First run & logging in

There's no default username/password anymore. The first time anyone opens the app
(locally or on your deployed URL), they'll see a **"Set up your business"** screen —
whoever fills it in becomes the Admin account, and is taken straight into the dashboard
without a separate login step.

After that first time, closing the browser tab/window clears that session on purpose —
reopening the app will show a normal login screen, where you (or your staff) log in with
username and password as usual. This is intentional: it stops the till from staying
permanently logged in if a device is shared or left unattended.

---

## 11. Monitoring all your customers remotely (Way POS Central)

The `central/` folder is a separate service — **your** dashboard, not something any
store installs. Deploy it once (see `central/README.md`), and any store install can
optionally send it a small status ping (business name, plan, rough sales counts,
last-seen time) so you can see all your customers in one place.

It's completely opt-in: leave `CENTRAL_API_URL` blank in a store's `.env` and that
install never contacts it, and works identically either way — fully offline-capable,
same as before.

---

## 12. Building real Windows/Mac installers (two apps, one download)

Customers end up with **two apps** after installing: **Way Server** (database utility
— backup/restore/repair) and **Way Admin** (the actual POS they use daily). Both share
the same backend and database; whichever one is opened first starts it, the other just
connects to it.

**You don't build these by hand.** Push a version tag and GitHub Actions
(`.github/workflows/build-installers.yml`) builds both apps, for both Windows and Mac,
automatically:

```
git tag v1.0.0
git push origin v1.0.0
```

That produces exactly two files, attached to the GitHub Release:
- `WayPOS-Windows.zip` — contains Way Server.exe and Way Admin.exe installers, plus install instructions
- `WayPOS-Mac.zip` — contains the matching .dmg files

**This is what you link to from your website** — one zip per platform. A customer
downloads the one for their OS, unzips it, runs both installers (Way Server first,
then Way Admin), and gets two icons on their desktop.

To test a build without publishing a release, run the same workflow manually from the
Actions tab on GitHub ("Run workflow") — it'll build and attach the zips as downloadable
artifacts without creating a public release.

**Why this can't be built directly inside this project folder:** producing a real signed
`.exe` needs a Windows machine, and a real `.dmg` needs a Mac — that's just how native
app packaging works, regardless of tooling. GitHub Actions' free tier gives you both for
free via `windows-latest` and `macos-latest` runners, which is exactly what the workflow
above uses.
