import { useEffect, useState } from 'react'
import { BadgeCheck, Save, Store, Truck } from 'lucide-react'
import AdminShell from './AdminShell'
import { adminApi } from './adminApi'
import './AdminSettings.css'

const emptySettings = {
  store_name: '',
  contact_email: '',
  contact_phone: '',
  shipping_charge: '0',
  free_shipping_minimum: '0',
}

export default function AdminSettings() {
  const [settings, setSettings] = useState(emptySettings)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    adminApi('/store-settings/admin/').then(data => {
      if (cancelled) return
      setSettings(Object.fromEntries(Object.keys(emptySettings).map(key => [key, data[key] ?? emptySettings[key]])))
    }).catch(err => {
      if (!cancelled) setError(err.message || 'Unable to load store settings.')
    }).finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [])

  function update(field, value) {
    setSettings(current => ({ ...current, [field]: value }))
  }

  async function saveSettings(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')
    try {
      const data = await adminApi('/store-settings/admin/', { method: 'PATCH', body: JSON.stringify({
        store_name: settings.store_name,
        contact_email: settings.contact_email,
        contact_phone: settings.contact_phone,
        shipping_charge: settings.shipping_charge,
        free_shipping_minimum: settings.free_shipping_minimum,
      }) })
      const saved = data.settings || data
      setSettings(Object.fromEntries(Object.keys(emptySettings).map(key => [key, saved[key] ?? emptySettings[key]])))
      setMessage(data.message || 'Store details saved.')
    } catch (err) {
      setError(err.message || 'Unable to save store settings.')
    } finally {
      setSaving(false)
    }
  }

  return <AdminShell activePage="Settings" title="Settings">
    <main className="admin-settings-page">
      <header className="admin-settings-heading">
        <div><p>SHOP CONFIGURATION</p><h1>Store settings</h1><span>Set your store contact details and checkout delivery charges.</span></div>
        <span className="settings-secure-badge"><Store size={15}/> Store details</span>
      </header>

      <form className="admin-settings-form" onSubmit={saveSettings}>
        <section className="admin-settings-card">
          <div className="settings-card-heading"><span className="settings-icon"><Store size={18}/></span><div><h2>Store contact</h2><p>How customers identify and contact your store.</p></div></div>
          <div className="settings-fields">
            <label>Store name<input required maxLength="200" value={settings.store_name} onChange={event => update('store_name', event.target.value)} disabled={loading}/></label>
            <label>Customer support email<input type="email" value={settings.contact_email} onChange={event => update('contact_email', event.target.value)} disabled={loading}/></label>
            <label>Customer support phone<input type="tel" value={settings.contact_phone} onChange={event => update('contact_phone', event.target.value)} disabled={loading}/></label>
          </div>
        </section>

        <section className="admin-settings-card">
          <div className="settings-card-heading"><span className="settings-icon delivery"><Truck size={18}/></span><div><h2>Delivery charges</h2><p>These values are shown in the checkout total.</p></div></div>
          <div className="settings-fields">
            <label>Standard delivery charge (₹)<input type="number" min="0" step="0.01" value={settings.shipping_charge} onChange={event => update('shipping_charge', event.target.value)} disabled={loading}/></label>
            <label>Free delivery above (₹)<input type="number" min="0" step="0.01" value={settings.free_shipping_minimum} onChange={event => update('free_shipping_minimum', event.target.value)} disabled={loading}/></label>
          </div>
        </section>

        {error && <p className="settings-feedback error" role="alert">{error}</p>}
        {message && <p className="settings-feedback success" role="status"><BadgeCheck size={15}/>{message}</p>}
        <footer><button className="settings-save-button" type="submit" disabled={loading || saving}>{saving ? 'Saving…' : <><Save size={14}/> Save changes</>}</button></footer>
      </form>
    </main>
  </AdminShell>
}
