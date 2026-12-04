import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Boxes, Check, Package, RefreshCw, Search, Save, Trash2 } from 'lucide-react'
import AdminShell from './AdminShell'
import AdminConfirmDialog from './AdminConfirmDialog'
import { adminApi, imageUrl } from './adminApi'
import './AdminInventory.css'

const LOW_STOCK_LIMIT = 5

function getStockState(stock) {
  if (stock <= 0) return 'out'
  if (stock <= LOW_STOCK_LIMIT) return 'low'
  return 'healthy'
}

export default function AdminInventory() {
  const [products, setProducts] = useState([])
  const [drafts, setDrafts] = useState({})
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [deletingId, setDeletingId] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false

    async function loadInventory() {
      setLoading(true)
      setError('')
      try {
        let page = 1
        let pageCount = 1
        const allProducts = []
        while (page <= pageCount) {
          const data = await adminApi(`/admin/products/?page=${page}&page_size=50&sort=name_asc`)
          allProducts.push(...(data.results || []))
          pageCount = Math.max(1, Math.ceil((data.count || 0) / 50))
          page += 1
        }
        if (!cancelled) setProducts(allProducts)
      } catch (err) {
        if (!cancelled) setError(err.message || 'Unable to load inventory.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadInventory()
    return () => { cancelled = true }
  }, [reloadKey])

  const counts = useMemo(() => products.reduce((result, product) => {
    const stock = Number(product.stock) || 0
    result.units += stock
    result[getStockState(stock)] += 1
    return result
  }, { units: 0, healthy: 0, low: 0, out: 0 }), [products])

  const visibleProducts = useMemo(() => products.filter(product => {
    const stockState = getStockState(Number(product.stock) || 0)
    const matchesFilter = filter === 'all' || stockState === filter
    const matchesSearch = !search.trim() || `${product.name} ${product.category_name || ''}`.toLowerCase().includes(search.trim().toLowerCase())
    return matchesFilter && matchesSearch
  }), [products, filter, search])

  async function saveStock(product) {
    const rawValue = drafts[product.id]
    if (rawValue === undefined || String(rawValue).trim() === '') return
    const stock = Number(rawValue)
    if (!Number.isInteger(stock) || stock < 0) {
      setError('Stock must be a whole number greater than or equal to zero.')
      return
    }
    setSavingId(product.id)
    setError('')
    setNotice('')
    try {
      await adminApi(`/admin/products/${product.id}/`, {
        method: 'PATCH',
        body: JSON.stringify({ stock }),
      })
      setProducts(current => current.map(item => item.id === product.id ? { ...item, stock } : item))
      setDrafts(current => {
        const next = { ...current }
        delete next[product.id]
        return next
      })
      setNotice(product.is_published && stock > 0
        ? `Stock updated for ${product.name}. Customers can now see it as in stock.`
        : !product.is_published
          ? `Stock updated for ${product.name}, but it is unpublished and remains hidden from the shop.`
          : `Stock updated for ${product.name}. It remains unavailable because its stock is zero.`)
    } catch (err) {
      setError(err.message || 'Unable to update stock.')
    } finally {
      setSavingId(null)
    }
  }

  async function deleteProduct() {
    if (!deleting) return
    setDeletingId(deleting.id)
    setError('')
    setNotice('')
    try {
      await adminApi(`/admin/products/${deleting.id}/`, { method: 'DELETE' })
      setProducts(current => current.filter(product => product.id !== deleting.id))
      setDrafts(current => {
        const next = { ...current }
        delete next[deleting.id]
        return next
      })
      setNotice(`${deleting.name} was deleted from the product catalog.`)
      setDeleting(null)
    } catch (err) {
      setError(err.message || 'Unable to delete product.')
      setDeleting(null)
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <AdminShell activePage="Inventory" title="Inventory">
      <div className="admin-inventory-page">
        <header className="admin-inventory-heading">
          <div>
            <p className="admin-inventory-eyebrow">STOCK CONTROL</p>
            <h1>Inventory</h1>
            <p>Keep track of product availability and update stock on hand.</p>
          </div>
          <button className="inventory-refresh" type="button" onClick={() => setReloadKey(value => value + 1)} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'inventory-spin' : ''} /> Refresh
          </button>
        </header>

        <section className="inventory-summary" aria-label="Inventory summary">
          <article><span className="inventory-summary-icon"><Boxes size={18}/></span><div><small>Products tracked</small><strong>{loading ? '—' : products.length}</strong></div></article>
          <article><span className="inventory-summary-icon units"><Package size={18}/></span><div><small>Units on hand</small><strong>{loading ? '—' : counts.units.toLocaleString('en-IN')}</strong></div></article>
          <article><span className="inventory-summary-icon low"><AlertTriangle size={18}/></span><div><small>Low stock</small><strong>{loading ? '—' : counts.low}</strong></div></article>
          <article><span className="inventory-summary-icon out"><AlertTriangle size={18}/></span><div><small>Out of stock</small><strong>{loading ? '—' : counts.out}</strong></div></article>
        </section>

        <section className="inventory-card">
          <div className="inventory-toolbar">
            <label className="inventory-search"><Search size={16}/><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search products or categories" aria-label="Search products or categories" /></label>
            <div className="inventory-filters" role="group" aria-label="Filter inventory">
              {[['all', 'All products'], ['low', 'Low stock'], ['out', 'Out of stock'], ['healthy', 'In stock']].map(([key, label]) => <button type="button" key={key} className={filter === key ? 'active' : ''} onClick={() => setFilter(key)}>{label}{key === 'low' && !loading ? ` (${counts.low})` : ''}{key === 'out' && !loading ? ` (${counts.out})` : ''}</button>)}
            </div>
          </div>

          {error && <div className="inventory-message error" role="alert">{error}</div>}
          {notice && <div className="inventory-message success" role="status"><Check size={15}/>{notice}</div>}

          <div className="inventory-table-wrap">
            <table className="inventory-table">
              <thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock status</th><th>On hand</th><th>Customer visibility</th><th>Actions</th></tr></thead>
              <tbody>
                {loading ? <tr><td colSpan="7" className="inventory-empty">Loading inventory…</td></tr> : visibleProducts.length === 0 ? <tr><td colSpan="7" className="inventory-empty">{products.length ? 'No products match this search or filter.' : 'No products in inventory yet.'}</td></tr> : visibleProducts.map(product => {
                  const stock = Number(product.stock) || 0
                  const status = getStockState(stock)
                  const image = product.images?.find(item => item.is_primary)?.image || product.images?.[0]?.image
                  const draft = drafts[product.id] ?? String(stock)
                  return <tr key={product.id}>
                    <td><div className="inventory-product"><span className="inventory-product-image">{image ? <img src={imageUrl(image)} alt="" /> : <Package size={18}/>}</span><div><strong>{product.name}</strong><small>Product #{product.id}</small></div></div></td>
                    <td>{product.category_name || 'Uncategorized'}</td>
                    <td>₹{Number(product.price || 0).toLocaleString('en-IN')}</td>
                    <td><span className={`inventory-status ${status}`}>{status === 'healthy' ? 'In stock' : status === 'low' ? 'Low stock' : 'Out of stock'}</span>{status === 'low' && <small className="inventory-low-hint">Restock soon</small>}</td>
                    <td className="inventory-stock-count">{stock}</td>
                    <td><span className={`inventory-publish-state ${product.is_published ? 'published' : 'unpublished'}`}>{product.is_published ? 'Visible in shop' : 'Unpublished'}</span></td>
                    <td><div className="inventory-actions"><div className="inventory-stock-editor"><input aria-label={`Stock quantity for ${product.name}`} type="number" min="0" step="1" value={draft} onChange={event => setDrafts(current => ({ ...current, [product.id]: event.target.value }))} onKeyDown={event => { if (event.key === 'Enter') saveStock(product) }} /><button type="button" onClick={() => saveStock(product)} disabled={savingId === product.id || Number(draft) === stock} aria-label={`Save stock for ${product.name}`}>{savingId === product.id ? <RefreshCw size={14} className="inventory-spin"/> : <Save size={14}/>}</button></div><button className="inventory-delete-button" type="button" onClick={() => setDeleting(product)} disabled={deletingId === product.id} aria-label={`Delete ${product.name}`} title={`Delete ${product.name}`}><Trash2 size={14}/></button></div></td>
                  </tr>
                })}
              </tbody>
            </table>
          </div>
          <footer className="inventory-footer">Low stock is {LOW_STOCK_LIMIT} units or fewer. Stock changes save directly to the product record.</footer>
        </section>
      </div>
      {deleting && <AdminConfirmDialog title="Delete product?" message={`Delete “${deleting.name}” from the product catalog? This will also remove it from the shop.`} onCancel={() => setDeleting(null)} onConfirm={deleteProduct} />}
    </AdminShell>
  )
}
