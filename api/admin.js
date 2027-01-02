const s = require('./_store'), { branded, sendMail, esc } = require('./_lib');
const MAIL = {
  approved: ['Welcome to LINK F.L.A.M, you are approved', '<p>Great news: your profile has been reviewed and approved. It is now live on LINK F.L.A.M. We are so happy to have you with us.</p>'],
  declined: ['An update on your LINK F.L.A.M application', '<p>Thank you for taking the time to apply. We are not able to list your profile just yet. You are welcome to contact us with questions or apply again later. We wish you every success.</p>']
};
module.exports = async (req, res) => {
  if (!s.isAdmin(req)) return res.status(401).json({ error: 'Wrong username or password' });
  try {
    if (req.method === 'GET') { const [profiles, bookings, messages] = await Promise.all(['profiles/', 'bookings/', 'messages/'].map(s.all)); return res.json({ profiles, bookings, messages }); }
    const { action, id, data, items } = req.body;
    if (action === 'popup') { await s.save('settings/popup.json', data); return res.json({ ok: true }); }
    if (action === 'import') { for (const [i, f] of items.entries()) if (/^[\w-]+$/.test(f.id) && !await s.read(`profiles/${f.id}.json`)) await s.save(`profiles/${f.id}.json`, { ...f, status: 'approved', order: i }); return res.json({ ok: true }); }
    if (action === 'order') { await Promise.all(items.map(async (x, i) => { const p = await s.read(`profiles/${x}.json`); if (p) await s.save(`profiles/${x}.json`, { ...p, order: i }); })); return res.json({ ok: true }); }
    const p = await s.read(`profiles/${id}.json`);
    if (!p) return res.status(404).json({ error: 'Profile not found' });
    if (action === 'delete') { await s.del([`profiles/${id}.json`, p.photoPath].filter(Boolean)); return res.json({ ok: true }); }
    const next = { ...p };
    for (const k of ['name', 'industry', 'bio', 'location', 'remote', 'rating', 'status']) if (data[k] !== undefined) next[k] = data[k];
    await s.save(`profiles/${id}.json`, next);
    if (next.status !== p.status && MAIL[next.status] && p.email) await sendMail({ to: p.email, subject: MAIL[next.status][0], html: branded(`Hi ${String(p.fullName || p.name).split(' ')[0]}`, MAIL[next.status][1]) });
    res.json({ ok: true });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Something went wrong. Refresh to see what was saved.' }); }
};
