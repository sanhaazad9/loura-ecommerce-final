import { useEffect } from 'react'
import { MailCheck } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import './EmailVerified.css'

export default function OtpSent() {
  const navigate = useNavigate()
  const location = useLocation()
  const email = location.state?.email || ''

  useEffect(() => {
    if (!email) {
      navigate('/forgot-password', { replace: true })
    }
  }, [email, navigate])

  return (
    <main className="email-verified-page">
      <section className="email-verified-card">
        <a href="/" className="email-verified-brand">LOURA</a>
        <span className="email-verified-icon"><MailCheck size={30} /></span>
        <p className="email-verified-eyebrow"><MailCheck size={14} /> PASSWORD RESET</p>
        <h1>OTP sent</h1>
        <p className="email-verified-copy">
          We sent a six-digit verification code to your email address.
        </p>
        <p className="email-verified-address">{email}</p>
        <button
          type="button"
          className="email-verified-continue"
          onClick={() => navigate('/forgot-password-otp', { state: { email } })}
        >
          Enter verification code
        </button>
      </section>
    </main>
  )
}
