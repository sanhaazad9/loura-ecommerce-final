import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import './Otp.css'

function Otp() {
  const [otp, setOtp] = useState(['', '', '', '', '', ''])
  const [timer, setTimer] = useState(60)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)

  const inputRefs = useRef([])
  const location = useLocation()
  const navigate = useNavigate()

  const email = location.state?.email || ''

  useEffect(() => {
    if (timer <= 0) return

    const interval = setInterval(() => {
      setTimer((prev) => prev - 1)
    }, 1000)

    return () => clearInterval(interval)
  }, [timer])

  const handleChange = (e, index) => {
    const value = e.target.value.replace(/\D/g, '')

    const updatedOtp = [...otp]
    updatedOtp[index] = value.slice(-1)

    setOtp(updatedOtp)
    setError('')
    setMessage('')

    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus()
    }
  }

  const handleKeyDown = (e, index) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus()
    }
  }

  // VERIFY OTP
  const handleVerify = async (e) => {
    e.preventDefault()

    const enteredOtp = otp.join('')

    if (enteredOtp.length !== 6) {
      setError('Please enter all 6 digits.')
      return
    }

    if (!email) {
      setError('Email not found. Please register again.')
      return
    }

    setLoading(true)
    setError('')
    setMessage('')

    try {
      const response = await fetch(
        'http://127.0.0.1:8000/api/accounts/verify-registration-otp/',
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
        setError(
          data.message ||
          data.error ||
          'Invalid or expired OTP.'
        )
        return
      }

      setMessage(data.message || 'Registration successful!')

      setTimeout(() => {
        navigate('/login')
      }, 1500)

    } catch (err) {
      setError('Unable to connect to the server.')
    } finally {
      setLoading(false)
    }
  }

  // RESEND OTP
  const handleResend = async () => {
    if (timer > 0 || loading) return

    setLoading(true)
    setError('')
    setMessage('')

    try {
      const response = await fetch(
        'http://127.0.0.1:8000/api/accounts/resend-otp/',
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
        setError(data.message || 'Unable to resend OTP.')
        return
      }

      setOtp(['', '', '', '', '', ''])
      setTimer(60)
      setMessage(data.message || 'New OTP sent successfully!')

      inputRefs.current[0]?.focus()

    } catch (err) {
      setError('Unable to connect to the server.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="otp-page">
      <div className="otp-container">

        <h1 className="otp-logo">LOURA</h1>

        <h2>Verify Your Email</h2>

        <p className="otp-subtitle">
          We have sent a verification code to
        </p>

        <p className="otp-email">
          {email || 'your email address'}
        </p>

        <form onSubmit={handleVerify}>

          <div className="otp-inputs">
            {otp.map((digit, index) => (
              <input
                key={index}
                ref={(element) => {
                  inputRefs.current[index] = element
                }}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={1}
                value={digit}
                onChange={(e) => handleChange(e, index)}
                onKeyDown={(e) => handleKeyDown(e, index)}
              />
            ))}
          </div>

          {error && <p className="otp-error">{error}</p>}

          {message && <p className="otp-message">{message}</p>}

          <button
            type="submit"
            className="otp-button"
            disabled={loading}
          >
            {loading ? 'Please wait...' : 'Verify OTP'}
          </button>

        </form>

        <div className="otp-resend">
          {timer > 0 ? (
            <p>
              Resend OTP in{' '}
              <span>
                {String(Math.floor(timer / 60)).padStart(2, '0')}:
                {String(timer % 60).padStart(2, '0')}
              </span>
            </p>
          ) : (
            <p>
              Didn't receive the code?{' '}
              <span onClick={handleResend}>
                Resend OTP
              </span>
            </p>
          )}
        </div>

        <p className="otp-back">
          <span onClick={() => navigate('/register')}>
            Back to Register
          </span>
        </p>

      </div>
    </div>
  )
}

export default Otp