import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import TodoList from '../components/TodoList'
import Navbar from '../components/Navbar'
import { useRouter } from 'next/router'

function Modal({ open, title, message, onConfirm, onCancel }) {
  if (!open) return null
  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, width: '100%', height: '100%',
      background: 'rgba(0,0,0,0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center',
      zIndex: 1000
    }}>
      <div style={{ background: '#fff', padding: 24, borderRadius: 8, minWidth: 300 }}>
        <h2 style={{ marginBottom: 12 }}>{title}</h2>
        <p style={{ marginBottom: 24 }}>{message}</p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
          <button onClick={onCancel} style={{ padding: '6px 12px', borderRadius: 4, border: '1px solid #ccc' }}>Cancel</button>
          <button onClick={onConfirm} style={{ padding: '6px 12px', borderRadius: 4, background: '#e63946', color: '#fff', border: 'none' }}>Confirm</button>
        </div>
      </div>
    </div>
  )
}

export default function Dashboard() {
  const [user, setUser] = useState(null)
  const [modal, setModal] = useState({ open: false, type: '', message: '', action: null })
  const router = useRouter()

  useEffect(() => {
    let mounted = true

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      if (!data.session) router.push('/')
      else setUser(data.session.user)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) router.push('/')
      else setUser(session.user)
    })

    return () => { mounted = false; subscription.unsubscribe() }
  }, [])

  if (!user) return <p>Loading...</p>

  function handleLogout() {
    setModal({
      open: true,
      type: 'logout',
      message: 'Are you sure you want to log out?',
      action: async () => { await supabase.auth.signOut(); router.push('/') },
    })
  }

  function handleDeleteAccount() {
    setModal({
      open: true,
      type: 'delete',
      message: 'Delete your account and all todos? This cannot be undone.',
      action: async () => {
        const { data: sessionData } = await supabase.auth.getSession()
        const accessToken = sessionData?.session?.access_token
        if (!accessToken) return alert('No access token found.')
        const res = await fetch('/api/delete-account', { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` } })
        const json = await res.json()
        if (!res.ok) alert('Delete failed: ' + (json?.error || JSON.stringify(json)))
        else { alert('Account deleted.'); await supabase.auth.signOut(); router.push('/') }
      },
    })
  }

  function confirmModal() { if (modal.action) modal.action(); setModal({ ...modal, open: false }) }
  function cancelModal() { setModal({ ...modal, open: false }) }

  return (
    <div>
      <Navbar user={user} />
      <div style={{ padding: 24 }}>
        <TodoList user={user} onLogout={handleLogout} onDeleteAccount={handleDeleteAccount} />
      </div>
      <Modal open={modal.open} title={modal.type === 'logout' ? 'Confirm Logout' : 'Confirm Delete Account'} message={modal.message} onConfirm={confirmModal} onCancel={cancelModal} />
    </div>
  )
}
