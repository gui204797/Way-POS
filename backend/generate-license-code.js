// Run this yourself (the person selling/hosting Way POS for a client business) when a
// client pays their monthly subscription. It prints the code to give them.
//
// Usage:
//   node generate-license-code.js "Client Business Name"
//   node generate-license-code.js "Client Business Name" 2026-09   (for a specific month)
//
// Requires the SAME LICENSE_SECRET value that is set in that client's deployed .env file.
// Set it as an environment variable before running, e.g.:
//   LICENSE_SECRET=your-secret node generate-license-code.js "Client Business Name"

const crypto = require('crypto');

const businessName = process.argv[2];
const monthArg = process.argv[3]; // optional "YYYY-MM"
const secret = process.env.LICENSE_SECRET;

if (!businessName) {
  console.log('Usage: node generate-license-code.js "Client Business Name" [YYYY-MM]');
  process.exit(1);
}
if (!secret) {
  console.log('Set LICENSE_SECRET as an environment variable first (must match the client\'s .env file).');
  console.log('Example: LICENSE_SECRET=your-secret node generate-license-code.js "My Client"');
  process.exit(1);
}

let period = monthArg;
if (!period) {
  const now = new Date();
  period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

const code = crypto.createHmac('sha256', secret)
  .update(`${businessName}-${period}`)
  .digest('hex')
  .slice(0, 8)
  .toUpperCase();

console.log('--------------------------------------------------');
console.log('Business:', businessName);
console.log('Covers period:', period);
console.log('Activation code:', code);
console.log('--------------------------------------------------');
console.log('Give this code to the business. They enter it in the lock screen (or');
console.log('Settings, once that\'s wired) to unlock the app for another 30 days.');
