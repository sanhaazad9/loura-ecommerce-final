import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import PhoneInput from 'react-phone-number-input'
import 'react-phone-number-input/style.css'
import { apiRequest } from '../services/api'
import './Register.css'

function Register() {
  const navigate = useNavigate()

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [agree, setAgree] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)

  const handleRegister = async (e) => {
    e.preventDefault()

    setError('')
    setSuccess('')

    if (!name.trim() || !email.trim() || !phone || !password) {
      setError('Please fill in all fields')
      return
    }

    if (!email.includes('@') || !email.includes('.')) {
      setError('Please enter a valid email')
      return
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters')
      return
    }

    if (!agree) {
      setError('Please accept the Terms and Conditions')
      return
    }

    try {
      setLoading(true)

      const data = await apiRequest('/accounts/register-otp/', {
        method: 'POST',
        auth: false,
        body: JSON.stringify({
          username: name.trim(),
          email: email.trim(),
          password,
          phone,
        }),
      })

      setSuccess(data.message || 'OTP sent successfully!')

      navigate('/otp', {
        state: {
          email: email.trim(),
          phone,
        },
      })

    } catch (err) {
      console.error('Registration error:', err)
      setError(err.message || 'Registration failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="register-page">
      <div className="register-container">

        <h1 className="register-logo">LOURA</h1>

        <h2>Create Account</h2>

        <p className="register-subtitle">
          Create your account to get started
        </p>

        <form onSubmit={handleRegister}>

          <input
            type="text"
            autoComplete="name"
            placeholder="Full Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          <input
            type="email"
            autoComplete="email"
            placeholder="Email Address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          <div className="register-phone">
            <PhoneInput
              international
              defaultCountry="IN"
              countryCallingCodeEditable={false}
              value={phone}
              onChange={setPhone}
              placeholder="Phone Number"
            />
          </div>

          <div className="register-password">
            <input
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            <button
              type="button"
              className="register-eye"
              onClick={() => setShowPassword(!showPassword)}
            >
              {showPassword ? (
                <EyeOff size={18} />
              ) : (
                <Eye size={18} />
              )}
            </button>
          </div>

          <label className="register-terms">
            <input
              type="checkbox"
              checked={agree}
              onChange={(e) => setAgree(e.target.checked)}
            />

            <span>
              I agree to the Terms and Conditions
            </span>
          </label>

          <button
            type="submit"
            className="register-button"
            disabled={loading}
          >
            {loading ? 'Sending OTP...' : 'Create Account'}
          </button>

        </form>

        {error && (
          <p className="register-error">{error}</p>
        )}

        {success && (
          <p className="register-success">{success}</p>
        )}

        <p className="register-login">
          Already have an account?{' '}
          <span onClick={() => navigate('/')}>
            Login
          </span>
        </p>

      </div>
    </div>
  )
}

export default Register