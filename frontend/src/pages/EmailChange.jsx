import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, MailCheck } from 'lucide-react'
import './CustomerAccount.css'

export default function EmailChange() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const token = localStorage.getItem('token')

  async function requestCode(event) {
    event.preventDefault(); setError(''); setMessage(''); setLoading(true)
    try {
      const response = await fetch('http://127.0.0.1:8000/api/accounts/request-email-change/', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ email }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || data.email?.[0] || 'Unable to send a verification code.')
      setSent(true); setMessage(data.message)
    } catch (err) { setError(err.message) } finally { setLoading(false) }
  }

  async function verify(event) {
    event.preventDefault(); setError(''); setMessage(''); setLoading(true)
    try {
      const response = await fetch('http://127.0.0.1:8000/api/accounts/verify-email-change/', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ email, otp }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || data.otp?.[0] || 'Unable to verify the code.')
      setMessage(data.message); setTimeout(() => navigate('/profile'), 1000)
    } catch (err) { setError(err.message) } finally { setLoading(false) }
  }

  return <main className="customer-account-page"><header className="customer-account-top"><a href="/" className="customer-account-logo">LOURA</a><nav><a href="/home">Home</a><a href="/profile">Profile</a></nav></header><section className="customer-account-content customer-password-content">
    <button className="customer-back" onClick={() => navigate('/profile')}><ArrowLeft size={15}/> Account</button><span className="customer-eyebrow">ACCOUNT SECURITY</span><h1>Change Email</h1><p className="customer-account-lede">Verify your new email address with a one-time code.</p>
    <form className="customer-password-card" onSubmit={sent ? verify : requestCode}><span className="customer-password-icon"><MailCheck size={19}/></span><label>New email address<input type="email" required value={email} disabled={sent} onChange={e => setEmail(e.target.value)} placeholder="you@example.com"/></label>{sent && <label>Six-digit verification code<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000"/></label>}{error && <p className="customer-error" role="alert">{error}</p>}{message && <p className="customer-success" role="status">{message}</p>}<button className="customer-gold-button" disabled={loading}>{loading ? 'Please wait…' : sent ? 'Verify and update email' : 'Send verification code'}</button></form>
  </section></main>
}
