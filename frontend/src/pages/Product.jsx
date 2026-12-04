import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  Heart,
  ShoppingBag,
  Truck,
  ShieldCheck,
  RefreshCw,
  Star,
} from 'lucide-react'
import useProfile from '../hooks/useProfile'
import Navbar from './components/Navbar.jsx'
import './Product.css'

const API = 'http://127.0.0.1:8000/api'
const MAX_CART_QUANTITY = 10
const PLACEHOLDER_IMAGE = '/images/ring-placeholder.jpg'

function Product() {
  const { id } = useParams()
  const navigate = useNavigate()

  const token = localStorage.getItem('token')
  const { profileImage, initial } = useProfile()

  // PRODUCT STATES
  const [product, setProduct] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedImage, setSelectedImage] = useState('')
  const [quantity, setQuantity] = useState(1)

  // WISHLIST STATES
  const [wishlistAdded, setWishlistAdded] = useState(false)
  const [wishlistItemId, setWishlistItemId] = useState(null)

  // NOTIFICATION STATES
  const [message, setMessage] = useState('')
  const [messageType, setMessageType] = useState('success')

  // CART STATES
  const [cartAdded, setCartAdded] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)

  // IMAGE ZOOM STATES
  const [zoomOpen, setZoomOpen] = useState(false)
  const [imageZoomed, setImageZoomed] = useState(false)

  // RELATED PRODUCTS
  const [relatedProducts, setRelatedProducts] = useState([])

  // REVIEW STATES
  const [reviews, setReviews] = useState([])
  const [myReview, setMyReview] = useState(null)
  const [reviewRating, setReviewRating] = useState(5)
  const [reviewComment, setReviewComment] = useState('')
  const [reviewLoading, setReviewLoading] = useState(true)
  const [reviewSubmitting, setReviewSubmitting] = useState(false)
  const [reviewError, setReviewError] = useState('')
  const [reviewNotice, setReviewNotice] = useState('')

  const [stockRefreshKey, setStockRefreshKey] = useState(0)

  // SHOW SUCCESS / ERROR MESSAGE
  const showMessage = (text, type = 'success') => {
    setMessageType(type)
    setMessage(text)
  }

  // AUTO HIDE NOTIFICATION AFTER 3 SECONDS
  useEffect(() => {
    if (!message) return

    const timer = setTimeout(() => {
      setMessage('')
    }, 3000)

    return () => clearTimeout(timer)
  }, [message])

  // REFRESH STOCK WHEN USER RETURNS TO THE PAGE
  useEffect(() => {
    const refreshStock = () => {
      setStockRefreshKey(value => value + 1)
    }

    window.addEventListener('focus', refreshStock)

    return () => {
      window.removeEventListener('focus', refreshStock)
    }
  }, [])

  // FETCH PRODUCT
  useEffect(() => {
    let cancelled = false

    const fetchProduct = async () => {
      try {
        setLoading(true)
        setError('')

        const response = await fetch(`${API}/products/${id}/`, {
          cache: 'no-store',
        })

        if (!response.ok) {
          throw new Error('Product not found or unavailable.')
        }

        const data = await response.json()

        if (cancelled) return

        setProduct(data)

        const firstImage =
          data.images?.[0]?.image ||
          data.images?.[0]?.image_url ||
          data.images?.[0]?.url ||
          data.images?.[0] ||
          data.image ||
          data.image_url ||
          ''

        setSelectedImage(
          typeof firstImage === 'string' ? firstImage : ''
        )

        setQuantity(1)
      } catch (err) {
        if (!cancelled) {
          setError(err.message)
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    fetchProduct()

    return () => {
      cancelled = true
    }
  }, [id, stockRefreshKey])

  // FETCH RELATED PRODUCTS
  useEffect(() => {
    if (!product) return

    const categoryId =
      typeof product.category === 'object'
        ? product.category?.id
        : product.category

    if (!categoryId) return

    let cancelled = false

    const fetchRelatedProducts = async () => {
      try {
        const params = new URLSearchParams({
          category: categoryId,
          page_size: '5',
        })

        const response = await fetch(
          `${API}/products/?${params}`
        )

        if (!response.ok) return

        const data = await response.json()

        const entries = Array.isArray(data)
          ? data
          : data.results || []

        if (!cancelled) {
          setRelatedProducts(
            entries
              .filter(
                entry => String(entry.id) !== String(product.id)
              )
              .slice(0, 4)
          )
        }
      } catch (err) {
        console.error('Related product error:', err)
      }
    }

    fetchRelatedProducts()

    return () => {
      cancelled = true
    }
  }, [product])

  // FETCH PRODUCT REVIEWS
  useEffect(() => {
    let cancelled = false

    setReviewLoading(true)
    setReviewError('')

    fetch(`${API}/reviews/product/${id}/`)
      .then(response => {
        if (!response.ok) {
          throw new Error('Unable to load product reviews.')
        }

        return response.json()
      })
      .then(data => {
        if (!cancelled) {
          setReviews(
            Array.isArray(data)
              ? data
              : data.results || []
          )
        }
      })
      .catch(error => {
        if (!cancelled) {
          setReviewError(
            error.message || 'Unable to load product reviews.'
          )
        }
      })
      .finally(() => {
        if (!cancelled) {
          setReviewLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [id])

  // FETCH LOGGED-IN USER REVIEW
  useEffect(() => {
    let cancelled = false

    if (!token) {
      setMyReview(null)
      return undefined
    }

    setMyReview(null)

    fetch(`${API}/reviews/my-reviews/`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
      .then(response => response.ok ? response.json() : [])
      .then(data => {
        if (!cancelled) {
          const items = Array.isArray(data)
            ? data
            : data.results || []

          setMyReview(
            items.find(
              review => String(review.product) === String(id)
            ) || null
          )
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMyReview(null)
        }
      })

    return () => {
      cancelled = true
    }
  }, [id, token])

  // SUBMIT REVIEW
  async function submitReview(event) {
    event.preventDefault()

    if (!token) {
      navigate(
        `/login?next=${encodeURIComponent(`/product/${id}`)}`
      )
      return
    }

    setReviewSubmitting(true)
    setReviewError('')
    setReviewNotice('')

    try {
      const response = await fetch(`${API}/reviews/create/`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          product: Number(id),
          rating: reviewRating,
          comment: reviewComment.trim(),
        }),
      })

      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(
          data.error ||
          data.detail ||
          'Unable to submit your review.'
        )
      }

      const savedReview = data.review || {
        product: Number(id),
        product_name: product?.name,
        user_name: 'You',
        rating: reviewRating,
        comment: reviewComment.trim(),
        is_approved: true,
        created_at: new Date().toISOString(),
      }

      setMyReview(savedReview)

      setReviews(current => [
        savedReview,
        ...current.filter(
          review => review.id !== savedReview.id
        ),
      ])

      setReviewComment('')

      setReviewNotice(
        data.message || 'Your review is now published.'
      )
    } catch (error) {
      setReviewError(
        error.message || 'Unable to submit your review.'
      )
    } finally {
      setReviewSubmitting(false)
    }
  }

  // FETCH WISHLIST STATUS
  useEffect(() => {
    let cancelled = false

    const fetchWishlist = async () => {
      if (!token) {
        setWishlistAdded(false)
        setWishlistItemId(null)
        return
      }

      try {
        const response = await fetch(`${API}/wishlist/`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })

        if (!response.ok) return

        const data = await response.json()

        const items = Array.isArray(data)
          ? data
          : data.results || data.wishlist || []

        const existingItem = items.find(item => {
          const productId =
            typeof item.product === 'object'
              ? item.product?.id
              : item.product

          return String(productId) === String(id)
        })

        if (!cancelled) {
          setWishlistAdded(Boolean(existingItem))
          setWishlistItemId(existingItem?.id || null)
        }
      } catch (err) {
        console.error('Wishlist error:', err)
      }
    }

    fetchWishlist()

    return () => {
      cancelled = true
    }
  }, [id, token])

  // IMAGE URL
  const getImageUrl = image => {
    if (!image) return PLACEHOLDER_IMAGE

    if (typeof image === 'object') {
      image =
        image.image ||
        image.image_url ||
        image.url
    }

    if (!image) return PLACEHOLDER_IMAGE

    if (image.startsWith('http')) {
      return image
    }

    return `http://127.0.0.1:8000${image}`
  }

  // PRODUCT IMAGES
  const images = product
    ? [
        ...(product.images || []).map(item =>
          typeof item === 'string'
            ? item
            : item.image || item.image_url || item.url
        ),
        product.image,
        product.image_url,
      ].filter(Boolean)
    : []

  const uniqueImages = [...new Set(images)]

  // PRODUCT INFORMATION
  const categoryName =
    typeof product?.category === 'object'
      ? product.category?.name
      : product?.category_name || product?.category

  const price = Number(product?.price || 0)

  const discountPercentage = Number(
    product?.final_discount_percentage ??
    product?.discount_percentage ??
    0
  )

  const discountedPrice = Number(
    product?.discount_price ?? price
  )

  const stock = Number(product?.stock ?? 0)
  const isOutOfStock = stock <= 0

  // ADD / REMOVE WISHLIST
  const handleWishlist = async () => {
    if (!token) {
      navigate('/login')
      return
    }

    try {
      setActionLoading(true)
      setMessage('')

      if (wishlistAdded) {
        if (!wishlistItemId) {
          throw new Error('Wishlist item could not be identified.')
        }

        const response = await fetch(
          `${API}/wishlist/${wishlistItemId}/`,
          {
            method: 'DELETE',
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        )

        if (!response.ok) {
          throw new Error('Unable to remove from wishlist.')
        }

        setWishlistAdded(false)
        setWishlistItemId(null)

        showMessage('Removed from wishlist!', 'success')
      } else {
        const response = await fetch(`${API}/wishlist/`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            product: product.id,
          }),
        })

        const data = await response.json().catch(() => ({}))

        if (!response.ok) {
          throw new Error(
            data.detail ||
            data.message ||
            'Unable to add to wishlist.'
          )
        }

        setWishlistAdded(true)
        setWishlistItemId(
          data.wishlist?.id || data.id || null
        )

        showMessage('Added to wishlist!', 'success')
      }

      // REFRESH NAVBAR WISHLIST COUNT
      window.dispatchEvent(
        new Event('loura:wishlist-updated')
      )
    } catch (err) {
      showMessage(
        err.message || 'Something went wrong.',
        'error'
      )
    } finally {
      setActionLoading(false)
    }
  }

  // ADD TO CART
  const addToCart = async () => {
    if (!token) {
      navigate('/login')
      return false
    }

    if (isOutOfStock) {
      showMessage('This product is out of stock.', 'error')
      return false
    }

    if (quantity > stock) {
      showMessage(
        `Only ${stock} items are available.`,
        'error'
      )
      return false
    }

    try {
      setActionLoading(true)
      setCartAdded(false)
      setMessage('')

      const response = await fetch(`${API}/cart/add/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          product_id: product.id,
          quantity,
        }),
      })

      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        throw new Error(
          data.detail ||
          data.message ||
          data.error ||
          'Unable to add product to cart.'
        )
      }

      showMessage(
        'Product added to cart successfully!',
        'success'
      )

      setCartAdded(true)

      // REFRESH NAVBAR CART COUNT
      window.dispatchEvent(
        new Event('loura:cart-updated')
      )

      return true
    } catch (err) {
      showMessage(
        err.message || 'Unable to add product to cart.',
        'error'
      )

      return false
    } finally {
      setActionLoading(false)
    }
  }

  // BUY NOW
  const buyNow = async () => {
    if (!token) {
      navigate(
        `/login?next=${encodeURIComponent(
          `/checkout?product_id=${product.id}&quantity=${quantity}`
        )}`
      )
      return
    }

    if (isOutOfStock) {
      showMessage('This product is out of stock.', 'error')
      return
    }

    if (quantity > stock) {
      showMessage(
        `Only ${stock} items are available.`,
        'error'
      )
      return
    }

    navigate(
      `/checkout?product_id=${product.id}&quantity=${quantity}`
    )
  }

  // LOADING
  if (loading) {
    return (
      <div className="product-details-status">
        <div className="product-details-loader"></div>
        <p>Loading product details...</p>
      </div>
    )
  }

  // ERROR
  if (error || !product) {
    return (
      <div className="product-details-status">
        <h2>Product Not Found</h2>
        <p>{error || 'This product is not available.'}</p>

        <button onClick={() => navigate('/shop')}>
          Back to Shop
        </button>
      </div>
    )
  }

  return (
    <div className="product-details-page">

      {/* SHARED HOME NAVBAR */}
      <Navbar
        isLoggedIn={Boolean(token)}
        profileImage={profileImage}
        initial={initial}
      />

      {/* SUCCESS / ERROR TOAST */}
      {message && (
        <div
          className={`product-toast ${messageType}`}
          role="status"
          aria-live="polite"
        >
          <span className="product-toast-icon">
            {messageType === 'success' ? '✓' : '!'}
          </span>

          <span>{message}</span>

          <button
            type="button"
            onClick={() => setMessage('')}
            aria-label="Close notification"
          >
            ×
          </button>
        </div>
      )}

      {/* BREADCRUMB */}
      <div className="details-breadcrumb">
        <span onClick={() => navigate('/')}>Home</span>
        <span>/</span>
        <span onClick={() => navigate('/shop')}>Shop</span>
        <span>/</span>
        <span className="breadcrumb-active">
          {product.name}
        </span>
      </div>

      {/* PRODUCT CONTENT */}
      <section className="product-details-container">

        {/* IMAGE GALLERY */}
        <div className="product-details-gallery">

          <div className="product-thumbnail-list">
            {uniqueImages.map((image, index) => (
              <button
                type="button"
                key={index}
                className={`product-thumbnail ${
                  selectedImage === image ? 'active' : ''
                }`}
                onClick={() => setSelectedImage(image)}
              >
                <img
                  src={getImageUrl(image)}
                  alt={`${product.name} ${index + 1}`}
                  onError={event => {
                    event.currentTarget.onerror = null
                    event.currentTarget.src = PLACEHOLDER_IMAGE
                  }}
                />
              </button>
            ))}
          </div>

          <div
            className="product-main-image"
            role="button"
            tabIndex={0}
            aria-label="Zoom product image"
            onClick={() => {
              setImageZoomed(false)
              setZoomOpen(true)
            }}
            onKeyDown={event => {
              if (
                event.key === 'Enter' ||
                event.key === ' '
              ) {
                event.preventDefault()
                setImageZoomed(false)
                setZoomOpen(true)
              }
            }}
          >
            <img
              src={getImageUrl(
                selectedImage || uniqueImages[0]
              )}
              alt={product.name}
              onError={event => {
                event.currentTarget.onerror = null
                event.currentTarget.src = PLACEHOLDER_IMAGE
              }}
            />

            {product.applied_offer && (
              <span
                className="product-offer-tag"
                title={product.applied_offer.name}
              >
                SPECIAL OFFER · {discountPercentage}% OFF
              </span>
            )}

            <span className="product-zoom-hint">
              Click to zoom
            </span>
          </div>

        </div>

        {/* PRODUCT INFORMATION */}
        <div className="product-details-info">

          <p className="product-details-category">
            {categoryName || 'LOURA COLLECTION'}
          </p>

          <h1>{product.name}</h1>

          <p
            className={`product-details-price ${
              discountPercentage > 0
                ? 'product-price-original'
                : ''
            }`}
          >
            ₹{price.toLocaleString('en-IN')}
          </p>

          {discountPercentage > 0 && (
            <p className="product-sale-price">
              ₹{discountedPrice.toLocaleString('en-IN')}

              <del>
                ₹{price.toLocaleString('en-IN')}
              </del>

              <span className="product-discount-badge">
                {discountPercentage}% off
                {product.applied_offer?.name
                  ? ` · ${product.applied_offer.name}`
                  : ''}
              </span>
            </p>
          )}

          <div className="product-details-divider"></div>

          {/* DESCRIPTION */}
          <div className="product-description">
            <h3>Description</h3>

            <p>
              {product.description ||
                'Discover this beautiful jewellery piece from the LOURA collection.'}
            </p>
          </div>

          {/* HIGHLIGHTS */}
          {product.highlights && (
            <div className="product-highlights">
              <h3>Highlights</h3>

              <ul>
                {product.highlights
                  .split(/\r?\n/)
                  .map(highlight => highlight.trim())
                  .filter(Boolean)
                  .map((highlight, index) => (
                    <li key={`${index}-${highlight}`}>
                      {highlight}
                    </li>
                  ))}
              </ul>
            </div>
          )}

          {/* STOCK */}
          <div
            className="product-stock"
            style={{
              color: isOutOfStock ? '#b04444' : '#617b50',
            }}
          >
            <span
              className="stock-dot"
              style={{
                background: isOutOfStock
                  ? '#b04444'
                  : '#71935e',
              }}
            ></span>

            {isOutOfStock
              ? 'Out of stock'
              : `${stock} items available`}
          </div>

          {/* QUANTITY */}
          <div className="product-quantity">
            <h3>Quantity</h3>

            <div className="quantity-control">

              <button
                type="button"
                onClick={() =>
                  setQuantity(prev => Math.max(1, prev - 1))
                }
                disabled={quantity <= 1}
              >
                −
              </button>

              <span>{quantity}</span>

              <button
                type="button"
                onClick={() =>
                  setQuantity(prev =>
                    Math.min(
                      stock,
                      MAX_CART_QUANTITY,
                      prev + 1
                    )
                  )
                }
                disabled={
                  quantity >= Math.min(stock, MAX_CART_QUANTITY) ||
                  isOutOfStock
                }
              >
                +
              </button>

            </div>
          </div>

          {/* ACTION BUTTONS */}
          <div className="product-details-actions">

            <button
              type="button"
              className={`add-cart-button ${
                cartAdded ? 'cart-added' : ''
              }`}
              onClick={addToCart}
              disabled={isOutOfStock || actionLoading}
              aria-live="polite"
            >
              <ShoppingBag size={19} />

              {actionLoading
                ? 'Please wait...'
                : cartAdded
                  ? 'Added to Cart'
                  : 'Add to Cart'}
            </button>

            <button
              type="button"
              className={`add-wishlist-button ${
                wishlistAdded ? 'wishlist-active' : ''
              }`}
              onClick={handleWishlist}
              disabled={actionLoading}
              aria-label={
                wishlistAdded
                  ? 'Remove from wishlist'
                  : 'Add to wishlist'
              }
            >
              <Heart
                size={21}
                fill={wishlistAdded ? 'currentColor' : 'none'}
              />
            </button>

          </div>

          {/* BUY NOW */}
          <button
            type="button"
            className="buy-now-button"
            onClick={buyNow}
            disabled={isOutOfStock || actionLoading}
          >
            Buy Now
          </button>

          {/* BENEFITS */}
          <div className="product-benefits">

            <div>
              <Truck size={21} />
              <span>Delivery available</span>
            </div>

            <div>
              <ShieldCheck size={21} />
              <span>Secure shopping</span>
            </div>

            <div>
              <RefreshCw size={21} />
              <span>Easy returns</span>
            </div>

          </div>

        </div>
      </section>

      {/* RELATED PRODUCTS */}
      {relatedProducts.length > 0 && (
        <section className="product-related">

          <p className="product-related-kicker">
            YOU MAY ALSO LIKE
          </p>

          <h2>Related pieces</h2>

          <div className="product-related-grid">
            {relatedProducts.map(related => {
              const relatedImage =
                related.images?.find(image => image.is_primary) ||
                related.images?.[0]

              const imageUrl =
                typeof relatedImage === 'string'
                  ? relatedImage
                  : relatedImage?.image ||
                    relatedImage?.image_url ||
                    relatedImage?.url

              return (
                <button
                  type="button"
                  className="product-related-card"
                  key={related.id}
                  onClick={() =>
                    navigate(`/product/${related.id}`)
                  }
                >
                  <img
                    src={getImageUrl(imageUrl)}
                    alt={related.name}
                    onError={event => {
                      event.currentTarget.onerror = null
                      event.currentTarget.src = PLACEHOLDER_IMAGE
                    }}
                  />

                  <span>{related.name}</span>

                  <strong>
                    ₹{Number(
                      related.discount_price ?? related.price
                    ).toLocaleString('en-IN')}
                  </strong>
                </button>
              )
            })}
          </div>

        </section>
      )}

      {/* CUSTOMER REVIEWS */}
      <section
        className="product-reviews"
        id="reviews"
        aria-labelledby="product-reviews-title"
      >

        <div className="product-reviews-heading">

          <div>
            <p className="product-reviews-kicker">
              LOVE IT? TELL US
            </p>

            <h2 id="product-reviews-title">
              Customer reviews
            </h2>

            <p>
              Thoughts from the Loura community.
            </p>
          </div>

          <div className="product-review-score">

            {reviews.length > 0 ? (
              <>
                <strong>
                  {(
                    reviews.reduce(
                      (sum, review) =>
                        sum + Number(review.rating || 0),
                      0
                    ) / reviews.length
                  ).toFixed(1)}
                </strong>

                <span
                  className="product-review-stars"
                  aria-label="Product rating"
                >
                  {Array.from({ length: 5 }, (_, index) => (
                    <Star
                      key={index}
                      size={14}
                      fill={
                        index <
                        Math.round(
                          reviews.reduce(
                            (sum, review) =>
                              sum + Number(review.rating || 0),
                            0
                          ) / reviews.length
                        )
                          ? 'currentColor'
                          : 'none'
                      }
                    />
                  ))}
                </span>

                <small>
                  {reviews.length}{' '}
                  {reviews.length === 1 ? 'review' : 'reviews'}
                </small>
              </>
            ) : (
              <>
                <strong>—</strong>

                <small>
                  {reviewLoading
                    ? 'Loading reviews'
                    : 'No reviews yet'}
                </small>
              </>
            )}

          </div>
        </div>

        <div className="product-review-content">

          {/* REVIEW LIST */}
          <div className="product-review-list">

            {reviewError && (
              <p
                className="product-review-error"
                role="alert"
              >
                {reviewError}
              </p>
            )}

            {reviewLoading ? (
              <p className="product-review-empty">
                Loading reviews…
              </p>
            ) : reviews.length === 0 ? (
              <div className="product-review-empty">
                <Star size={22} />

                <strong>
                  Be the first to review this piece.
                </strong>

                <span>
                  Your feedback helps other customers choose
                  with confidence.
                </span>
              </div>
            ) : (
              reviews.map(review => (
                <article
                  className="product-review-card"
                  key={review.id}
                >

                  <div className="product-review-card-top">
                    <strong>
                      {review.user_name || 'Loura customer'}
                    </strong>

                    <span>
                      {new Date(
                        review.created_at
                      ).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  </div>

                  <div
                    className="product-review-stars"
                    aria-label={`${review.rating} out of 5 stars`}
                  >
                    {Array.from({ length: 5 }, (_, index) => (
                      <Star
                        key={index}
                        size={13}
                        fill={
                          index < Number(review.rating)
                            ? 'currentColor'
                            : 'none'
                        }
                      />
                    ))}
                  </div>

                  {review.comment && (
                    <p>{review.comment}</p>
                  )}

                </article>
              ))
            )}

          </div>

          {/* REVIEW FORM */}
          <aside className="product-review-form-card">

            <h3>Share your experience</h3>

            <p>
              Your review will appear on this product as soon
              as you submit it.
            </p>

            {myReview ? (
              <div className="product-review-submitted">
                <ShieldCheck size={18} />

                <strong>
                  You’ve already reviewed this piece.
                </strong>

                <span>Your review is published.</span>
              </div>
            ) : token ? (
              <form onSubmit={submitReview}>

                <label>Your rating</label>

                <div
                  className="product-rating-picker"
                  role="radiogroup"
                  aria-label="Choose a rating"
                >
                  {Array.from({ length: 5 }, (_, index) => {
                    const rating = index + 1

                    return (
                      <button
                        type="button"
                        key={rating}
                        role="radio"
                        aria-checked={reviewRating === rating}
                        aria-label={`${rating} ${
                          rating === 1 ? 'star' : 'stars'
                        }`}
                        onClick={() => setReviewRating(rating)}
                      >
                        <Star
                          size={22}
                          fill={
                            rating <= reviewRating
                              ? 'currentColor'
                              : 'none'
                          }
                        />
                      </button>
                    )
                  })}
                </div>

                <label htmlFor="product-review-comment">
                  Your review <span>Optional</span>
                </label>

                <textarea
                  id="product-review-comment"
                  rows="4"
                  maxLength="1200"
                  value={reviewComment}
                  onChange={event =>
                    setReviewComment(event.target.value)
                  }
                  placeholder="What did you think of this piece?"
                />

                {reviewError && (
                  <p
                    className="product-review-error"
                    role="alert"
                  >
                    {reviewError}
                  </p>
                )}

                {reviewNotice && (
                  <p
                    className="product-review-success"
                    role="status"
                  >
                    {reviewNotice}
                  </p>
                )}

                <button
                  className="product-review-submit"
                  type="submit"
                  disabled={reviewSubmitting}
                >
                  {reviewSubmitting
                    ? 'Submitting…'
                    : 'Submit review'}
                </button>

              </form>
            ) : (
              <div className="product-review-signin">

                <p>
                  Please sign in to leave a review.
                </p>

                <button
                  type="button"
                  onClick={() =>
                    navigate(
                      `/login?next=${encodeURIComponent(
                        `/product/${id}`
                      )}`
                    )
                  }
                >
                  Sign in to review
                </button>

              </div>
            )}

          </aside>

        </div>
      </section>

      {/* BOTTOM INFORMATION */}
      <section className="product-details-bottom">

        <h2>Designed for Every Moment</h2>

        <p>
          Explore the LOURA collection and find something
          special for every occasion.
        </p>

        <button onClick={() => navigate('/shop')}>
          Continue Shopping
        </button>

      </section>

      {/* FOOTER */}
      <footer className="details-footer">

        <h2>LOURA</h2>

        <p>Elegance in every detail.</p>

        <div>
          <span onClick={() => navigate('/about')}>
            About Us
          </span>

          <span onClick={() => navigate('/contact')}>
            Contact Us
          </span>

          <span onClick={() => navigate('/faq')}>
            FAQ
          </span>
        </div>

        <small>
          © 2026 LOURA. All rights reserved.
        </small>

      </footer>

      {/* IMAGE ZOOM */}
      {zoomOpen && (
        <div
          className="product-zoom-overlay"
          role="dialog"
          aria-modal="true"
          aria-label={`${product.name} image`}
          onClick={() => {
            setZoomOpen(false)
            setImageZoomed(false)
          }}
        >

          <button
            type="button"
            className="product-zoom-close"
            onClick={() => {
              setZoomOpen(false)
              setImageZoomed(false)
            }}
            aria-label="Close image zoom"
          >
            ×
          </button>

          <div
            className="product-zoom-image-frame"
            onClick={event => event.stopPropagation()}
          >
            <img
              className={imageZoomed ? 'zoomed' : ''}
              src={getImageUrl(
                selectedImage || uniqueImages[0]
              )}
              alt={product.name}
              onClick={() =>
                setImageZoomed(zoomed => !zoomed)
              }
            />
          </div>

        </div>
      )}

    </div>
  )
}

export default Product