const { put, list, get, del } = require('@vercel/blob');
const access = 'private';
const save = (path, data, type = 'application/json') => put(path, type === 'application/json' ? JSON.stringify(data) : data, { access, contentType: type, addRandomSuffix: false, allowOverwrite: true });
const file = path => get(path, { access, useCache: false });
const read = async path => { const r = await file(path); return r ? new Response(r.stream).json() : null; };
async function all(prefix) { let out = [], cursor; do { const r = await list({ prefix, cursor }); out.push(...await Promise.all(r.blobs.map(b => read(b.pathname)))); cursor = r.cursor; } while (cursor); return out.filter(Boolean); }
const newId = () => Date.now().toString(36) + require('crypto').randomBytes(4).toString('hex');
const isAdmin = req => { const p = process.env.ADMIN_PASSWORD; return !!p && req.headers.authorization === 'Basic ' + Buffer.from('LINK:' + p).toString('base64'); };
module.exports = { save, file, read, all, del, newId, isAdmin };
