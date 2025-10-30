// components/AuthForm.js
import { useState } from 'react';
import { supabase } from '../lib/supabaseClient';

export default function AuthForm({ onAuthenticated }) {
  const [mode, setMode] = useState('login'); // 'login' or 'signup'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      if (mode === 'login') {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        onAuthenticated && onAuthenticated(data);
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        onAuthenticated && onAuthenticated(data);
      }
    } catch (err) {
      setError(err?.message ?? 'Auth error');
    } finally {
      setLoading(false);
    }
  }

  async function sendMagicLink(e) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const { error } = await supabase.auth.signInWithOtp({ email });
    if (error) setError(error.message);
    else alert('Magic link sent — check your email.');
    setLoading(false);
  }

  return (
    <div style={{ maxWidth: 480, margin: '0 auto' }}>
      <h3>{mode === 'login' ? 'Login' : 'Create account'}</h3>
      <form onSubmit={handleSubmit}>
        <div>
          <label>Email</label>
          <input required type="email" value={email} onChange={e => setEmail(e.target.value)} />
        </div>
        <div style={{ marginTop: 8 }}>
          <label>Password</label>
          <input required type="password" value={password} onChange={e => setPassword(e.target.value)} />
        </div>
        <div style={{ marginTop: 8 }}>
          <button type="submit" disabled={loading}>{loading ? 'Please wait...' : (mode === 'login' ? 'Login' : 'Sign up')}</button>
          <button type="button" onClick={() => setMode(mode === 'login' ? 'signup' : 'login')} style={{ marginLeft: 8 }}>
            {mode === 'login' ? 'Create account' : 'Have an account? Login'}
          </button>
        </div>
      </form>

      <hr style={{ margin: '12px 0' }} />

      <div>
        <p>Alternatively: sign in via magic link</p>
        <input placeholder="email" value={email} onChange={e => setEmail(e.target.value)} />
        <button onClick={sendMagicLink} disabled={loading}>Send magic link</button>
      </div>

      {error && <p style={{ color: 'red' }}>{error}</p>}
    </div>
  );
}
