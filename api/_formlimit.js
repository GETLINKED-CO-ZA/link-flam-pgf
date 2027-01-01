// Limits public forms per visitor. Stored in Blob, so it survives server restarts.
const { put, list, del } = require('@vercel/blob');
const crypto = require('crypto');
module.exports = async function tooMany(req, form, max = 5, ms = 3600000) {
  try {
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    const prefix = `limits/${form}/${crypto.createHash('sha256').update(ip).digest('hex').slice(0, 24)}/`;
    const { blobs } = await list({ prefix });
    const time = b => Number(b.pathname.slice(prefix.length).split('-')[0]);
    const old = blobs.filter(b => Date.now() - time(b) >= ms);
    if (old.length) await del(old.map(b => b.pathname));
    if (blobs.length - old.length >= max) return true;
    await put(`${prefix}${Date.now()}-${crypto.randomBytes(4).toString('hex')}`, '1', { access: 'private' });
    return false;
  } catch (e) { console.error(e); return false; } // never lose a real client because storage failed
};
