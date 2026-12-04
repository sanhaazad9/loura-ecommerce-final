import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import './Admin.css'

export default function AdminLogin() {
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError('')
    setLoading(true)

    try {
      const response = await fetch(
        'http://127.0.0.1:8000/api/accounts/admin/login/',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ email, password }),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Unable to sign in.')
      }

      // Save admin authentication details
      localStorage.setItem('adminToken', data.token)
      localStorage.setItem('adminName', data.user.name)

      // Navigate to Admin Dashboard after successful login
      navigate('/admin/dashboard', { replace: true })

    } catch (err) {
      setError(err.message || 'Server connection failed.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="admin-login-page">
      <form className="admin-login-card" onSubmit={submit}>
        <a href="/" className="admin-wordmark">
          LOURA
        </a>

        <span className="admin-kicker">ADMIN</span>

        <h1>Admin login</h1>

        <p className="admin-login-subtitle">
          Login to manage your store.
        </p>

        <label htmlFor="admin-email">Email</label>

        <input
          id="admin-email"
          type="email"
          autoComplete="username"
          placeholder="admin@lourajewelry.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <label htmlFor="admin-password">Password</label>

        <div className="admin-password-field">
          <input
            id="admin-password"
            type={visible ? 'text' : 'password'}
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          <button
            type="button"
            aria-label={visible ? 'Hide password' : 'Show password'}
            onClick={() => setVisible(!visible)}
          >
            {visible ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        </div>

        {error && (
          <p className="admin-error" role="alert">
            {error}
          </p>
        )}

        <button
          className="admin-primary-button"
          type="submit"
          disabled={loading}
        >
          {loading ? 'Signing in…' : 'Login'}
        </button>
      </form>
    </main>
  )
}