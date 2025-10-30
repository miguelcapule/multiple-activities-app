import Link from 'next/link';
import { supabase } from '../lib/supabaseClient';
import { useRouter } from 'next/router';
import { useState } from 'react';

export default function Navbar({ user }) {
  const router = useRouter();
  const [modal, setModal] = useState({ open: false, type: '', action: null });

  const navItems = [
    { name: 'To-Do List', path: '/dashboard' },
    { name: 'Google Drive Lite', path: '/activity2' },
    { name: 'Food Review', path: '/activity3' },
    { name: 'Pokemon Review', path: '/activity4' },
    { name: 'Markdown Notes', path: '/activity5' },
  ];

  const handleLogout = () => {
    setModal({
      open: true,
      type: 'logout',
      action: async () => {
        await supabase.auth.signOut();
        router.push('/');
      },
    });
  };

  const handleDeleteAccount = () => {
    setModal({
      open: true,
      type: 'delete',
      action: async () => {
        const { data: sessionData } = await supabase.auth.getSession();
        const accessToken = sessionData?.session?.access_token;
        if (!accessToken) return alert('No access token found.');

        const res = await fetch('/api/delete-account', {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
        });

        const json = await res.json();
        if (!res.ok) alert('Delete failed: ' + (json?.error || JSON.stringify(json)));
        else {
          await supabase.auth.signOut();
          router.push('/');
        }
      },
    });
  };

  const confirmModal = () => {
    if (modal.action) modal.action();
    setModal({ ...modal, open: false });
  };
  const cancelModal = () => setModal({ ...modal, open: false });

  return (
    <>
    <nav style={{ display: 'flex', gap: 16, padding: '12px 24px', background: '#1d3557', color: 'white', flexWrap: 'wrap', alignItems: 'center' }}>
      <span style={{ fontWeight: 'bold', marginRight: 'auto' }}>Multiple Activities App</span>

      {/* Show logged-in user email */}
      {user && (
        <span style={{ marginRight: 16, fontStyle: 'italic' }}>
          Logged in as: {user.email}
        </span>
      )}

      {navItems.map(item => (
        <Link
          key={item.path}
          href={item.path}
          style={{
            color: router.pathname === item.path ? '#f1faee' : '#a8dadc',
            textDecoration: 'none',
            padding: '6px 12px',
            borderRadius: 4,
            background: router.pathname === item.path ? '#457b9d' : 'transparent'
          }}
        >
          {item.name}
        </Link>
      ))}
      <button onClick={handleLogout} style={{ marginLeft: 16 }}>Logout</button>
      <button onClick={handleDeleteAccount} style={{ marginLeft: 8, color: 'red' }}>Delete Account</button>
    </nav>

      {modal.open && (
        <div style={{
          position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
          background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          <div style={{ background: 'white', padding: 24, borderRadius: 8, maxWidth: 400, width: '100%' }}>
            <p>{modal.type === 'logout' ? 'Are you sure you want to log out?' : 'Are you sure you want to delete your account?'}</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
              <button onClick={cancelModal}>Cancel</button>
              <button onClick={confirmModal} style={{ background: 'red', color: 'white' }}>Confirm</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
