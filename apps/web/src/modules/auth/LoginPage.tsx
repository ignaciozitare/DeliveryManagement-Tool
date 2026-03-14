import { useState, type FormEvent } from 'react';
import { useAuth } from '@/shared/hooks/useAuth';
export function LoginPage(): JSX.Element {
  const { login } = useAuth();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [error, setError] = useState(''); const [loading, setLoading] = useState(false);
  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault(); setError(''); setLoading(true);
    try { await login(email, password); } catch (err) { setError(err instanceof Error ? err.message : 'Login failed'); } finally { setLoading(false); }
  };
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0d0d10' }}>
      <div style={{ width: 380, background: '#141418', border: '1px solid #2a2a38', borderRadius: 12, padding: '36px 32px' }}>
        <h2 style={{ color: '#7b93ff', marginBottom: 24, textAlign: 'center' }}>WorkSuite</h2>
        <form onSubmit={(e) => { void handleSubmit(e); }} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="email@company.com" required
            style={{ background: '#1b1b22', border: '1px solid #2a2a38', borderRadius: 6, padding: '9px 12px', color: '#e4e4ef', fontSize: 13 }} />
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="password" required
            style={{ background: '#1b1b22', border: '1px solid #2a2a38', borderRadius: 6, padding: '9px 12px', color: '#e4e4ef', fontSize: 13 }} />
          {error && <div style={{ color: '#e05252', fontSize: 12 }}>{error}</div>}
          <button type="submit" disabled={loading} style={{ background: '#4f6ef7', border: 'none', borderRadius: 6, color: '#fff', fontSize: 13, fontWeight: 600, padding: '10px 0', cursor: 'pointer' }}>
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  );
}