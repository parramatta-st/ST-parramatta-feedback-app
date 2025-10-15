
export default function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const { password } = req.body || {};
  const expected = process.env.TUTOR_PASSWORD;
  if (!expected) return res.status(500).json({ error: 'TUTOR_PASSWORD not configured' });
  if (password !== expected) return res.status(401).json({ error: 'Invalid password' });
  const maxAge = 60 * 60 * 24 * 30;
  const cookie = `st_auth=1; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${process.env.VERCEL ? '; Secure' : ''}`;
  res.setHeader('Set-Cookie', cookie);
  res.status(200).json({ ok: true });
}
