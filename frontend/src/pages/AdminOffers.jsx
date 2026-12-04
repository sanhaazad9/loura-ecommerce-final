import { useEffect, useMemo, useState } from 'react'
import { Check, Clock3, Pencil, Plus, Search, Tag, Trash2, X } from 'lucide-react'
import AdminShell from './AdminShell'
import { adminApi, imageUrl } from './adminApi'
import './AdminPromotions.css'

const blankOffer = { name:'', description:'', offer_type:'product', product:'', category:'', collection:'', discount_type:'percentage', discount_value:'', maximum_discount:'', start_date:'', expiry_date:'', is_active:true }
const asLocalDate = value => { if (!value) return ''; const date = new Date(value); date.setMinutes(date.getMinutes() - date.getTimezoneOffset()); return date.toISOString().slice(0,16) }
const asApiDate = value => value ? new Date(value).toISOString() : ''
const money = value => `₹${Number(value || 0).toLocaleString('en-IN')}`

export default function AdminOffers() {
  const [offers, setOffers] = useState([])
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [collections, setCollections] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [form, setForm] = useState(blankOffer)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true); setError('')
      try {
        const [offerData, categoryData, collectionData] = await Promise.all([adminApi('/offers/admin/'), adminApi('/categories/?page_size=100'), adminApi('/admin/collections/?page_size=100&status=active')])
        let page = 1, pageCount = 1
        const productData = []
        while (page <= pageCount) {
          const result = await adminApi(`/admin/products/?page=${page}&page_size=50&sort=name_asc`)
          productData.push(...(result.results || []))
          pageCount = Math.max(1, Math.ceil((result.count || 0) / 50))
          page += 1
        }
        if (!cancelled) {
          setOffers(Array.isArray(offerData) ? offerData : offerData.results || [])
          setCategories(Array.isArray(categoryData) ? categoryData : categoryData.results || [])
          setCollections(Array.isArray(collectionData) ? collectionData : collectionData.results || [])
          setProducts(productData)
        }
      } catch (err) { if (!cancelled) setError(err.message || 'Unable to load offers.') }
      finally { if (!cancelled) setLoading(false) }
    }
    load()
    return () => { cancelled = true }
  }, [reload])

  const productById = useMemo(() => Object.fromEntries(products.map(item => [String(item.id), item])), [products])
  const categoryById = useMemo(() => Object.fromEntries(categories.map(item => [String(item.id), item])), [categories])
  const collectionById = useMemo(() => Object.fromEntries(collections.map(item => [String(item.id), item])), [collections])
  const filtered = offers.filter(offer => `${offer.name} ${offer.description}`.toLowerCase().includes(search.trim().toLowerCase()))

  function openForm(offer = null) {
    setEditing(offer)
    setForm(offer ? {
      name:offer.name || '', description:offer.description || '', offer_type:offer.offer_type || 'product',
      product:offer.product ? String(offer.product) : '', category:offer.category ? String(offer.category) : '',
      collection:offer.collection ? String(offer.collection) : '',
      discount_type:offer.discount_type || 'percentage', discount_value:String(offer.discount_value ?? ''),
      maximum_discount:offer.maximum_discount ?? '', start_date:asLocalDate(offer.start_date), expiry_date:asLocalDate(offer.expiry_date), is_active:Boolean(offer.is_active),
    } : { ...blankOffer })
    setError(''); setShowForm(true)
  }

  async function saveOffer(event) {
    event.preventDefault(); setSaving(true); setError(''); setNotice('')
    const productOffer = form.offer_type === 'product'
    const payload = {
      name:form.name.trim(), description:form.description.trim(), offer_type:form.offer_type,
      product:productOffer ? Number(form.product) : null,
      category:form.offer_type === 'category' ? Number(form.category) : null,
      collection:form.offer_type === 'collection' ? Number(form.collection) : null,
      discount_type:form.discount_type, discount_value:Number(form.discount_value),
      maximum_discount:form.discount_type === 'percentage' && form.maximum_discount !== '' ? Number(form.maximum_discount) : null,
      start_date:asApiDate(form.start_date), expiry_date:asApiDate(form.expiry_date), is_active:form.is_active,
    }
    try {
      const result = await adminApi(editing ? `/offers/admin/${editing.id}/` : '/offers/admin/', { method:editing ? 'PATCH' : 'POST', body:JSON.stringify(payload) })
      setShowForm(false); setEditing(null); setNotice(`Offer “${payload.name}” ${editing ? 'updated' : 'created'}.`); setReload(value => value + 1)
      return result
    } catch (err) { setError(err.message || 'Unable to save offer.') }
    finally { setSaving(false) }
  }

  async function toggleOffer(offer) {
    setError(''); setNotice('')
    try { await adminApi(`/offers/admin/${offer.id}/toggle/`, { method:'PATCH' }); setNotice(`${offer.name} status updated.`); setReload(value => value + 1) }
    catch (err) { setError(err.message || 'Unable to update offer.') }
  }

  async function deleteOffer() {
    try { await adminApi(`/offers/admin/${deleting.id}/`, { method:'DELETE' }); setNotice(`Offer “${deleting.name}” deleted.`); setDeleting(null); setReload(value => value + 1) }
    catch (err) { setError(err.message || 'Unable to delete offer.'); setDeleting(null) }
  }

  return <AdminShell activePage="Offers" title="Offers">
    <main className="admin-promo-page">
      <header className="admin-promo-heading"><div><p className="admin-promo-eyebrow">PRODUCT PROMOTIONS</p><h1>Offers</h1><p>Apply timed discounts to a product, category, or collection.</p></div><button className="promo-primary" type="button" onClick={() => openForm()}><Plus size={15}/> New offer</button></header>
      <section className="promo-summary-grid"><article><span><Tag size={18}/></span><div><small>Total offers</small><strong>{loading ? '—' : offers.length}</strong></div></article><article><span className="promo-summary-active"><Check size={18}/></span><div><small>Active offers</small><strong>{loading ? '—' : offers.filter(item => item.is_active).length}</strong></div></article><article><span className="promo-summary-date"><Clock3 size={18}/></span><div><small>Currently valid</small><strong>{loading ? '—' : offers.filter(item => item.is_valid).length}</strong></div></article></section>
      {error && !showForm && <div className="promo-alert error" role="alert">{error}</div>}{notice && <div className="promo-alert success" role="status">{notice}</div>}
      <section className="promo-card"><div className="promo-toolbar"><h2>Offer campaigns</h2><label className="promo-search"><Search size={16}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search offers" aria-label="Search offers"/></label></div>
        <div className="promo-table-scroll"><table className="promo-table offers-table"><thead><tr><th>Offer</th><th>Applies to</th><th>Discount</th><th>Dates</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          {loading ? <tr><td colSpan="6" className="promo-empty">Loading offers…</td></tr> : filtered.length === 0 ? <tr><td colSpan="6" className="promo-empty">{offers.length ? 'No offers match your search.' : 'No offers yet. Create an offer to apply a discount to products.'}</td></tr> : filtered.map(offer => {
            const product = productById[String(offer.product)]
            const category = categoryById[String(offer.category)]
            const collection = collectionById[String(offer.collection)]
            const image = product?.images?.find(item => item.is_primary)?.image || product?.images?.[0]?.image
            const targetName = offer.offer_type === 'product' ? product?.name : offer.offer_type === 'category' ? category?.name : collection?.name
            const targetLabel = offer.offer_type === 'product' ? 'Product offer' : offer.offer_type === 'category' ? 'Category offer' : 'Collection offer'
            return <tr key={offer.id}>
              <td><strong className="promo-code">{offer.name}</strong><small className="promo-description">{offer.description || '—'}</small></td>
              <td><div className="offer-target"><span className="offer-target-image">{image ? <img src={imageUrl(image)} alt=""/> : <Tag size={15}/>}</span><span><strong>{targetName || (offer.offer_type === 'product' ? 'Selected product' : offer.offer_type === 'category' ? 'Selected category' : 'Selected collection')}</strong><small>{targetLabel}</small></span></div></td>
              <td><strong>{offer.discount_type === 'percentage' ? `${Number(offer.discount_value)}% off` : `${money(offer.discount_value)} off`}</strong>{offer.maximum_discount && offer.discount_type === 'percentage' ? <small className="promo-description">Up to {money(offer.maximum_discount)}</small> : null}</td>
              <td>{new Date(offer.start_date).toLocaleDateString('en-IN')}<small className="promo-description">to {new Date(offer.expiry_date).toLocaleDateString('en-IN')}</small></td>
              <td><button type="button" className={`promo-status-toggle ${offer.is_active ? 'active' : ''}`} onClick={() => toggleOffer(offer)}>{offer.is_active ? 'Active' : 'Paused'}</button>{offer.is_active && !offer.is_valid && <small className="promo-expired">Not currently valid</small>}</td>
              <td><div className="promo-actions"><button type="button" title="Edit offer" aria-label={`Edit ${offer.name}`} onClick={() => openForm(offer)}><Pencil size={14}/></button><button type="button" className="danger" title="Delete offer" aria-label={`Delete ${offer.name}`} onClick={() => setDeleting(offer)}><Trash2 size={14}/></button></div></td>
            </tr>
          })}
        </tbody></table></div>
        <footer className="promo-footnote">Offers apply to a selected product, every eligible product in a category, or all products assigned to a collection.</footer>
      </section>
      {showForm && <div className="promo-overlay" onClick={() => setShowForm(false)}><form className="promo-modal" onSubmit={saveOffer} onClick={event => event.stopPropagation()}><header><div><span>TIME-LIMITED DISCOUNT</span><h2>{editing ? 'Edit offer' : 'Create an offer'}</h2></div><button type="button" aria-label="Close" onClick={() => setShowForm(false)}><X size={18}/></button></header>
        {error && <div className="promo-alert error" role="alert">{error}</div>}
        <div className="promo-form-grid">
          <label>Offer name<input required maxLength="150" value={form.name} onChange={event => setForm({ ...form, name:event.target.value })} placeholder="Weekend ring edit"/></label>
          <label>Description<input value={form.description} onChange={event => setForm({ ...form, description:event.target.value })} placeholder="Short campaign note"/></label>
          <label>Offer type<select value={form.offer_type} onChange={event => setForm({ ...form, offer_type:event.target.value, product:'', category:'', collection:'' })}><option value="product">Selected product</option><option value="category">Category</option><option value="collection">Collection</option></select></label>
          {form.offer_type === 'product' ? <label>Product<select required value={form.product} onChange={event => setForm({ ...form, product:event.target.value })}><option value="">Choose a product</option>{products.map(product => <option key={product.id} value={product.id}>{product.name} — {money(product.price)}</option>)}</select></label> : form.offer_type === 'category' ? <label>Category<select required value={form.category} onChange={event => setForm({ ...form, category:event.target.value })}><option value="">Choose a category</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label> : <label>Collection<select required value={form.collection} onChange={event => setForm({ ...form, collection:event.target.value })}><option value="">Choose a collection</option>{collections.map(collection => <option key={collection.id} value={collection.id}>{collection.name}</option>)}</select></label>}
          <label>Discount type<select value={form.discount_type} onChange={event => setForm({ ...form, discount_type:event.target.value })}><option value="percentage">Percentage</option><option value="fixed">Fixed amount</option></select></label>
          <label>{form.discount_type === 'percentage' ? 'Discount (%)' : 'Discount amount (₹)'}<input required type="number" min="0.01" step="0.01" max={form.discount_type === 'percentage' ? 100 : undefined} value={form.discount_value} onChange={event => setForm({ ...form, discount_value:event.target.value })}/></label>
          {form.discount_type === 'percentage' && <label>Maximum discount (₹)<input type="number" min="0.01" step="0.01" value={form.maximum_discount} onChange={event => setForm({ ...form, maximum_discount:event.target.value })} placeholder="No cap"/></label>}
          <label>Starts<input required type="datetime-local" value={form.start_date} onChange={event => setForm({ ...form, start_date:event.target.value })}/></label>
          <label>Expires<input required type="datetime-local" value={form.expiry_date} onChange={event => setForm({ ...form, expiry_date:event.target.value })}/></label>
          <label className="promo-checkbox"><input type="checkbox" checked={form.is_active} onChange={event => setForm({ ...form, is_active:event.target.checked })}/> Offer is active</label>
        </div>
        <footer><button type="button" className="promo-secondary" onClick={() => setShowForm(false)}>Cancel</button><button type="submit" className="promo-primary" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create offer'}</button></footer>
      </form></div>}
      {deleting && <div className="promo-overlay" onClick={() => setDeleting(null)}><section className="promo-confirm" onClick={event => event.stopPropagation()}><h2>Delete {deleting.name}?</h2><p>This offer will be removed from the selected product or category.</p><footer><button className="promo-secondary" type="button" onClick={() => setDeleting(null)}>Keep offer</button><button className="promo-danger" type="button" onClick={deleteOffer}>Delete offer</button></footer></section></div>}
    </main>
  </AdminShell>
}
