import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { announceAuthChange } from '../hooks/useProfile'
import { ArrowLeft, Eye, EyeOff, LockKeyhole } from 'lucide-react'
import './CustomerAccount.css'

export default function ChangePassword() {
  const navigate = useNavigate()
  const [values, setValues] = useState({ current_password: '', new_password: '', confirm_password: '' })
  const [visible, setVisible] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(event) {
    event.preventDefault(); setError(''); setSuccess(''); setLoading(true)
    try {
      const response = await fetch('http://127.0.0.1:8000/api/accounts/change-password/', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` }, body: JSON.stringify(values),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(Object.values(data).flat().join(' ') || 'Unable to change password.')
      localStorage.removeItem('token'); announceAuthChange(); setSuccess(data.message || 'Password changed.')
      setTimeout(() => navigate('/login'), 1400)
    } catch (err) { setError(err.message || 'Server connection failed.') } finally { setLoading(false) }
  }

  return <main className="customer-account-page"><header className="customer-account-top"><a href="/" className="customer-account-logo">LOURA</a><nav><a href="/home">Home</a><a href="/profile">Profile</a></nav></header><section className="customer-account-content customer-password-content">
    <button className="customer-back" onClick={() => navigate('/profile')}><ArrowLeft size={15}/> Account</button><span className="customer-eyebrow">ACCOUNT SECURITY</span><h1>Change Password</h1><p className="customer-account-lede">Choose a strong password to keep your account secure.</p>
    <form className="customer-password-card" onSubmit={submit}><span className="customer-password-icon"><LockKeyhole size={19}/></span>{[['current_password','Current password'],['new_password','New password'],['confirm_password','Confirm new password']].map(([key,label]) => <label key={key}>{label}<div className="customer-password-input"><input type={visible ? 'text' : 'password'} autoComplete={key === 'current_password' ? 'current-password' : 'new-password'} minLength={8} required value={values[key]} onChange={e => setValues({ ...values, [key]: e.target.value })}/><button type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide passwords' : 'Show passwords'}>{visible ? <EyeOff size={16}/> : <Eye size={16}/>}</button></div>{key === 'current_password' && <button type="button" className="customer-forgot-password" onClick={() => navigate('/forgot-password')}>Forgot password?</button>}</label>)}{error && <p className="customer-error" role="alert">{error}</p>}{success && <p className="customer-success" role="status">{success}</p>}<button className="customer-gold-button" disabled={loading}>{loading ? 'Updating…' : 'Update password'}</button></form>
  </section></main>
}
