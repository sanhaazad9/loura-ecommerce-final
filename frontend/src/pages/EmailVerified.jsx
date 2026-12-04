import { useEffect } from 'react'
import { BadgeCheck, MailCheck } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import './EmailVerified.css'

export default function EmailVerified() {
  const navigate = useNavigate()
  const location = useLocation()
  const email = location.state?.email || ''
  const verified = location.state?.verified === true

  useEffect(() => {
    if (!email || !verified) {
      navigate('/forgot-password', { replace: true })
    }
  }, [email, navigate, verified])

  return (
    <main className="email-verified-page">
      <section className="email-verified-card">
        <a href="/" className="email-verified-brand">LOURA</a>
        <span className="email-verified-icon"><BadgeCheck size={30} /></span>
        <p className="email-verified-eyebrow"><MailCheck size={14} /> EMAIL CONFIRMED</p>
        <h1>Email verified</h1>
        <p className="email-verified-copy">
          Your email address has been verified. You can now choose a new password.
        </p>
        {email && <p className="email-verified-address">{email}</p>}
        <button
          type="button"
          className="email-verified-continue"
          onClick={() => navigate('/reset-password', { state: { email, verified: true } })}
        >
          Continue to reset password
        </button>
      </section>
    </main>
  )
}
