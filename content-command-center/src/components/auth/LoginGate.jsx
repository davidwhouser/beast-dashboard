import { useState } from 'react'
import { Lock, Loader2 } from 'lucide-react'

const LS_KEY = 'ccc_auth_v1'

function isAuthed() {
  try { return localStorage.getItem(LS_KEY) === 'true' } catch { return false }
}

export default function LoginGate({ children }) {
  const [authed,   setAuthed]   = useState(isAuthed)
  const [password, setPassword] = useState('')
  const [loading,  setLoading]  = useState(false)
  const [error,    setError]    = useState(null)

  if (authed) return children

  async function submit(e) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      if (res.ok) {
        localStorage.setItem(LS_KEY, 'true')
        setAuthed(true)
      } else {
        setError('Incorrect password')
        setPassword('')
      }
    } catch {
      setError('Could not connect')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-tac-900 flex items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="flex items-center justify-center mb-8">
          <div className="w-12 h-12 rounded-2xl bg-flo/10 border border-flo/25 flex items-center justify-center">
            <Lock size={22} className="text-flo" />
          </div>
        </div>
        <h1 className="text-2xl font-bold text-tac-100 text-center mb-1">Content Command Center</h1>
        <p className="text-sm text-tac-400 text-center mb-8">Enter your password to continue</p>

        <form onSubmit={submit} className="space-y-3">
          <input
            type="password"
            autoFocus
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="Password"
            className="input-tac w-full text-base py-3"
          />
          {error && <p className="text-xs text-red-400 text-center">{error}</p>}
          <button
            type="submit"
            disabled={loading || !password}
            className="w-full py-3 bg-flo hover:bg-flo/90 text-white font-bold rounded-xl transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {loading ? <><Loader2 size={16} className="animate-spin" /> Checking…</> : 'Enter'}
          </button>
        </form>
      </div>
    </div>
  )
}
