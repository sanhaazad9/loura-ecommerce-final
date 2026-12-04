
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Heart, SlidersHorizontal, ChevronLeft, ChevronRight } from 'lucide-react'

import Navbar from './components/Navbar'
import SiteFooter from './components/SiteFooter'
import useProfile from '../hooks/useProfile'
import './shop.css'

const API = 'http://127.0.0.1:8000/api'
const IMAGE_BASE = 'http://127.0.0.1:8000'

function Shop({ variant = 'shop' }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { profileImage, initial } = useProfile()

  const token = localStorage.getItem('token')
  const isLoggedIn = Boolean(token)
  const isNewArrivals = variant === 'new-arrivals'
  const isBestSellers = variant === 'best-sellers'

  const requestedCollection =
    new URLSearchParams(location.search).get('collection') || ''

  const requestedCategory =
    new URLSearchParams(location.search).get('category') || ''

  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [search, setSearch] = useState(
    () => new URLSearchParams(window.location.search).get('search') || ''
  )
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [wishlist, setWishlist] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [wishlistLoading, setWishlistLoading] = useState({})
  const [stockRefreshKey, setStockRefreshKey] = useState(0)

  // Toast notification state
  const [toast, setToast] = useState({
    message: '',
    type: 'success',
  })

  const showToast = (message, type = 'success') => {
    setToast({ message, type })
  }

  // Automatically hide toast after 3 seconds
  useEffect(() => {
    if (!toast.message) return

    const timer = setTimeout(() => {
      setToast({ message: '', type: 'success' })
    }, 3000)

    return () => clearTimeout(timer)
  }, [toast])

  const selectedCategory = requestedCategory

  const matchingCategory = categories.find(category =>
    String(category.id) === selectedCategory ||
    category.name.toLowerCase() ===
      selectedCategory.replaceAll('-', ' ').toLowerCase()
  )

  const categoryTitle =
    matchingCategory?.name ||
    (requestedCategory
      ? requestedCategory
          .replaceAll('-', ' ')
          .replace(/\b\w/g, character => character.toUpperCase())
      : '')

  const pageTitle = isNewArrivals
    ? 'Premium'
    : isBestSellers
      ? 'Best Sellers'
      : categoryTitle || requestedCollection || 'All Products'

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    setSearch(params.get('search') || '')
    setPage(1)
  }, [location.search])

  useEffect(() => {
    const refreshStock = () => setStockRefreshKey(value => value + 1)

    window.addEventListener('focus', refreshStock)

    return () => window.removeEventListener('focus', refreshStock)
  }, [])

  function chooseCategory(category) {
    const params = new URLSearchParams(location.search)

    if (category) params.set('category', category)
    else params.delete('category')

    if (!params.has('collection') && isNewArrivals) {
      params.set('collection', 'Premium')
    }

    params.delete('page')

    navigate(params.size ? `/shop?${params.toString()}` : '/shop')
  }

  // Fetch categories
  useEffect(() => {
    fetch(`${API}/public/categories/`)
      .then(response =>
        response.ok
          ? response.json()
          : Promise.reject(new Error('Failed to fetch categories'))
      )
      .then(data =>
        setCategories(Array.isArray(data) ? data : data.results || [])
      )
      .catch(error => console.error('Category fetch error:', error))
  }, [])

  // Fetch wishlist
  useEffect(() => {
    if (!token) return

    const fetchWishlist = async () => {
      try {
        const response = await fetch(`${API}/wishlist/`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })

        if (!response.ok) return

        const data = await response.json()
        const entries = Array.isArray(data) ? data : data.results || []

        const nextWishlist = {}

        entries.forEach(entry => {
          const productId =
            typeof entry.product === 'object'
              ? entry.product?.id
              : entry.product

          if (productId != null) {
            nextWishlist[productId] = entry.id
          }
        })

        setWishlist(nextWishlist)
      } catch (error) {
        console.error('Wishlist error:', error)
      }
    }

    fetchWishlist()
  }, [token])

  // Fetch products
  useEffect(() => {
    const fetchProducts = async () => {
      setLoading(true)
      setError('')

      try {
        const params = new URLSearchParams()

        if (search.trim()) {
          params.append('search', search.trim())
        }

        if (requestedCategory) {
          params.append('category', requestedCategory)
        }

        if (sort) {
          params.append('sort', sort)
        }

        if (isBestSellers) {
          params.append('collection', 'Best Sellers')
        } else if (requestedCollection) {
          params.append('collection', requestedCollection)
        } else if (isNewArrivals) {
          params.append('collection', 'Premium')
        }

        params.append('page', page)

        const response = await fetch(
          `${API}/products/?${params.toString()}`,
          { cache: 'no-store' }
        )

        if (!response.ok) {
          throw new Error('Unable to load products')
        }

        const data = await response.json()

        setProducts(data.results || data)

        setTotalPages(
          data.count !== undefined
            ? Math.max(1, Math.ceil(data.count / 8))
            : 1
        )
      } catch (error) {
        console.error('Product error:', error)
        setError('Something went wrong while loading products.')
        setProducts([])
      } finally {
        setLoading(false)
      }
    }

    fetchProducts()
  }, [
    search,
    requestedCategory,
    sort,
    page,
    isBestSellers,
    requestedCollection,
    stockRefreshKey,
  ])

  // Product image
  const getImage = product => {
    const images = product.images

    if (images && images.length > 0) {
      const primaryImage =
        images.find(image => image.is_primary) || images[0]

      const imageUrl =
        typeof primaryImage === 'string'
          ? primaryImage
          : primaryImage.image ||
            primaryImage.image_url ||
            primaryImage.url

      if (imageUrl) {
        return imageUrl.startsWith('http')
          ? imageUrl
          : `${IMAGE_BASE}${imageUrl}`
      }
    }

    return '/images/ring-placeholder.jpg'
  }

  // Price formatting
  const formatPrice = price =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(price)

  // Toggle wishlist
  const toggleWishlist = async product => {
    if (!token) {
      showToast('Please login to use your wishlist.', 'error')

      setTimeout(() => navigate('/login'), 1200)
      return
    }

    setWishlistLoading(current => ({
      ...current,
      [product.id]: true,
    }))

    try {
      const savedItemId = wishlist[product.id]

      const response = await fetch(
        savedItemId
          ? `${API}/wishlist/${savedItemId}/`
          : `${API}/wishlist/`,
        {
          method: savedItemId ? 'DELETE' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          ...(savedItemId
            ? {}
            : {
                body: JSON.stringify({
                  product: product.id,
                }),
              }),
        }
      )

      if (!response.ok) {
        throw new Error('Unable to update your wishlist.')
      }

      const data = savedItemId ? null : await response.json()

      setWishlist(current => {
        const updated = { ...current }

        if (savedItemId) {
          delete updated[product.id]
        } else {
          updated[product.id] = data.wishlist?.id || data.id
        }

        return updated
      })

      // Update Navbar wishlist count
      window.dispatchEvent(new Event('loura:wishlist-updated'))

      // Show success notification
      showToast(
        savedItemId
          ? 'Removed from your wishlist.'
          : 'Added to your wishlist!',
        'success'
      )
    } catch (error) {
      showToast(
        error.message || 'Unable to update your wishlist.',
        'error'
      )
    } finally {
      setWishlistLoading(current => ({
        ...current,
        [product.id]: false,
      }))
    }
  }

  // Clear filters
  const clearFilters = () => {
    setSearch('')
    setSort('newest')
    setPage(1)

    const params = new URLSearchParams()

    if (requestedCollection) {
      params.set('collection', requestedCollection)
    } else if (isNewArrivals) {
      params.set('collection', 'Premium')
    }

    navigate(params.size ? `/shop?${params.toString()}` : '/shop')
  }

  return (
    <div className="shop-page">
      <Navbar
        isLoggedIn={isLoggedIn}
        profileImage={profileImage}
        initial={initial}
      />

      <section className="shop-hero">
        <p className="shop-hero-small">THE LOURA COLLECTION</p>

        <h1>
          {isNewArrivals
            ? 'Premium'
            : isBestSellers
              ? 'Customer Favourites'
              : categoryTitle || requestedCollection || 'Discover Your Style'}
        </h1>

        <p>
          {isNewArrivals
            ? 'Discover Loura’s premium pieces, selected for lasting style and refined detail.'
            : isBestSellers
              ? 'Discover the pieces everyone loves.'
              : 'Find the perfect ring for every moment.'}
        </p>
      </section>

      <main className="shop-layout">
        <aside className="shop-sidebar">
          <div className="shop-filter-heading">
            <h3>Filters</h3>
            <SlidersHorizontal size={17} />
          </div>

          <div className="shop-filter-section">
            <h4>Categories</h4>

            <label className="shop-category-option">
              <input
                type="radio"
                name="category"
                checked={selectedCategory === ''}
                onChange={() => chooseCategory('')}
              />
              <span>All Products</span>
            </label>

            {categories.map(category => (
              <label
                className="shop-category-option"
                key={category.id}
              >
                <input
                  type="radio"
                  name="category"
                  checked={
                    selectedCategory === String(category.id) ||
                    selectedCategory
                      .replaceAll('-', ' ')
                      .toLowerCase() === category.name.toLowerCase()
                  }
                  onChange={() => chooseCategory(String(category.id))}
                />

                <span>{category.name}</span>
              </label>
            ))}
          </div>

          <button
            className="shop-clear-filters"
            onClick={clearFilters}
          >
            Clear All Filters
          </button>
        </aside>

        <section className="shop-products-section">
          <div className="shop-products-toolbar">
            <div>
              <p className="shop-products-label">
                {isNewArrivals
                  ? 'THE PREMIUM EDIT'
                  : isBestSellers
                    ? 'LOURA FAVOURITES'
                    : requestedCollection
                      ? requestedCollection.toUpperCase()
                      : 'OUR COLLECTION'}
              </p>

              <h2>{pageTitle}</h2>
            </div>

            <select
              className="shop-sort-select"
              aria-label="Sort products"
              value={sort}
              onChange={event => {
                setSort(event.target.value)
                setPage(1)
              }}
            >
              <option value="newest">Newest</option>
              <option value="price_low">Price: low to high</option>
              <option value="price_high">Price: high to low</option>
              <option value="name_asc">Name: A to Z</option>
              <option value="name_desc">Name: Z to A</option>
            </select>
          </div>

          {loading && (
            <div className="shop-message">Loading rings...</div>
          )}

          {!loading && error && (
            <div className="shop-message">{error}</div>
          )}

          {!loading && !error && products.length === 0 && (
            <div className="shop-empty">
              <h3>No rings found</h3>
              <p>Try changing your search or filters.</p>

              <button onClick={clearFilters}>
                Clear Filters
              </button>
            </div>
          )}

          {!loading && !error && products.length > 0 && (
            <div className="shop-products-grid">
              {products.map(product => (
                <article
                  className="shop-product-card"
                  key={product.id}
                >
                  <div className="shop-product-image">
                    <img
                      src={getImage(product)}
                      alt={product.name}
                    />

                    {product.applied_offer && (
                      <span
                        className="shop-offer-tag"
                        title={product.applied_offer.name}
                      >
                        SPECIAL OFFER ·{' '}
                        {Number(
                          product.final_discount_percentage ??
                          product.discount_percentage
                        )}
                        % OFF
                      </span>
                    )}

                    <button
                      className={`shop-wishlist-button ${
                        wishlist[product.id] ? 'active' : ''
                      }`}
                      onClick={() => toggleWishlist(product)}
                      disabled={Boolean(wishlistLoading[product.id])}
                      aria-label={
                        wishlist[product.id]
                          ? 'Remove from wishlist'
                          : 'Add to wishlist'
                      }
                      aria-pressed={Boolean(wishlist[product.id])}
                    >
                      <Heart
                        size={17}
                        fill={
                          wishlist[product.id]
                            ? 'currentColor'
                            : 'none'
                        }
                      />
                    </button>
                  </div>

                  <div className="shop-product-info">
                    <p className="shop-product-category">
                      {product.category_name || 'LOURA COLLECTION'}
                    </p>

                    <h3>{product.name}</h3>

                    <div className="shop-product-price">
                      <div className="shop-product-price-main">
                        <span>
                          {formatPrice(
                            product.discount_price ?? product.price
                          )}
                        </span>

                        {Number(
                          product.final_discount_percentage ??
                          product.discount_percentage
                        ) > 0 && (
                          <del>{formatPrice(product.price)}</del>
                        )}
                      </div>

                      <span className="shop-discount">
                        {Number(
                          product.final_discount_percentage ??
                          product.discount_percentage
                        ) > 0
                          ? `${Number(
                              product.final_discount_percentage ??
                              product.discount_percentage
                            )}% off${
                              product.applied_offer?.name
                                ? ` · ${product.applied_offer.name}`
                                : ''
                            }`
                          : '\u00a0'}
                      </span>
                    </div>

                    <button
                      className="shop-view-product"
                      onClick={() => navigate(`/product/${product.id}`)}
                    >
                      View Details
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}

          {!loading && !error && products.length > 0 && totalPages > 1 && (
            <nav
              className="shop-pagination"
              aria-label="Product pages"
            >
              <button
                onClick={() =>
                  setPage(current => Math.max(1, current - 1))
                }
                disabled={page <= 1}
              >
                <ChevronLeft size={15} />
                Previous
              </button>

              <span>
                Page {page} of {totalPages}
              </span>

              <button
                onClick={() =>
                  setPage(current => Math.min(totalPages, current + 1))
                }
                disabled={page >= totalPages}
              >
                Next
                <ChevronRight size={15} />
              </button>
            </nav>
          )}
        </section>
      </main>

      {/* Toast notification */}
      {toast.message && (
        <div className={`loura-toast ${toast.type}`}>
          {toast.message}
        </div>
      )}

      <SiteFooter />
    </div>
  )
}

export default Shop
