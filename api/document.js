const s = require('./_store');
module.exports = async (req, res) => {
  if (req.method !== 'GET') return res.status(405).end();
  if (!s.isAdmin(req)) return res.status(401).end();
  try {
    const id = String(req.query.id || '');
    if (!/^[a-z0-9]+$/i.test(id)) return res.status(400).end();
    const profile = await s.read(`profiles/${id}.json`);
    if (!profile || !profile.documentPath) return res.status(404).end();
    const blob = await s.file(profile.documentPath);
    if (!blob) return res.status(404).end();
    const data = Buffer.from(await new Response(blob.stream).arrayBuffer());
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="LINK-application-' + id + '.pdf"');
    res.status(200).send(data);
  } catch (e) {
    console.error(e);
    res.status(500).end();
  }
};
