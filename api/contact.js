const tooMany = require('./_formlimit');
const { parse, branded, sendMail, row, table } = require('./_lib'), s = require('./_store');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).end();
  if (await tooMany(req, 'contact')) return res.status(429).json({ error: 'Too many requests. Please try again later.' });
  try {
    const { fields: f } = await parse(req);
    if (f.website) return res.json({ ok: true });
    if (f.join) {
      if (!/^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/.test(f.email || '')) return res.status(400).end();
      const list = Number(process.env.BREVO_LIST_ID);
      const r = await fetch('https://api.brevo.com/v3/contacts', { method: 'POST', headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify({ email: f.email, updateEnabled: true, ...(list && { listIds: [list] }) }) });
      if (!r.ok) throw new Error(await r.text());
      return res.json({ ok: true });
    }
    if (!f.name || !f.email || !f.message) return res.status(400).json({ error: 'Missing fields' });
    const m = { date: new Date().toISOString(), role: f.role, topic: f.topic, name: f.name, email: f.email, message: f.message };
    await s.save(`messages/${s.newId()}.json`, m);
    await sendMail({ to: process.env.LINK_EMAIL, replyTo: f.email, subject: `${m.role}: ${m.topic}`, html: branded('New enquiry', table(Object.entries(m).map(([k, v]) => row(k, v)))) });
    res.json({ ok: true });
  } catch (e) { console.error(e); res.status(500).json({ error: 'Could not send' }); }
};
module.exports.config = { api: { bodyParser: false } };
