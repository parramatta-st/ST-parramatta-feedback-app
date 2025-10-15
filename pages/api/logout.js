
export default function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  res.setHeader('Set-Cookie', `st_auth=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${process.env.VERCEL ? '; Secure' : ''}`);
  res.status(200).json({ ok: true });
}
