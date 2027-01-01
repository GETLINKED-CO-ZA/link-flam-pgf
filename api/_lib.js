// Shared helpers. Files starting with "_" are not exposed as public URLs by Vercel.
const { formidable } = require('formidable');
const fs = require('fs');

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

async function parse(req) {
  const form = formidable({ maxFileSize: 10 * 1024 * 1024, maxTotalFileSize: 14 * 1024 * 1024, allowEmptyFiles: true, minFileSize: 0 });
  const [f, files] = await form.parse(req);
  const fields = {};
  for (const k in f) fields[k] = f[k][0];
  return { fields, files };
}

// LINK branded email wrapper (design lives in _template.js)
const template = require('./_template');
const siteUrl = process.env.SITE_URL
  || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'https://www.getlinked.co.za');

function branded(title, bodyHtml) {
  const values = {
    logo_url: `${siteUrl.replace(/\/$/, '')}/link-logo.png`,
    subject: esc(title),
    content_html: bodyHtml,
    optional_footer: 'GET LINK (PTY) LTD'
  };
  return template.replace(/\{\{(\w+)\}\}/g, (match, key) => values[key] ?? match);
}

async function sendMail({ to, subject, html, replyTo, attachment }) {
  const body = {
    sender: { name: 'LINK F.L.A.M', email: process.env.SENDER_EMAIL },
    to: [{ email: to }],
    subject,
    htmlContent: html
  };
  if (replyTo) body.replyTo = { email: replyTo };
  if (attachment) body.attachment = Array.isArray(attachment) ? attachment : [attachment];
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(body)
  });
  if (!r.ok) throw new Error('Brevo ' + r.status + ' ' + await r.text());
}

const row = (k, v) => `<tr><td style="padding:6px 12px 6px 0;color:#7b1c1c;vertical-align:top">${esc(k)}</td><td style="padding:6px 0;color:#49433d">${esc(v).replace(/\n/g,'<br>')}</td></tr>`;
const table = rows => `<table style="border-collapse:collapse;font-size:15px">${rows.join('')}</table>`;

module.exports = { parse, branded, sendMail, row, table, esc, fs };
