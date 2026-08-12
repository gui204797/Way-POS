// Way POS - outgoing email
// Uses Resend (https://resend.com) since it's the simplest to wire up: no SMTP setup,
// just an API key and a plain HTTPS POST. Works the same on Windows, Mac and Linux.
//
// To go live:
//   1. Create a free Resend account and verify a sending domain (or use their
//      shared onboarding@resend.dev address for testing).
//   2. Put your key in backend/.env as RESEND_API_KEY=re_xxxxxxxx
//   3. Optionally set EMAIL_FROM="Way POS <no-reply@yourdomain.com>"
//
// Until RESEND_API_KEY is set, emails are just printed to the server console -
// this lets you test the whole signup/verification flow locally before paying for
// or configuring anything.

const RESEND_API_KEY = process.env.RESEND_API_KEY;
const EMAIL_FROM = process.env.EMAIL_FROM || 'Way POS <onboarding@resend.dev>';

async function sendEmail(to, subject, html) {
  if (!RESEND_API_KEY) {
    console.log('\n[email - not sent, no RESEND_API_KEY set] ------------------');
    console.log('To:', to);
    console.log('Subject:', subject);
    console.log(html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
    console.log('---------------------------------------------------------\n');
    return { simulated: true };
  }

  if (typeof fetch !== 'function') {
    throw new Error('This Node.js version does not have built-in fetch. Please use Node 18 or newer.');
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ from: EMAIL_FROM, to, subject, html })
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error('Could not send email: ' + errText);
  }
  return res.json();
}

module.exports = { sendEmail };
