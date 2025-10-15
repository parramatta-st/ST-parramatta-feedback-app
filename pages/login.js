
import { useState } from 'react';

export default function Login() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      const res = await fetch('/api/login', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ password }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login failed');
      window.location.href = '/';
    } catch (e) { setError(e.message); } finally { setLoading(false); }
  }

  return (
    <div className="container" style={{maxWidth:480}}>
      <div className="header">
        <div className="brand">
          <img src="/logo.svg?v=10" alt="Success Tutoring" onError={(e)=>{e.currentTarget.src='/logo.png';}}/>
          <h2>Success Tutoring – Tutors Login</h2>
        </div>
      </div>
      <div className="card">
        <form onSubmit={handleSubmit}>
          <label>Password</label>
          <input type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Enter tutor password" />
          <div className="flex right" style={{marginTop:10}}>
            <button className="primary" disabled={loading}>{loading ? 'Signing in…' : 'Sign in'}</button>
          </div>
          {error && <div style={{color:'var(--bad)', marginTop:8}}>{error}</div>}
          <div className="small" style={{marginTop:10}}>Admin: set <code>TUTOR_PASSWORD</code> in Vercel → Environment Variables.</div>
        </form>
      </div>
    </div>
  );
}
