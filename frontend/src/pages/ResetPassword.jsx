
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import './ResetPassword.css'

function ResetPassword() {
  const navigate = useNavigate()
  const location = useLocation()

  const email = location.state?.email || ''
  const emailVerified = location.state?.verified === true

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!email || !emailVerified) {
      navigate('/forgot-password', { replace: true })
    }
  }, [email, emailVerified, navigate])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSuccess('')

    if (password !== confirmPassword) {
      setError('Passwords do not match')
      return
    }

    setLoading(true)

    try {
      const response = await fetch(
        'http://127.0.0.1:8000/api/accounts/reset-password/',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email,
            new_password: password,
            confirm_password: confirmPassword,
          }),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        setError(data.error || 'Password reset failed')
        return
      }

      setSuccess('Password reset successful!')

      setTimeout(() => {
        navigate('/')
      }, 1500)
    } catch {
      setError('Server connection failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="reset-page">
      <div className="reset-container">

        <h1 className="reset-logo">LOURA</h1>

        <h2>Reset Password</h2>

        <p className="reset-subtitle">
          Create a new password for your account
        </p>

        <form onSubmit={handleSubmit}>

          <div className="reset-password-field">
            <input
              type={showPassword ? 'text' : 'password'}
              placeholder="New Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              required
            />

            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          <div className="reset-password-field">
            <input
              type={showConfirm ? 'text' : 'password'}
              placeholder="Confirm Password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              minLength={8}
              required
            />

            <button
              type="button"
              onClick={() => setShowConfirm(!showConfirm)}
            >
              {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          {error && <p className="reset-error">{error}</p>}
          {success && <p className="reset-success">{success}</p>}

          <button type="submit" className="reset-button" disabled={loading}>
            {loading ? 'Updating...' : 'Reset Password'}
          </button>

        </form>

      </div>
    </div>
  )
}

export default ResetPassword
