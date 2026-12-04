import { useState, useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import './ForgotPassOTP.css'

function ForgotPassOTP() {
  const [otp, setOtp] = useState(['', '', '', '', '', ''])
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [timer, setTimer] = useState(60)
  const [canResend, setCanResend] = useState(false)
  const [loading, setLoading] = useState(false)
  const [resendLoading, setResendLoading] = useState(false)

  const navigate = useNavigate()
  const location = useLocation()

  const email = location.state?.email || ''

  const API_URL = 'http://127.0.0.1:8000/api/accounts'

  // Countdown Timer
  useEffect(() => {
    if (timer === 0) {
      setCanResend(true)
      return
    }

    const interval = setInterval(() => {
      setTimer((prev) => prev - 1)
    }, 1000)

    return () => clearInterval(interval)
  }, [timer])

  // OTP Input
  const handleChange = (value, index) => {
    if (!/^\d?$/.test(value)) return

    const updatedOtp = [...otp]
    updatedOtp[index] = value

    setOtp(updatedOtp)
    setError('')
    setMessage('')

    if (value && index < 5) {
      document.getElementById(`forgot-otp-${index + 1}`)?.focus()
    }
  }

  // Verify OTP
  const handleSubmit = async (e) => {
    e.preventDefault()

    const enteredOtp = otp.join('')

    if (!email) {
      setError('Email not found. Please try again.')
      return
    }

    if (enteredOtp.length !== 6) {
      setError('Please enter the complete OTP')
      return
    }

    try {
      setLoading(true)
      setError('')
      setMessage('')

      const response = await fetch(
        `${API_URL}/verify-forgot-password-otp/`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: email,
            otp: enteredOtp,
          }),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.error || 'Invalid OTP. Please try again.'
        )
      }

      setMessage('OTP verified successfully!')

      navigate('/email-verified', {
        state: { email, verified: true },
      })

    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  // Resend OTP
  const handleResend = async () => {
    if (!canResend || resendLoading) return

    try {
      setResendLoading(true)
      setError('')
      setMessage('')

      const response = await fetch(
        `${API_URL}/resend-forgot-password-otp/`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: email,
          }),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.error || 'Unable to resend OTP'
        )
      }

      setOtp(['', '', '', '', '', ''])
      setTimer(60)
      setCanResend(false)
      setMessage('New OTP sent successfully!')

    } catch (err) {
      setError(err.message)
    } finally {
      setResendLoading(false)
    }
  }

  return (
    <div className="forgot-otp-page">

      <div className="forgot-otp-container">

        <h1 className="forgot-otp-logo">LOURA</h1>

        <h2>Verify OTP</h2>

        <p className="forgot-otp-subtitle">
          We've sent a verification code to your email address.
          Please enter the OTP below.
        </p>

        <p className="forgot-otp-email">
          {email}
        </p>

        <form onSubmit={handleSubmit}>

          <div className="forgot-otp-inputs">

            {otp.map((digit, index) => (
              <input
                key={index}
                id={`forgot-otp-${index}`}
                type="text"
                inputMode="numeric"
                maxLength="1"
                value={digit}
                onChange={(e) =>
                  handleChange(e.target.value, index)
                }
              />
            ))}

          </div>

          {error && (
            <p className="forgot-otp-error">
              {error}
            </p>
          )}

          {message && (
            <p className="forgot-otp-message">
              {message}
            </p>
          )}

          <button
            type="submit"
            className="forgot-otp-button"
            disabled={loading}
          >
            {loading ? 'Verifying...' : 'Verify OTP'}
          </button>

        </form>

        {/* Resend Timer */}

        <div className="forgot-otp-resend">

          {!canResend ? (

            <p>
              Resend OTP in{' '}
              <span className="forgot-otp-timer">
                00:{String(timer).padStart(2, '0')}
              </span>
            </p>

          ) : (

            <p>
              Didn't receive the code?{' '}

              <span onClick={handleResend}>
                {resendLoading ? 'Sending...' : 'Resend OTP'}
              </span>

            </p>

          )}

        </div>

        <div className="forgot-otp-back">

          <span onClick={() => navigate('/forgot-password')}>
            Back
          </span>

        </div>

      </div>

    </div>
  )
}

export default ForgotPassOTP
