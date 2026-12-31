const s = require('./_store');
module.exports = async (req, res) => {
  try {
    const { photo } = req.query;
    if (photo) {
      const p = /^\w+$/.test(photo) && await s.read(`profiles/${photo}.json`);
      if (!p || !p.photoPath || (p.status !== 'approved' && !s.isAdmin(req))) return res.status(404).end();
      const r = await s.file(p.photoPath);
      res.setHeader('content-type', r.blob.contentType);
      return res.end(Buffer.from(await new Response(r.stream).arrayBuffer()));
    }
    const everyone = await s.all('profiles/');
    res.json(everyone.length ? everyone.filter(p => p.status === 'approved').sort((a, b) => a.order - b.order).map(({ id, name, industry, bio, location, remote, rating, photo }) => ({ id, name, industry, bio, location, remote, rating, photo })) : null);
  } catch (e) { console.error(e); res.status(500).json({ error: 'Unavailable' }); }
};
