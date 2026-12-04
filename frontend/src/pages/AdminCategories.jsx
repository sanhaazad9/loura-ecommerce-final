import { useCallback, useEffect, useState } from 'react'
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import AdminShell from './AdminShell'
import AdminConfirmDialog from './AdminConfirmDialog'
import { adminApi } from './adminApi'

const emptyForm = { name: '', description: '' }

export default function AdminCategories() {
  const [categories, setCategories] = useState([])
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageCount, setPageCount] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [form, setForm] = useState(emptyForm)
  const [editing, setEditing] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const query = new URLSearchParams({ page: String(page), search })
      const data = await adminApi(`/categories/?${query}`)
      setCategories(data.results || [])
      setPageCount(Math.max(1, Math.ceil((data.count || 0) / 10)))
    } catch (err) {
      setError(err.message || 'Unable to load categories.')
    } finally {
      setLoading(false)
    }
  }, [page, search])

  useEffect(() => { load() }, [load])

  function openForm(category = null) {
    setEditing(category)
    setShowForm(true)
    setForm(category ? { name: category.name, description: category.description || '' } : emptyForm)
    setError('')
  }

  async function saveCategory(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await adminApi(editing ? `/categories/${editing.id}/` : '/categories/', {
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify(form),
      })
      setShowForm(false)
      setEditing(null)
      setForm(emptyForm)
      await load()
    } catch (err) {
      setError(err.message || 'Unable to save category.')
    } finally {
      setSaving(false)
    }
  }

  async function deleteCategory() {
    try {
      await adminApi(`/categories/${deleting.id}/`, { method: 'DELETE' })
      setDeleting(null)
      await load()
    } catch (err) {
      setError(err.message || 'Unable to delete category.')
    }
  }

  return (
    <AdminShell activePage="categories" title="Categories">
      <section className="admin-catalog-page">
        <div className="admin-catalog-heading">
          <div><h1>Categories</h1><p>Organize products into customer-facing categories.</p></div>
          <button className="admin-catalog-primary" type="button" onClick={() => openForm()}><Plus size={16} /> Add category</button>
        </div>

        <section className="admin-catalog-card">
          <div className="admin-catalog-toolbar">
            <label className="admin-searchbox"><Search size={16} /><input value={search} placeholder="Search categories" onChange={event => { setSearch(event.target.value); setPage(1) }} /></label>
            <span className="admin-catalog-count">{loading ? 'Loading…' : `${categories.length} categories`}</span>
          </div>
          {error && <p className="admin-error admin-inline-error" role="alert">{error}</p>}
          <div className="admin-table-wrap">
            <table className="admin-customer-table">
              <thead><tr><th>Category</th><th>Description</th><th>Updated</th><th>Actions</th></tr></thead>
              <tbody>
                {loading ? <tr><td className="admin-empty" colSpan="4">Loading categories…</td></tr> : categories.length === 0 ? <tr><td className="admin-empty" colSpan="4">No categories found.</td></tr> : categories.map(category => (
                  <tr key={category.id}>
                    <td><strong>{category.name}</strong></td>
                    <td className="admin-catalog-description">{category.description || '—'}</td>
                    <td>{category.updated_at ? new Date(category.updated_at).toLocaleDateString() : '—'}</td>
                    <td><div className="admin-row-actions"><button type="button" onClick={() => openForm(category)} aria-label={`Edit ${category.name}`}><Pencil size={14} /> Edit</button><button className="danger" type="button" onClick={() => setDeleting(category)} aria-label={`Delete ${category.name}`}><Trash2 size={14} /> Delete</button></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <footer className="admin-table-footer"><span>Page {page} of {pageCount}</span><div><button disabled={page <= 1 || loading} onClick={() => setPage(value => value - 1)}>Previous</button><button disabled={page >= pageCount || loading} onClick={() => setPage(value => value + 1)}>Next</button></div></footer>
        </section>
      </section>

      {showForm && <div className="admin-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setShowForm(false) }}>
        <form className="admin-catalog-modal" onSubmit={saveCategory}>
          <button className="admin-modal-close" type="button" aria-label="Close" onClick={() => setShowForm(false)}><X size={17} /></button>
          <span className="admin-catalog-eyebrow">PRODUCT CATALOG</span>
          <h2>{editing ? 'Edit category' : 'Add category'}</h2>
          <label>Category name<input autoFocus value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} required maxLength={100} /></label>
          <label>Description<textarea rows="4" value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} /></label>
          {error && <p className="admin-error" role="alert">{error}</p>}
          <div className="admin-catalog-form-actions"><button type="button" className="admin-catalog-secondary" onClick={() => setShowForm(false)}>Cancel</button><button type="submit" className="admin-catalog-primary" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Create category'}</button></div>
        </form>
      </div>}
      {deleting && <AdminConfirmDialog title="Delete category?" message={`Delete the “${deleting.name}” category?`} onCancel={() => setDeleting(null)} onConfirm={deleteCategory} />}
    </AdminShell>
  )
}
