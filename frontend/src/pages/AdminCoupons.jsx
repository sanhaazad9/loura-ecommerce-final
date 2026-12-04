import { useEffect, useState } from 'react'
import { BadgePercent, CalendarDays, Check, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import AdminShell from './AdminShell'
import { adminApi } from './adminApi'
import './AdminPromotions.css'

const blankCoupon = { code:'', description:'', discount_type:'percentage', discount_value:'', minimum_order_amount:'0', maximum_discount:'', usage_limit:'', per_user_limit:'1', start_date:'', expiry_date:'', is_active:true }
const localDateTime = value => {
  if (!value) return ''
  const date = new Date(value)
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 16)
}
const dateForApi = value => value ? new Date(value).toISOString() : ''
const money = value => `₹${Number(value || 0).toLocaleString('en-IN')}`

export default function AdminCoupons() {
  const [coupons, setCoupons] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [form, setForm] = useState(blankCoupon)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let cancelled = false
    adminApi('/coupons/admin/').then(data => { if (!cancelled) setCoupons(Array.isArray(data) ? data : data.results || []) })
      .catch(err => { if (!cancelled) setError(err.message || 'Unable to load coupons.') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [reload])

  function openForm(coupon = null) {
    setEditing(coupon)
    setForm(coupon ? {
      code:coupon.code || '', description:coupon.description || '', discount_type:coupon.discount_type || 'percentage',
      discount_value:String(coupon.discount_value ?? ''), minimum_order_amount:String(coupon.minimum_order_amount ?? 0),
      maximum_discount:coupon.maximum_discount ?? '', usage_limit:coupon.usage_limit ?? '', per_user_limit:String(coupon.per_user_limit ?? 1),
      start_date:localDateTime(coupon.start_date), expiry_date:localDateTime(coupon.expiry_date), is_active:Boolean(coupon.is_active),
    } : { ...blankCoupon })
    setError('')
    setShowForm(true)
  }

  async function saveCoupon(event) {
    event.preventDefault()
    setSaving(true); setError(''); setNotice('')
    const payload = {
      ...form,
      code:form.code.trim().toUpperCase(),
      discount_value:Number(form.discount_value),
      minimum_order_amount:Number(form.minimum_order_amount || 0),
      maximum_discount:form.maximum_discount === '' ? null : Number(form.maximum_discount),
      usage_limit:form.usage_limit === '' ? null : Number(form.usage_limit),
      per_user_limit:Number(form.per_user_limit || 1),
      start_date:dateForApi(form.start_date), expiry_date:dateForApi(form.expiry_date),
    }
    try {
      await adminApi(editing ? `/coupons/admin/${editing.id}/` : '/coupons/admin/', { method:editing ? 'PATCH' : 'POST', body:JSON.stringify(payload) })
      setShowForm(false); setEditing(null); setNotice(`Coupon ${payload.code} ${editing ? 'updated' : 'created'}.`); setReload(value => value + 1)
    } catch (err) { setError(err.message || 'Unable to save coupon.') }
    finally { setSaving(false) }
  }

  async function toggleCoupon(coupon) {
    setError(''); setNotice('')
    try { await adminApi(`/coupons/admin/${coupon.id}/toggle/`, { method:'PATCH' }); setReload(value => value + 1); setNotice(`${coupon.code} status updated.`) }
    catch (err) { setError(err.message || 'Unable to update coupon status.') }
  }

  async function deleteCoupon() {
    try { await adminApi(`/coupons/admin/${deleting.id}/`, { method:'DELETE' }); setNotice(`Coupon ${deleting.code} deleted.`); setDeleting(null); setReload(value => value + 1) }
    catch (err) { setError(err.message || 'Unable to delete coupon.'); setDeleting(null) }
  }

  const filtered = coupons.filter(coupon => `${coupon.code} ${coupon.description}`.toLowerCase().includes(search.trim().toLowerCase()))

  return <AdminShell activePage="Coupons" title="Coupons">
    <main className="admin-promo-page">
      <header className="admin-promo-heading"><div><p className="admin-promo-eyebrow">CUSTOMER INCENTIVES</p><h1>Coupons</h1><p>Create checkout codes and control their limits and dates.</p></div><button className="promo-primary" type="button" onClick={() => openForm()}><Plus size={15}/> New coupon</button></header>
      <section className="promo-summary-grid"><article><span><BadgePercent size={18}/></span><div><small>Total coupons</small><strong>{loading ? '—' : coupons.length}</strong></div></article><article><span className="promo-summary-active"><Check size={18}/></span><div><small>Active</small><strong>{loading ? '—' : coupons.filter(item => item.is_active).length}</strong></div></article><article><span className="promo-summary-date"><CalendarDays size={18}/></span><div><small>Currently valid</small><strong>{loading ? '—' : coupons.filter(item => item.is_valid).length}</strong></div></article></section>
      <section className="promo-card"><div className="promo-toolbar"><h2>All coupons</h2><label className="promo-search"><Search size={16}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search code or description" aria-label="Search coupons"/></label></div>
        {error && <div className="promo-alert error" role="alert">{error}</div>}{notice && <div className="promo-alert success" role="status">{notice}</div>}
        <div className="promo-table-scroll"><table className="promo-table"><thead><tr><th>Coupon</th><th>Discount</th><th>Minimum order</th><th>Usage</th><th>Validity</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          {loading ? <tr><td colSpan="7" className="promo-empty">Loading coupons…</td></tr> : filtered.length === 0 ? <tr><td colSpan="7" className="promo-empty">{coupons.length ? 'No coupons match your search.' : 'No coupons yet. Create your first checkout code.'}</td></tr> : filtered.map(coupon => <tr key={coupon.id}>
            <td><strong className="promo-code">{coupon.code}</strong><small className="promo-description">{coupon.description || '—'}</small></td>
            <td><strong>{coupon.discount_type === 'percentage' ? `${Number(coupon.discount_value)}%` : money(coupon.discount_value)}</strong>{coupon.maximum_discount && coupon.discount_type === 'percentage' ? <small className="promo-description">Up to {money(coupon.maximum_discount)}</small> : null}</td>
            <td>{money(coupon.minimum_order_amount)}</td>
            <td>{coupon.used_count}{coupon.usage_limit ? ` / ${coupon.usage_limit}` : ' / Unlimited'}<small className="promo-description">{coupon.per_user_limit} per customer</small></td>
            <td>{new Date(coupon.start_date).toLocaleDateString('en-IN')}<small className="promo-description">to {new Date(coupon.expiry_date).toLocaleDateString('en-IN')}</small></td>
            <td><button type="button" className={`promo-status-toggle ${coupon.is_active ? 'active' : ''}`} onClick={() => toggleCoupon(coupon)}>{coupon.is_active ? 'Active' : 'Paused'}</button>{coupon.is_active && !coupon.is_valid && <small className="promo-expired">Not currently valid</small>}</td>
            <td><div className="promo-actions"><button type="button" title="Edit coupon" aria-label={`Edit ${coupon.code}`} onClick={() => openForm(coupon)}><Pencil size={14}/></button><button type="button" className="danger" title="Delete coupon" aria-label={`Delete ${coupon.code}`} onClick={() => setDeleting(coupon)}><Trash2 size={14}/></button></div></td>
          </tr>)}
        </tbody></table></div>
      </section>
      {showForm && <div className="promo-overlay" onClick={() => setShowForm(false)}><form className="promo-modal" onSubmit={saveCoupon} onClick={event => event.stopPropagation()}><header><div><span>CHECKOUT DISCOUNT</span><h2>{editing ? 'Edit coupon' : 'Create a coupon'}</h2></div><button type="button" aria-label="Close" onClick={() => setShowForm(false)}><X size={18}/></button></header>
        {error && <div className="promo-alert error" role="alert">{error}</div>}
        <div className="promo-form-grid">
          <label>Coupon code<input required maxLength="50" value={form.code} onChange={event => setForm({ ...form, code:event.target.value.toUpperCase() })} placeholder="WELCOME10"/></label>
          <label>Description<input value={form.description} onChange={event => setForm({ ...form, description:event.target.value })} placeholder="A short note for the team"/></label>
          <label>Discount type<select value={form.discount_type} onChange={event => setForm({ ...form, discount_type:event.target.value })}><option value="percentage">Percentage</option><option value="fixed">Fixed amount</option></select></label>
          <label>{form.discount_type === 'percentage' ? 'Discount (%)' : 'Discount amount (₹)'}<input required type="number" min="0.01" step="0.01" max={form.discount_type === 'percentage' ? 100 : undefined} value={form.discount_value} onChange={event => setForm({ ...form, discount_value:event.target.value })}/></label>
          <label>Minimum order (₹)<input type="number" min="0" step="0.01" value={form.minimum_order_amount} onChange={event => setForm({ ...form, minimum_order_amount:event.target.value })}/></label>
          {form.discount_type === 'percentage' && <label>Maximum discount (₹)<input type="number" min="0.01" step="0.01" value={form.maximum_discount} onChange={event => setForm({ ...form, maximum_discount:event.target.value })} placeholder="No cap"/></label>}
          <label>Total usage limit<input type="number" min="1" step="1" value={form.usage_limit} onChange={event => setForm({ ...form, usage_limit:event.target.value })} placeholder="Unlimited"/></label>
          <label>Uses per customer<input type="number" required min="1" step="1" value={form.per_user_limit} onChange={event => setForm({ ...form, per_user_limit:event.target.value })}/></label>
          <label>Starts<input required type="datetime-local" value={form.start_date} onChange={event => setForm({ ...form, start_date:event.target.value })}/></label>
          <label>Expires<input required type="datetime-local" value={form.expiry_date} onChange={event => setForm({ ...form, expiry_date:event.target.value })}/></label>
          <label className="promo-checkbox"><input type="checkbox" checked={form.is_active} onChange={event => setForm({ ...form, is_active:event.target.checked })}/> Coupon is active</label>
        </div>
        <footer><button type="button" className="promo-secondary" onClick={() => setShowForm(false)}>Cancel</button><button type="submit" className="promo-primary" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create coupon'}</button></footer>
      </form></div>}
      {deleting && <div className="promo-overlay" onClick={() => setDeleting(null)}><section className="promo-confirm" onClick={event => event.stopPropagation()}><h2>Delete {deleting.code}?</h2><p>This coupon will be removed and can no longer be used.</p><footer><button className="promo-secondary" type="button" onClick={() => setDeleting(null)}>Keep coupon</button><button className="promo-danger" type="button" onClick={deleteCoupon}>Delete coupon</button></footer></section></div>}
    </main>
  </AdminShell>
}
