import { useEffect, useMemo, useState } from 'react'
import { Check, MessageSquareText, Search, Star, Trash2 } from 'lucide-react'
import AdminShell from './AdminShell'
import { adminApi } from './adminApi'
import './AdminReviews.css'

function Stars({ rating, size = 13 }) {
  return <span className="admin-review-stars" aria-label={`${rating} out of 5 stars`}>{Array.from({ length:5 }, (_, index) => <Star key={index} size={size} fill={index < Number(rating) ? 'currentColor' : 'none'} />)}</span>
}

export default function AdminReviews() {
  const [reviews, setReviews] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [filter, setFilter] = useState('published')
  const [search, setSearch] = useState('')
  const [deleting, setDeleting] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true); setError('')
    adminApi('/reviews/admin/').then(data => {
      if (!cancelled) setReviews(Array.isArray(data) ? data : data.results || [])
    }).catch(err => {
      if (!cancelled) setError(err.message || 'Unable to load reviews.')
    }).finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [reload])

  const counts = useMemo(() => ({
    total:reviews.length,
    approved:reviews.filter(review => review.is_approved).length,
  }), [reviews])

  const visibleReviews = reviews.filter(review => {
    const matchesFilter = filter === 'published' ? review.is_approved : !review.is_approved
    const searchable = `${review.user_name || ''} ${review.product_name || ''} ${review.comment || ''}`.toLowerCase()
    return matchesFilter && searchable.includes(search.trim().toLowerCase())
  })

  async function setPublication(review, isPublished) {
    setBusyId(review.id); setError(''); setNotice('')
    try {
      await adminApi(`/reviews/admin/${review.id}/status/`, { method:'PATCH', body:JSON.stringify({ is_approved:isPublished }) })
      setReviews(current => current.map(item => item.id === review.id ? { ...item, is_approved:isPublished } : item))
      setNotice(isPublished ? 'Review published.' : 'Review unpublished and hidden from shoppers.')
    } catch (err) { setError(err.message || 'Unable to update review visibility.') }
    finally { setBusyId(null) }
  }

  async function deleteReview() {
    setBusyId(deleting.id); setError('')
    try {
      await adminApi(`/reviews/admin/${deleting.id}/delete/`, { method:'DELETE' })
      setReviews(current => current.filter(review => review.id !== deleting.id))
      setNotice('Review deleted.')
      setDeleting(null)
    } catch (err) { setError(err.message || 'Unable to delete review.'); setDeleting(null) }
    finally { setBusyId(null) }
  }

  return <AdminShell activePage="Reviews" title="Reviews">
    <main className="admin-reviews-page">
      <header className="admin-reviews-heading"><div><p>VOICE OF THE CUSTOMER</p><h1>Reviews</h1><span>New reviews appear here and on product pages as soon as customers submit them.</span></div><span className="reviews-moderation-badge"><Check size={15}/> Published automatically</span></header>

      <section className="admin-review-stats"><article><span className="stat-total"><MessageSquareText size={17}/></span><div><small>Total reviews</small><strong>{loading ? '—' : counts.total}</strong></div></article><article><span className="stat-approved"><Check size={17}/></span><div><small>Published</small><strong>{loading ? '—' : counts.approved}</strong></div></article></section>

      <section className="admin-review-card">
        <div className="admin-review-toolbar"><div><h2>Customer reviews</h2><p>New reviews publish automatically. You can unpublish or republish them here.</p></div><label className="admin-review-search"><Search size={15}/><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search reviews" aria-label="Search reviews"/></label></div>
        <div className="admin-review-filters" role="group" aria-label="Filter review visibility">{[['published',`Published (${counts.approved})`],['unpublished',`Unpublished (${counts.total-counts.approved})`]].map(([key,label]) => <button type="button" key={key} className={filter === key ? 'active' : ''} onClick={() => setFilter(key)}>{label}</button>)}</div>
        {error && <p className="admin-review-alert error" role="alert">{error}</p>}{notice && <p className="admin-review-alert success" role="status">{notice}</p>}
        <div className="admin-review-list">
          {loading ? <p className="admin-review-empty">Loading reviews…</p> : visibleReviews.length === 0 ? <div className="admin-review-empty"><MessageSquareText size={25}/><strong>{reviews.length ? 'No reviews match this view.' : 'No customer reviews yet.'}</strong><span>{filter === 'published' ? 'New submissions publish here automatically.' : 'Unpublished reviews will appear here.'}</span></div> : visibleReviews.map(review => <article className="admin-review-item" key={review.id}>
            <div className="admin-review-item-main"><div className="admin-review-item-heading"><strong>{review.user_name || 'Customer'}</strong><span>{review.created_at ? new Date(review.created_at).toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' }) : ''}</span></div><p className="admin-review-product">{review.product_name || `Product #${review.product}`}</p><Stars rating={review.rating}/><p className="admin-review-comment">{review.comment || 'No written comment.'}</p></div>
            <div className="admin-review-item-actions"><span className={`admin-review-status ${review.is_approved ? 'approved' : 'pending'}`}>{review.is_approved ? 'Published' : 'Unpublished'}</span><button type="button" className="review-unpublish-button" disabled={busyId === review.id} onClick={() => setPublication(review, !review.is_approved)}>{busyId === review.id ? 'Saving…' : review.is_approved ? 'Unpublish' : 'Publish'}</button><button type="button" className="review-delete-button" disabled={busyId === review.id} title="Delete review" aria-label="Delete review" onClick={() => setDeleting(review)}><Trash2 size={14}/></button></div>
          </article>)}
        </div>
      </section>

      {deleting && <div className="admin-review-overlay" onClick={() => setDeleting(null)}><section className="admin-review-confirm" onClick={event => event.stopPropagation()}><h2>Delete this review?</h2><p>This will permanently remove the review from the product page and admin list.</p><footer><button type="button" className="review-unpublish-button" onClick={() => setDeleting(null)}>Cancel</button><button type="button" className="review-delete-confirm" onClick={deleteReview}>Delete review</button></footer></section></div>}
    </main>
  </AdminShell>
}
