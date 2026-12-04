import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Boxes, Layers3, Pencil, Plus, Search, Trash2, Upload, X } from 'lucide-react'
import ReactCrop from 'react-image-crop'
import 'react-image-crop/dist/ReactCrop.css'
import AdminShell from './AdminShell'
import AdminConfirmDialog from './AdminConfirmDialog'
import { adminApi, imageUrl } from './adminApi'

const blankProduct = { name: '', category: '', collections: [], description: '', highlights: '', price: '', discount_percentage: '0', stock: '0', is_published: false }
const blankCollection = { name: '', description: '', is_active: true }
const MAX_PRODUCT_IMAGES = 5
const MAX_PRODUCT_IMAGE_BYTES = 10 * 1024 * 1024

function ImageCropModal({ file, onCancel, onSave }) {
  const imageRef = useRef(null)
  const [crop, setCrop] = useState({ unit: '%', x: 10, y: 10, width: 80, height: 80 })
  const [imageReady, setImageReady] = useState(false)
  const [sourceUrl, setSourceUrl] = useState('')

  useEffect(() => {
    const url = URL.createObjectURL(file)
    setSourceUrl(url)
    setImageReady(false)
    return () => URL.revokeObjectURL(url)
  }, [file])

  async function saveCrop() {
    const image = imageRef.current
    if (!image?.naturalWidth || !image?.naturalHeight) return
    const sx = Math.min(image.naturalWidth - 1, Math.round(crop.x / 100 * image.naturalWidth))
    const sy = Math.min(image.naturalHeight - 1, Math.round(crop.y / 100 * image.naturalHeight))
    const ex = Math.min(image.naturalWidth, Math.round((crop.x + crop.width) / 100 * image.naturalWidth))
    const ey = Math.min(image.naturalHeight, Math.round((crop.y + crop.height) / 100 * image.naturalHeight))
    const sw = Math.max(1, ex - sx)
    const sh = Math.max(1, ey - sy)
    const scale = Math.min(1, 3000 / Math.max(sw, sh))
    const outputWidth = Math.max(1, Math.round(sw * scale))
    const outputHeight = Math.max(1, Math.round(sh * scale))
    const canvas = document.createElement('canvas')
    canvas.width = outputWidth
    canvas.height = outputHeight
    const context = canvas.getContext('2d')
    if (!context) return
    context.drawImage(image, sx, sy, sw, sh, 0, 0, outputWidth, outputHeight)
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92))
    if (!blob) return
    const baseName = file.name.replace(/\.[^.]+$/, '')
    onSave(new File([blob], `${baseName}-cropped.jpg`, { type: 'image/jpeg' }))
  }

  return (
      <section className="image-crop-modal" aria-labelledby="image-crop-title">
        <h2 id="image-crop-title">Crop image</h2>
        <p>Drag the crop area or its corners to select what you want to keep.</p>
        <div className="image-crop-stage">
          {sourceUrl && <ReactCrop crop={crop} onChange={(_, percentCrop) => setCrop(percentCrop)}>
            <img
              ref={imageRef}
              src={sourceUrl}
              alt="Crop preview"
              onLoad={() => setImageReady(true)}
              onError={() => setImageReady(false)}
            />
          </ReactCrop>}
        </div>
        <div className="image-crop-actions">
          <button type="button" className="admin-catalog-secondary" onClick={onCancel}>Cancel</button>
          <button type="button" className="admin-catalog-primary" onClick={saveCrop} disabled={!imageReady}>Use cropped image</button>
        </div>
      </section>
  )
}

function ProductCatalog() {
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [collections, setCollections] = useState([])
  const [search, setSearch] = useState('')
  const [publishedFilter, setPublishedFilter] = useState('all')
  const [stockFilter, setStockFilter] = useState('all')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(1)
  const [pageCount, setPageCount] = useState(1)
  const [productCount, setProductCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(blankProduct)
  const [images, setImages] = useState([])
  const [primaryImageKey, setPrimaryImageKey] = useState('')
  const [cropImageIndex, setCropImageIndex] = useState(null)
  const [imageSelectionInvalid, setImageSelectionInvalid] = useState(false)
  const [removingImageId, setRemovingImageId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(null)

  const loadMetadata = useCallback(async () => {
    try {
      const [categoryData, collectionData] = await Promise.all([
        adminApi('/categories/?page_size=100'),
        adminApi('/admin/collections/?page_size=100'),
      ])
      setCategories(categoryData.results || [])
      setCollections(collectionData.results || [])
    } catch (err) {
      setError(err.message || 'Unable to load product options.')
    }
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const query = new URLSearchParams({ page: String(page), search, sort })
      if (publishedFilter !== 'all') query.set('published', publishedFilter)
      if (stockFilter !== 'all') query.set('stock', stockFilter)
      if (categoryFilter !== 'all') query.set('category', categoryFilter)
      const data = await adminApi(`/admin/products/?${query}`)
      setProducts(data.results || [])
      setProductCount(data.count || 0)
      setPageCount(Math.max(1, Math.ceil((data.count || 0) / 8)))
    } catch (err) {
      setError(err.message || 'Unable to load products.')
    } finally {
      setLoading(false)
    }
  }, [page, search, publishedFilter, stockFilter, categoryFilter, sort])

  useEffect(() => { loadMetadata() }, [loadMetadata])
  useEffect(() => { load() }, [load])

  function clearSelectedImages() {
    images.forEach(image => URL.revokeObjectURL(image.previewUrl))
    setImages([])
    setCropImageIndex(null)
    setImageSelectionInvalid(false)
    setPrimaryImageKey('')
  }

  function openForm(product = null) {
    setEditing(product)
    setForm(product ? {
      name: product.name || '', category: String(product.category || ''),
      collections: (product.collections || []).map(String), description: product.description || '',
      highlights: product.highlights || '', price: String(product.price ?? ''),
      discount_percentage: String(product.discount_percentage ?? 0), stock: String(product.stock ?? 0),
      is_published: Boolean(product.is_published),
    } : blankProduct)
    clearSelectedImages()
    const existingPrimary = product?.images?.find(image => image.is_primary) || product?.images?.[0]
    setPrimaryImageKey(existingPrimary ? `existing:${existingPrimary.id}` : '')
    setError('')
    setShowForm(true)
  }

  function closeForm() {
    clearSelectedImages()
    setShowForm(false)
  }

  function selectImages(event) {
    const selected = Array.from(event.target.files || [])
    event.target.value = ''
    const existingCount = editing?.images?.length || 0
    const remaining = Math.max(0, MAX_PRODUCT_IMAGES - existingCount - images.length)
    if (selected.length > remaining) {
      setImageSelectionInvalid(true)
      setError(`You can add ${remaining} more image${remaining === 1 ? '' : 's'}. Products can have up to ${MAX_PRODUCT_IMAGES} images.`)
      return
    }
    const tooLarge = selected.find(image => image.size > MAX_PRODUCT_IMAGE_BYTES)
    if (tooLarge) {
      setImageSelectionInvalid(true)
      setError(`${tooLarge.name} exceeds the 10 MB limit.`)
      return
    }
    setImageSelectionInvalid(false)
    setError('')
    const newEntries = selected.map(file => ({ id: crypto.randomUUID(), file, previewUrl: URL.createObjectURL(file) }))
    setImages(current => [...current, ...newEntries])
    setPrimaryImageKey(current => current || (newEntries.length ? `selected:${newEntries[0].id}` : ''))
  }

  function removeSelectedImage(index) {
    const removed = images[index]
    if (removed) URL.revokeObjectURL(removed.previewUrl)
    if (removed && primaryImageKey === `selected:${removed.id}`) {
      const replacement = images.find((_, itemIndex) => itemIndex !== index)
      setPrimaryImageKey(replacement ? `selected:${replacement.id}` : (editing?.images?.[0] ? `existing:${editing.images[0].id}` : ''))
    }
    setImages(current => current.filter((_, itemIndex) => itemIndex !== index))
    setCropImageIndex(null)
    setImageSelectionInvalid(false)
  }

  function useCroppedImage(file) {
    setImages(current => current.map((image, index) => {
      if (index !== cropImageIndex) return image
      URL.revokeObjectURL(image.previewUrl)
      return { file, previewUrl: URL.createObjectURL(file) }
    }))
    setCropImageIndex(null)
  }

  async function removeExistingImage(image) {
    if (!editing || removingImageId) return
    setRemovingImageId(image.id)
    setError('')
    try {
      await adminApi(`/admin/products/${editing.id}/images/${image.id}/`, { method: 'DELETE' })
      const remainingImages = editing.images.filter(item => item.id !== image.id)
      setEditing(current => current ? { ...current, images: current.images.filter(item => item.id !== image.id) } : current)
      setProducts(current => current.map(product => product.id === editing.id ? { ...product, images: product.images.filter(item => item.id !== image.id) } : product))
      if (primaryImageKey === `existing:${image.id}`) {
        const nextPrimary = remainingImages.find(item => item.is_primary) || remainingImages[0]
        setPrimaryImageKey(nextPrimary ? `existing:${nextPrimary.id}` : (images[0] ? `selected:${images[0].id}` : ''))
      }
    } catch (err) {
      setError(err.message || 'Unable to remove image.')
    } finally {
      setRemovingImageId(null)
    }
  }

  async function uploadImages(productId) {
    if (!images.length) return
    const body = new FormData()
    images.forEach(image => body.append('images', image.file))
    const result = await adminApi(`/admin/products/${productId}/images/`, { method: 'POST', body })
    return result.images || []
  }

  async function saveProduct(event) {
    event.preventDefault()
    if (imageSelectionInvalid) {
      setError('Fix the selected images before saving this product.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const payload = {
        ...form,
        category: Number(form.category),
        collections: form.collections.map(Number),
        price: Number(form.price),
        discount_percentage: Number(form.discount_percentage),
        stock: Number(form.stock),
      }
      const result = await adminApi(editing ? `/admin/products/${editing.id}/` : '/admin/products/', {
        method: editing ? 'PATCH' : 'POST', body: JSON.stringify(payload),
      })
      const savedProduct = result.product || result
      const productId = editing?.id || savedProduct.id
      if (!editing) setEditing(savedProduct)
      const uploadedImages = await uploadImages(productId)
      if (primaryImageKey.startsWith('existing:')) {
        const imageId = primaryImageKey.slice('existing:'.length)
        await adminApi(`/admin/products/${productId}/images/${imageId}/primary/`, { method: 'PATCH' })
      } else if (primaryImageKey.startsWith('selected:')) {
        const selectedId = primaryImageKey.slice('selected:'.length)
        const selectedIndex = images.findIndex(image => image.id === selectedId)
        const uploadedImage = uploadedImages[selectedIndex]
        if (uploadedImage) await adminApi(`/admin/products/${productId}/images/${uploadedImage.id}/primary/`, { method: 'PATCH' })
      }
      clearSelectedImages()
      setShowForm(false)
      await load()
    } catch (err) {
      setError(err.message || 'Unable to save product.')
    } finally {
      setSaving(false)
    }
  }

  async function deleteProduct() {
    try {
      await adminApi(`/admin/products/${deleting.id}/`, { method: 'DELETE' })
      setDeleting(null)
      await load()
    } catch (err) {
      setError(err.message || 'Unable to delete product.')
    }
  }

  return <>
    <div className="admin-catalog-heading">
      <div><h1>Products</h1><p>Manage your product catalog, pricing, stock, and images.</p></div>
      <button className="admin-catalog-primary" type="button" onClick={() => openForm()}><Plus size={16} /> Add product</button>
    </div>
    <section className="admin-catalog-card">
      <div className="admin-catalog-toolbar">
        <label className="admin-searchbox"><Search size={16} /><input value={search} placeholder="Search products" onChange={event => { setSearch(event.target.value); setPage(1) }} /></label>
        <div className="admin-product-controls">
          <select className="admin-catalog-select" aria-label="Filter products by publication status" value={publishedFilter} onChange={event => { setPublishedFilter(event.target.value); setPage(1) }}>
            <option value="all">All statuses</option><option value="true">Published</option><option value="false">Draft</option>
          </select>
          <select className="admin-catalog-select" aria-label="Filter products by stock" value={stockFilter} onChange={event => { setStockFilter(event.target.value); setPage(1) }}>
            <option value="all">All stock</option><option value="available">In stock</option><option value="out">Out of stock</option>
          </select>
          <select className="admin-catalog-select" aria-label="Filter products by category" value={categoryFilter} onChange={event => { setCategoryFilter(event.target.value); setPage(1) }}>
            <option value="all">All categories</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
          <select className="admin-catalog-select" aria-label="Sort products" value={sort} onChange={event => { setSort(event.target.value); setPage(1) }}>
            <option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="price_low">Price: low to high</option><option value="price_high">Price: high to low</option><option value="name_asc">Name: A to Z</option><option value="name_desc">Name: Z to A</option>
          </select>
        </div>
        <span className="admin-catalog-count">{loading ? 'Loading…' : `${productCount} products`}</span>
      </div>
      {error && <p className="admin-error admin-inline-error" role="alert">{error}</p>}
      <div className="admin-table-wrap"><table className="admin-customer-table admin-product-table">
        <thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
          {loading ? <tr><td colSpan="6" className="admin-empty">Loading products…</td></tr> : products.length === 0 ? <tr><td colSpan="6" className="admin-empty">No products found.</td></tr> : products.map(product => {
            const primaryImage = product.images?.find(image => image.is_primary) || product.images?.[0]
            return <tr key={product.id}>
              <td><div className="admin-product-cell">{primaryImage ? <img src={imageUrl(primaryImage.image)} alt="" /> : <span className="admin-product-placeholder"><Boxes size={15} /></span>}<strong>{product.name}</strong></div></td>
              <td>{product.category_name || '—'}</td>
              <td>₹{Number(product.price).toLocaleString('en-IN')}</td>
              <td>{product.stock}</td>
              <td><span className={`admin-status ${product.is_published ? 'active' : 'blocked'}`}><i />{product.is_published ? 'Published' : 'Draft'}</span></td>
              <td><div className="admin-row-actions"><button type="button" onClick={() => openForm(product)}><Pencil size={14} /> Edit</button><button className="danger" type="button" onClick={() => setDeleting(product)}><Trash2 size={14} /> Delete</button></div></td>
            </tr>
          })}
        </tbody>
      </table></div>
      <footer className="admin-table-footer"><span>Page {page} of {pageCount}</span><div><button disabled={page <= 1 || loading} onClick={() => setPage(value => value - 1)}>Previous</button><button disabled={page >= pageCount || loading} onClick={() => setPage(value => value + 1)}>Next</button></div></footer>
    </section>

    {showForm && <div className="admin-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) closeForm() }}>
      <form className="admin-catalog-modal admin-product-modal" onSubmit={saveProduct}>
        <button className="admin-modal-close" type="button" aria-label="Close" onClick={closeForm}><X size={17} /></button>
        <span className="admin-catalog-eyebrow">PRODUCT CATALOG</span><h2>{editing ? 'Edit product' : 'Add product'}</h2>
        <div className="admin-catalog-form-grid">
          <label className="wide">Product name<input autoFocus value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} required maxLength={200} /></label>
          <label>Category<select value={form.category} onChange={event => setForm({ ...form, category: event.target.value })} required><option value="">Select category</option>{categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
          <label>Collections<select multiple value={form.collections} onChange={event => setForm({ ...form, collections: Array.from(event.target.selectedOptions, option => option.value) })}>{collections.filter(collection => collection.is_active).map(collection => <option key={collection.id} value={collection.id}>{collection.name}</option>)}</select><small>Use Ctrl or Command to select multiple.</small></label>
          <label>Price (₹)<input type="number" min="0.01" step="0.01" value={form.price} onChange={event => setForm({ ...form, price: event.target.value })} required /></label>
          <label>Discount (%)<input type="number" min="0" max="100" value={form.discount_percentage} onChange={event => setForm({ ...form, discount_percentage: event.target.value })} /></label>
          <label>Stock<input type="number" min="0" value={form.stock} onChange={event => setForm({ ...form, stock: event.target.value })} /></label>
          <label className="wide">Description<textarea rows="3" value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} required /></label>
          <label className="wide">Highlights<textarea rows="2" value={form.highlights} onChange={event => setForm({ ...form, highlights: event.target.value })} /></label>
          <div className="wide admin-product-image-upload">
            <label>Product images<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={(editing?.images?.length || 0) + images.length >= MAX_PRODUCT_IMAGES} onChange={selectImages} /><small>JPG, PNG, or WEBP. Up to {MAX_PRODUCT_IMAGES} images total, 10 MB each.</small></label>
            {editing?.images?.length > 0 && <div className="admin-image-preview-grid">{editing.images.map(image => <div className={`admin-image-preview${primaryImageKey === `existing:${image.id}` ? ' primary' : ''}`} key={image.id}><img src={imageUrl(image.image)} alt="Current product" /><label className="admin-image-primary-choice"><input type="radio" name="primary-product-image" checked={primaryImageKey === `existing:${image.id}`} onChange={() => setPrimaryImageKey(`existing:${image.id}`)} />Primary</label><div className="admin-image-preview-actions"><button type="button" className="remove-image-action" disabled={removingImageId !== null} onClick={() => removeExistingImage(image)}>{removingImageId === image.id ? 'Removing…' : 'Remove'}</button></div></div>)}</div>}
            {images.length > 0 && <div className="admin-image-preview-grid">{images.map((image, index) => <div className={`admin-image-preview${primaryImageKey === `selected:${image.id}` ? ' primary' : ''}`} key={image.id}><img src={image.previewUrl} alt={`Selected product ${index + 1}`} /><label className="admin-image-primary-choice"><input type="radio" name="primary-product-image" checked={primaryImageKey === `selected:${image.id}`} onChange={() => setPrimaryImageKey(`selected:${image.id}`)} />Primary</label><div className="admin-image-preview-actions"><button type="button" onClick={() => setCropImageIndex(index)}>Crop</button><button type="button" onClick={() => removeSelectedImage(index)}>Remove</button></div></div>)}</div>}
            <small>{(editing?.images?.length || 0) + images.length} of {MAX_PRODUCT_IMAGES} images selected</small>
          </div>
          {cropImageIndex !== null && images[cropImageIndex] && <div className="wide"><ImageCropModal key={images[cropImageIndex].id} file={images[cropImageIndex].file} onCancel={() => setCropImageIndex(null)} onSave={useCroppedImage} /></div>}
          <label className="admin-publish-check"><input type="checkbox" checked={form.is_published} onChange={event => setForm({ ...form, is_published: event.target.checked })} /> Publish this product</label>
        </div>
        {error && <p className="admin-error" role="alert">{error}</p>}
        <div className="admin-catalog-form-actions"><button type="button" className="admin-catalog-secondary" onClick={closeForm}>Cancel</button><button type="submit" className="admin-catalog-primary" disabled={saving}>{saving ? <><Upload size={14} /> Saving…</> : editing ? 'Save changes' : 'Create product'}</button></div>
      </form>
    </div>}
    {deleting && <AdminConfirmDialog title="Delete product?" message={`Delete “${deleting.name}”?`} onCancel={() => setDeleting(null)} onConfirm={deleteProduct} />}
  </>
}

function CollectionsCatalog() {
  const [collections, setCollections] = useState([])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)
  const [pageCount, setPageCount] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [form, setForm] = useState(blankCollection)
  const [editing, setEditing] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const query = new URLSearchParams({ page: String(page), search, status })
      const data = await adminApi(`/admin/collections/?${query}`)
      setCollections(data.results || [])
      setPageCount(Math.max(1, Math.ceil((data.count || 0) / 10)))
    } catch (err) {
      setError(err.message || 'Unable to load collections.')
    } finally {
      setLoading(false)
    }
  }, [page, search, status])

  useEffect(() => { load() }, [load])

  function openForm(collection = null) {
    setEditing(collection)
    setForm(collection ? { name: collection.name, description: collection.description || '', is_active: collection.is_active } : blankCollection)
    setShowForm(true)
    setError('')
  }

  async function saveCollection(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await adminApi(editing ? `/admin/collections/${editing.id}/` : '/admin/collections/', { method: editing ? 'PATCH' : 'POST', body: JSON.stringify(form) })
      setShowForm(false)
      await load()
    } catch (err) {
      setError(err.message || 'Unable to save collection.')
    } finally {
      setSaving(false)
    }
  }

  async function deleteCollection() {
    try {
      await adminApi(`/admin/collections/${deleting.id}/`, { method: 'DELETE' })
      setDeleting(null)
      await load()
    } catch (err) {
      setError(err.message || 'Unable to delete collection.')
    }
  }

  return <>
    <div className="admin-catalog-heading">
      <div><h1>Collections</h1><p>Group products into featured store collections.</p></div>
      <button className="admin-catalog-primary" type="button" onClick={() => openForm()}><Plus size={16} /> Add collection</button>
    </div>
    <section className="admin-catalog-card">
      <div className="admin-catalog-toolbar">
        <label className="admin-searchbox"><Search size={16} /><input value={search} placeholder="Search collections" onChange={event => { setSearch(event.target.value); setPage(1) }} /></label>
        <select className="admin-catalog-select" value={status} onChange={event => { setStatus(event.target.value); setPage(1) }} aria-label="Filter collections"><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select>
      </div>
      {error && <p className="admin-error admin-inline-error" role="alert">{error}</p>}
      <div className="admin-table-wrap"><table className="admin-customer-table">
        <thead><tr><th>Collection</th><th>Description</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{loading ? <tr><td colSpan="4" className="admin-empty">Loading collections…</td></tr> : collections.length === 0 ? <tr><td colSpan="4" className="admin-empty">No collections found.</td></tr> : collections.map(collection => <tr key={collection.id}>
          <td><strong>{collection.name}</strong></td><td className="admin-catalog-description">{collection.description || '—'}</td>
          <td><span className={`admin-status ${collection.is_active ? 'active' : 'blocked'}`}><i />{collection.is_active ? 'Active' : 'Inactive'}</span></td>
          <td><div className="admin-row-actions"><button type="button" onClick={() => openForm(collection)}><Pencil size={14} /> Edit</button><button className="danger" type="button" onClick={() => setDeleting(collection)}><Trash2 size={14} /> Delete</button></div></td>
        </tr>)}</tbody>
      </table></div>
      <footer className="admin-table-footer"><span>Page {page} of {pageCount}</span><div><button disabled={page <= 1 || loading} onClick={() => setPage(value => value - 1)}>Previous</button><button disabled={page >= pageCount || loading} onClick={() => setPage(value => value + 1)}>Next</button></div></footer>
    </section>
    {showForm && <div className="admin-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setShowForm(false) }}>
      <form className="admin-catalog-modal" onSubmit={saveCollection}>
        <button className="admin-modal-close" type="button" aria-label="Close" onClick={() => setShowForm(false)}><X size={17} /></button>
        <span className="admin-catalog-eyebrow">PRODUCT CATALOG</span><h2>{editing ? 'Edit collection' : 'Add collection'}</h2>
        <label>Collection name<input autoFocus value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} required maxLength={100} /></label>
        <label>Description<textarea rows="4" value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} /></label>
        <label className="admin-publish-check"><input type="checkbox" checked={form.is_active} onChange={event => setForm({ ...form, is_active: event.target.checked })} /> Active</label>
        {error && <p className="admin-error" role="alert">{error}</p>}
        <div className="admin-catalog-form-actions"><button type="button" className="admin-catalog-secondary" onClick={() => setShowForm(false)}>Cancel</button><button type="submit" className="admin-catalog-primary" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create collection'}</button></div>
      </form>
    </div>}
    {deleting && <AdminConfirmDialog title="Delete collection?" message={`Delete the “${deleting.name}” collection?`} onCancel={() => setDeleting(null)} onConfirm={deleteCollection} />}
  </>
}

export default function AdminProducts() {
  const [tab, setTab] = useState('products')
  const tabs = useMemo(() => [
    ['products', 'Products', Boxes], ['collections', 'Collections', Layers3],
  ], [])

  return <AdminShell activePage="products" title="Products">
    <section className="admin-catalog-page">
      <nav className="admin-catalog-tabs" aria-label="Product catalog sections">
        {tabs.map(([key, label, Icon]) => <button type="button" key={key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}><Icon size={15} />{label}</button>)}
      </nav>
      {tab === 'products' ? <ProductCatalog /> : <CollectionsCatalog />}
    </section>
  </AdminShell>
}
