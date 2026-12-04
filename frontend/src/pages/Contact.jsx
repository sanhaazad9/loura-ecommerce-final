import { useEffect, useState } from 'react'
import { Mail, Phone } from 'lucide-react'
import Navbar from './components/Navbar'
import SiteFooter from './components/SiteFooter'
import useProfile from '../hooks/useProfile'
import './Contact.css'

const API = 'http://127.0.0.1:8000/api'

export default function Contact() {
  const token = localStorage.getItem('token')
  const { profileImage, initial } = useProfile()
  const [store, setStore] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    fetch(`${API}/store-settings/public/`, { cache: 'no-store' })
      .then(async response => {
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data.detail || data.message || 'Contact details are not available right now.')
        return data
      })
      .then(data => { if (active) setStore(data) })
      .catch(err => { if (active) setError(err.message) })
    return () => { active = false }
  }, [])

  const hasContact = store?.contact_email || store?.contact_phone

  return <div className="contact-page">
    <Navbar isLoggedIn={Boolean(token)} profileImage={profileImage} initial={initial}/>
    <main className="contact-content">
      <p className="contact-eyebrow">WE’RE HERE TO HELP</p>
      <h1>Contact {store?.store_name || 'our team'}</h1>
      <p className="contact-intro">Questions about an order or a product? Get in touch with our customer support team.</p>

      {error ? <p className="contact-notice" role="status">{error}</p> : !store ? <p className="contact-notice">Loading contact details…</p> : hasContact ? <div className="contact-methods">
        {store.contact_email && <a className="contact-method" href={`mailto:${store.contact_email}`}><span><Mail size={20}/></span><div><small>Email us</small><strong>{store.contact_email}</strong></div></a>}
        {store.contact_phone && <a className="contact-method" href={`tel:${store.contact_phone.replace(/[^\d+]/g, '')}`}><span><Phone size={20}/></span><div><small>Call us</small><strong>{store.contact_phone}</strong></div></a>}
      </div> : <p className="contact-notice">Our customer support contact details will be listed here soon.</p>}
    </main>
    <SiteFooter/>
  </div>
}
