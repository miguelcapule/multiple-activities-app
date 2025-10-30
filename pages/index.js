import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import AuthForm from '../components/AuthForm'
import { useRouter } from 'next/router'

export default function Index() {
  const [session, setSession] = useState(null)
  const router = useRouter()

  useEffect(() => {
    let mounted = true

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      setSession(data.session)
      if (data.session) router.push('/dashboard')
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      if (session) router.push('/dashboard')
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  return (
    <div style={{ padding: 24 }}>
      <h1>Multiple Activities App</h1>
      {!session && <AuthForm onAuthenticated={() => router.push('/dashboard')} />}
      {session && (
        <p>
          Authenticated — redirecting to <a href="/dashboard">/dashboard</a>...
        </p>
      )}
      <hr />
      <p>
        When authenticated, you will be able to access Activity pages. Activity 1 (To-do) is under <code>/dashboard</code>.
      </p>
    </div>
  )
}
