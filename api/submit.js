const tooMany = require('./_formlimit');
const firstName = require('./_firstname');
const { parse, branded, sendMail, row, table, esc, fs } = require('./_lib');
const s = require('./_store');

const COMPANY = /\b(pty|ltd|limited|inc|incorporated|llc|cc|npc|group|holdings|trading|enterprises?|solutions|services|studios?|agency|company|co\.|corp|corporation|consulting|projects|logistics|media|designs|productions?)\b/i;

// Questionnaire fields in the order they appear in the email to LINK
const FIELDS = [
  ['ABOUT YOU'], ['name', 'Full name'], ['display', 'Display name (public)'], ['phone', 'Phone'], ['email', 'Email'], ['city', 'City'], ['contact', 'Preferred contact'],
  ['PROFILE'], ['skill', 'Primary skill'], ['skills', 'Additional skills'], ['bio', 'Bio'], ['links', 'Work links'], ['photo', 'Profile photo'], ['document', 'Supporting document'],
  ['PRICING'], ['pricing', 'Pricing style'], ['range', 'Price range'], ['negotiable', 'Negotiable'],
  ['AVAILABILITY'], ['hours', 'Hours per week'], ['weekends', 'Weekends / holidays'],
  ['MOTIVATION'], ['why', 'Why join'], ['whyOther', 'Other reason for joining'], ['contribute', 'Would contribute'],
  ['UNDERSTANDING'], ['market', 'Understands marketplace'], ['understand', 'Understands'], ['payment', 'Payment structure'],
  ['withhold', 'Payment may be withheld'], ['professional', 'Professional'],
  ['EQUIPMENT'], ['equip', 'Has equipment'], ['needs', 'Needs'],
  ['CONFIRMATION'], ['ready', 'Ready'], ['accurate', 'Accurate'], ['notes', 'Notes'], ['terms', 'Terms confirmed'], ['submittedAt', 'Submitted at']
];

const val = v => Array.isArray(v) ? (v.join(', ') || '-') : (v && typeof v === 'object' && v.mode === 'custom' ? ('Custom: ' + String(v.value || 'Quote per project')) : (v && typeof v === 'object' && v.mode === 'range' ? ('R' + Number(v.value || 0).toLocaleString('en-ZA')) : (String(v ?? '').trim() || '-')));
const ARRAYS = ['skills', 'why', 'understand', 'terms', 'contact'];

const handler = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).end();
  if (await tooMany(req, 'submit')) return res.status(429).json({ error: 'Too many requests. Please try again later.' });
  try {
    const { fields: f, files } = await parse(req);
    // Spam trap
    if (f.website) return res.status(200).json({ ok: true });
    ARRAYS.forEach(k => { try { f[k] = JSON.parse(f[k] || '[]'); } catch (e) { f[k] = []; } });
    try { if (f.range) f.range = JSON.parse(f.range); } catch (e) { /* preserve legacy range text */ }
    if (!f.name || !f.display || !f.email || !/^\S+@\S+\.\S+$/.test(f.email)) return res.status(400).json({ error: 'Missing fields' });
    f.email = String(f.email).trim().toLowerCase();
    const existing = await s.all('profiles/');
    if (existing.some(p => String(p.email || '').trim().toLowerCase() === f.email)) {
      return res.status(409).json({ error: 'Whoops, you already have a profile with this email.' });
    }
    if (COMPANY.test(f.display)) return res.status(400).json({ error: 'Display name must be an individual' });

    const photo = files.photo && files.photo[0];
    if (!photo || !photo.size || !['image/jpeg', 'image/png', 'image/webp'].includes(photo.mimetype)) {
      return res.status(400).json({ error: 'Profile photo required' });
    }
    f.photo = `${photo.originalFilename || 'photo'} (attached)`;
    const rows = FIELDS.map(([k, l]) => l ? row(l, val(f[k])) : row(k, ''));

    const id = s.newId(), photoPath = `photos/${id}`;
    await s.save(photoPath, fs.readFileSync(photo.filepath), photo.mimetype);
    const document = files.document && files.document[0];
    let documentPath = null;
    if (document && document.size) {
      if (document.mimetype !== 'application/pdf' && !String(document.originalFilename || '').toLowerCase().endsWith('.pdf')) {
        return res.status(400).json({ error: 'Supporting document must be a PDF.' });
      }
      if (document.size > 2 * 1024 * 1024) return res.status(400).json({ error: 'PDF must be 2 MB or smaller.' });
      documentPath = `documents/${id}.pdf`;
      await s.save(documentPath, fs.readFileSync(document.filepath), 'application/pdf');
      f.document = `${document.originalFilename || 'supporting-document.pdf'} (PDF attached)`;
    }
    const answers = Object.fromEntries(FIELDS.filter(([, l]) => l).map(([k, l]) => [l, val(f[k])]));
    await s.save(`profiles/${id}.json`, { id, status: 'pending', order: Date.now(), name: f.display, fullName: f.name, email: f.email, industry: f.skill || 'Other', bio: f.bio || '', location: f.city || '', remote: false, rating: 5, photo: `/api/freelancers?photo=${id}`, photoPath, documentPath, answers });
    const hasPortfolioLink = !!String(f.links || '').trim();
    const hasPortfolioPdf = !!documentPath;
    const confirmationsComplete = Array.isArray(f.terms) && f.terms.length === 6 && f.accurate === 'Yes' && f.ready === 'Yes' && f.market === 'Yes' && f.payment === 'Yes, I accept' && f.withhold === 'Yes' && f.professional === 'Yes';
    const overview = table([
      row('Full name and surname', f.name),
      row('Display name', f.display),
      row('Primary skill', f.skill || '-'),
      row('What they would contribute to LINK', f.contribute || '-'),
      row('Portfolio link supplied', hasPortfolioLink ? 'YES' : 'NO'),
      row('Portfolio PDF attached', hasPortfolioPdf ? 'YES' : 'NO'),
      row('Required confirmations completed', confirmationsComplete ? 'YES' : 'NO')
    ]);
    const adminUrl = `https://${req.headers.host}/admin`;
    const adminEmail = branded('New application to review', `<p><strong>${esc(f.name)}</strong> has submitted a LINK F.L.A.M application.</p>${overview}<p style="margin:26px 0"><a href="${adminUrl}" style="display:inline-block;background:#7b1c1c;color:#ffffff;text-decoration:none;font-weight:700;padding:13px 22px;border-radius:9px">Open LINK Admin Dashboard</a></p><p style="font-size:13px;color:#706b60">Discover more about LINK: <a href="https://www.getlinked.co.za" style="color:#7b1c1c">www.getlinked.co.za</a></p>`);
    await sendMail({ to: process.env.LINK_EMAIL, replyTo: f.email, subject: `New LINK F.L.A.M application: ${f.name}`, html: adminEmail });
    await sendMail({
      to: f.email,
      subject: 'Your LINK F.L.A.M application is in review',
      html: branded(`Thanks, ${firstName(f.name)}`,
        '<p>We have received your application and will contact you by your preferred method.</p><p>Remember: you set your own prices and operate as an independent service provider.</p>')
    });
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Could not send' });
  }
};
module.exports = handler;
module.exports.config = { api: { bodyParser: false } };
