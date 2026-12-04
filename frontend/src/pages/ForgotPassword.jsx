import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import './ForgotPassword.css'

function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault()

    if (!email.trim()) {
      setError('Please enter your email address')
      return
    }

    if (!/\S+@\S+\.\S+/.test(email)) {
      setError('Please enter a valid email address')
      return
    }

    setError('')
    setLoading(true)

    try {
      const response = await fetch(
        'http://127.0.0.1:8000/api/accounts/forgot-password/',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ email }),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        setError(data.error || data.email?.[0] || 'Failed to send OTP')
        return
      }

      navigate('/otp-sent', {
        state: { email },
      })

    } catch (err) {
      setError('Unable to connect to server. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="forgot-page">
      <div className="forgot-container">

        <h1 className="forgot-logo">LOURA</h1>

        <h2>Forgot Password?</h2>

        <p className="forgot-subtitle">
          Don't worry! Enter your registered email address
          and we'll send you an OTP to reset your password.
        </p>

        <form onSubmit={handleSubmit}>

          <div className="forgot-input-group">
            <label>Email Address</label>

            <input
              type="email"
              placeholder="Enter your email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          {error && <p className="forgot-error">{error}</p>}

          <button
            type="submit"
            className="forgot-button"
            disabled={loading}
          >
            {loading ? 'Sending OTP...' : 'Send OTP'}
          </button>

        </form>

        <p className="forgot-back">
          Remember your password?{' '}
          <span onClick={() => navigate('/login')}>
            Back to Login
          </span>
        </p>

      </div>
    </div>
  )
}

export default ForgotPassword
