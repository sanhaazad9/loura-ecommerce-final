import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Heart, ShoppingBag, Trash2 } from 'lucide-react'
import Navbar from './components/Navbar'
import SiteFooter from './components/SiteFooter'
import useProfile from '../hooks/useProfile'
import ConfirmDialog from '../components/ConfirmDialog'
import './Wishlist.css'

const API = '/api'

function Wishlist() {
  const navigate = useNavigate()
  const token = localStorage.getItem('token')
  const { profileImage, initial } = useProfile()

  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [actionLoading, setActionLoading] = useState(null)
  const [removeTarget, setRemoveTarget] = useState(null)

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  }

  const getWishlistProduct = (item) =>
    item.product_details ||
    (item.product && typeof item.product === 'object' ? item.product : item)

  const fetchWishlist = async () => {
    try {
      setLoading(true)

      const response = await fetch(`${API}/wishlist/`, { headers })

      if (!response.ok) {
        throw new Error('Unable to load wishlist.')
      }

      const data = await response.json()

      setItems(
        Array.isArray(data)
          ? data
          : data.results || data.wishlist || []
      )
    } catch (error) {
      setMessage(error.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (token) {
      fetchWishlist()
    } else {
      setLoading(false)
    }
  }, [])

  const removeItem = async (itemId) => {
    try {
      setActionLoading(itemId)
      setMessage('')

      const response = await fetch(`${API}/wishlist/${itemId}/`, {
        method: 'DELETE',
        headers,
      })

      if (!response.ok) {
        throw new Error('Unable to remove item.')
      }

      setItems((prev) => prev.filter((item) => item.id !== itemId))
      setMessage('Removed from wishlist.')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setActionLoading(null)
    }
  }

  const addToCart = async (item) => {
    const product = getWishlistProduct(item)

    if (Number(product.stock || 0) <= 0) {
      setMessage('This product is currently unavailable.')
      return
    }

    try {
      setActionLoading(item.id)
      setMessage('')

      const response = await fetch(`${API}/cart/add/`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          product_id: product.id,
          quantity: 1,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.detail || data.message || data.error ||
          'Unable to add product to cart.'
        )
      }

      setItems((prev) =>
        prev.filter((wishlistItem) => wishlistItem.id !== item.id)
      )

      setMessage('Product added to cart!')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setActionLoading(null)
    }
  }

  const getImage = (product) => {
    const image =
      product.images?.[0]?.image ||
      product.images?.[0]?.image_url ||
      product.images?.[0]?.url ||
      product.images?.[0] ||
      product.image ||
      product.image_url

    if (!image || typeof image !== 'string') {
      return '/images/bag-placeholder.jpg'
    }

    return image.startsWith('http')
      ? image
      : `${image}`
  }

  const formatPrice = (price) =>
    `₹${Number(price || 0).toLocaleString('en-IN')}`

  if (!token) {
    return (
      <div className="wishlist-page">
        <Navbar isLoggedIn={false} profileImage={profileImage} initial={initial} />
        <div className="wishlist-status">
          <Heart size={45} />
          <h2>Please Login</h2>
          <p>Login to view your wishlist.</p>
          <button onClick={() => navigate('/login')}>
            Login Now
          </button>
        </div>
        <SiteFooter />
      </div>
    )
  }

  if (loading) {
    return (
      <div className="wishlist-page">
        <Navbar
          isLoggedIn={Boolean(token)}
          profileImage={profileImage}
          initial={initial}
        />
        <div className="wishlist-status">
          <div className="wishlist-loader"></div>
          <p>Loading your wishlist...</p>
        </div>
        <SiteFooter />
      </div>
    )
  }

  return (
    <div className="wishlist-page">

      <Navbar
        isLoggedIn={Boolean(token)}
        profileImage={profileImage}
        initial={initial}
      />

      <section className="wishlist-header">
        <p>YOUR FAVOURITES</p>
        <h1>My Wishlist</h1>
        <span>
          {items.length} {items.length === 1 ? 'item' : 'items'} saved
        </span>
      </section>

      {message && (
        <div className="wishlist-message">
          {message}
          <button onClick={() => setMessage('')}>×</button>
        </div>
      )}

      {items.length === 0 ? (
        <section className="wishlist-empty">
          <Heart size={58} strokeWidth={1.2} />
          <h2>Your wishlist is empty</h2>
          <p>
            Save your favourite products here and find them whenever
            you need them.
          </p>
          <button onClick={() => navigate('/shop')}>
            Explore Collection
          </button>
        </section>
      ) : (
        <section className="wishlist-container">

          <div className="wishlist-toolbar">
            <h3>YOUR SAVED ITEMS</h3>
            <span>{items.length} products</span>
          </div>

          <div className="wishlist-grid">
            {items.map((item) => {
              const product = getWishlistProduct(item)
              const unavailable = Number(product.stock ?? 0) <= 0

              return (
                <article className="wishlist-card" key={item.id}>

                  <div className="wishlist-image">
                    <img
                      src={getImage(product)}
                      alt={product.name}
                      onError={(e) => {
                        e.currentTarget.onerror = null
                        e.currentTarget.src =
                          '/images/bag-placeholder.jpg'
                      }}
                    />

                    <button
                      className="wishlist-delete"
                      onClick={() => setRemoveTarget({ id: item.id, name: product.name })}
                      disabled={actionLoading === item.id}
                      aria-label="Remove from wishlist"
                    >
                      <Trash2 size={17} />
                    </button>

                    <span className={`wishlist-availability ${unavailable ? 'unavailable' : 'available'}`}>
                      {unavailable ? 'Out of Stock' : 'In Stock'}
                    </span>
                  </div>

                  <div className="wishlist-product-info">
                    <p className="wishlist-category">
                      {product.category_name || 'LOURA COLLECTION'}
                    </p>

                    <h3>{product.name}</h3>

                    <p className="wishlist-price">
                      {formatPrice(product.discount_price ?? product.price)}
                      {Number(product.discount_percentage) > 0 && (
                        <><del>{formatPrice(product.price)}</del><span>{product.discount_percentage}% off</span></>
                      )}
                    </p>

                    <div className="wishlist-actions">
                      <button
                        className="wishlist-view"
                        onClick={() =>
                          navigate(`/product/${product.id}`)
                        }
                      >
                        View Details
                      </button>

                      <button
                        className="wishlist-add-cart"
                        onClick={() => addToCart(item)}
                        disabled={
                          unavailable || actionLoading === item.id
                        }
                      >
                        <ShoppingBag size={16} />
                        {actionLoading === item.id
                          ? 'Please wait...'
                          : 'Add to Cart'}
                      </button>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        </section>
      )}

      <SiteFooter />

      {removeTarget && <ConfirmDialog
        eyebrow="WISHLIST UPDATE"
        title="Remove this item?"
        message={`${removeTarget.name || 'This product'} will be removed from your wishlist.`}
        confirmLabel="Remove item"
        cancelLabel="Keep item"
        busy={actionLoading === removeTarget.id}
        onCancel={() => setRemoveTarget(null)}
        onConfirm={() => {
          const itemId = removeTarget.id
          setRemoveTarget(null)
          void removeItem(itemId)
        }}
      />}

    </div>
  )
}

export default Wishlist
