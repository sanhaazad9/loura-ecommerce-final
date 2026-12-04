
import { useCallback, useEffect, useRef, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { announceAuthChange } from '../hooks/useProfile'
import './Login.css'

function Login() {
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [checkingSession, setCheckingSession] = useState(() => Boolean(localStorage.getItem('token')))
  const googleButtonRef = useRef(null)
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim()

  useEffect(() => {
    const token = localStorage.getItem('token')
    if (!token) {
      setCheckingSession(false)
      return undefined
    }

    const controller = new AbortController()
    let active = true

    fetch('http://127.0.0.1:8000/api/accounts/profile/', {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
      .then(response => {
        if (response.ok) {
          navigate('/', { replace: true })
        } else if (response.status === 401 || response.status === 403) {
          localStorage.removeItem('token')
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setCheckingSession(false)
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [navigate])

  const handleGoogleCredential = useCallback(async (credential) => {
    setError('')
    setLoading(true)
    try {
      const response = await fetch('http://127.0.0.1:8000/api/accounts/google-login/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Google sign-in failed.')
      localStorage.setItem('token', data.token)
      announceAuthChange()
      navigate('/')
    } catch (err) {
      setError(err.message || 'Google sign-in failed.')
    } finally {
      setLoading(false)
    }
  }, [navigate])

  useEffect(() => {
    if (!googleClientId) return undefined
    let active = true
    const renderButton = () => {
      if (!active || !googleButtonRef.current || !window.google?.accounts?.id) return
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: (response) => handleGoogleCredential(response.credential),
      })
      window.google.accounts.id.renderButton(googleButtonRef.current, {
        type: 'standard', theme: 'outline', size: 'large', text: 'continue_with',
        shape: 'rectangular', width: Math.min(320, googleButtonRef.current.clientWidth || 320), logo_alignment: 'left',
      })
    }
    let script = document.getElementById('google-identity-script')
    if (window.google?.accounts?.id) {
      renderButton()
    } else {
      if (!script) {
        script = document.createElement('script')
        script.id = 'google-identity-script'
        script.src = 'https://accounts.google.com/gsi/client'
        script.async = true
        script.defer = true
        document.head.appendChild(script)
      }
      script.addEventListener('load', renderButton)
      script.addEventListener('error', () => setError('Google sign-in could not load. Check your internet connection.'))
    }
    return () => {
      active = false
      script?.removeEventListener('load', renderButton)
    }
  }, [googleClientId, handleGoogleCredential])

  async function handleLogin(e) {
    e.preventDefault()
    setError('')

    if (!email || !password) {
      setError('Please fill all fields')
      return
    }

    if (!email.includes('@') || !email.includes('.')) {
      setError('Enter a valid email address')
      return
    }

    if (password.length < 8) {
      setError('Password must contain at least 8 characters')
      return
    }

    setLoading(true)

    try {
      const response = await fetch(
        'http://127.0.0.1:8000/api/accounts/login/',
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
        setError(data.error || 'Login failed')
        return
      }

      localStorage.setItem('token', data.token)
      announceAuthChange()

      navigate('/')
    } catch {
      setError('Server connection failed')
    } finally {
      setLoading(false)
    }
  }

  if (checkingSession) {
    return (
      <div className="login-page">
        <div className="login-container">
          <h1 className="login-logo">LOURA</h1>
          <p className="login-subtitle">Checking your session…</p>
        </div>
      </div>
    )
  }

  return (
    <div className="login-page">
      <div className="login-container">

        <h1 className="login-logo">LOURA</h1>

        <h2>Welcome back</h2>

        <p className="login-subtitle">
          Login to your account
        </p>

        <form onSubmit={handleLogin}>

          <input
            type="email"
            autoComplete="username"
            placeholder="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />

          <div className="login-password">

            <input
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            <button
              type="button"
              className="login-eye"
              onClick={() => setShowPassword(!showPassword)}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>

          </div>

          <div className="login-forgot">
            <span onClick={() => navigate('/forgot-password')}>
              Forgot Password?
            </span>
          </div>

          <button
            type="submit"
            className="login-button"
            disabled={loading}
          >
            {loading ? 'Logging in...' : 'Login'}
          </button>

        </form>

        <div className="login-divider"><span>or continue with</span></div>
        {googleClientId ? (
          <div className="google-signin-wrap" ref={googleButtonRef} aria-label="Continue with Google" />
        ) : (
          <button className="google-fallback-button" type="button" onClick={() => setError('Add VITE_GOOGLE_CLIENT_ID to frontend/.env and GOOGLE_CLIENT_ID to backend/.env to enable Google sign-in.')}>
            <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.72 7.18l7.62 5.91c4.45-4.1 7.14-10.14 7.14-17.56z"/><path fill="#FBBC05" d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.19a23.98 23.98 0 0 0 0 21.56l7.98-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.94-2.13 15.92-5.89l-7.62-5.91c-2.12 1.42-4.84 2.26-8.3 2.26-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>
            Continue with Google
          </button>
        )}

        {error && (
          <p className="login-error">{error}</p>
        )}

        <p className="login-signup">
          Don't have an account?{' '}
          <span onClick={() => navigate('/register')}>
            Sign up
          </span>
        </p>

      </div>
    </div>
  )
}

export default Login
