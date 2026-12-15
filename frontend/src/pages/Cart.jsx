import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
} from 'lucide-react'

import Navbar from './components/Navbar'
import SiteFooter from './components/SiteFooter'
import useProfile from '../hooks/useProfile'
import ConfirmDialog from '../components/ConfirmDialog'
import './Cart.css'

const API = '/api'
const MAX_CART_QUANTITY = 10

function Cart() {
  const navigate = useNavigate()
  const token = localStorage.getItem('token')
  const { profileImage, initial } = useProfile()

  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [actionLoading, setActionLoading] = useState(false)
  const [confirmAction, setConfirmAction] = useState(null)

  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  }

  const fetchCart = async (quiet = false) => {
    try {
      if (!quiet) setLoading(true)

      const response = await fetch(`${API}/cart/`, { headers, cache: 'no-store' })

      if (!response.ok) {
        throw new Error('Unable to load cart.')
      }

      const data = await response.json()

      setItems(
        Array.isArray(data)
          ? data
          : data.items || data.cart_items || data.results || []
      )
    } catch (error) {
      setMessage(error.message)
    } finally {
      if (!quiet) setLoading(false)
    }
  }

  useEffect(() => {
    if (!token) {
      setLoading(false)
      return
    }

    fetchCart()
    const refreshCart = () => {
      if (document.visibilityState === 'visible') fetchCart(true)
    }
    window.addEventListener('focus', refreshCart)
    return () => window.removeEventListener('focus', refreshCart)
  }, [])

  const updateQuantity = async (item, newQuantity) => {
    if (newQuantity < 1) return

    const product = item.product || item
    const stock = Number(product.stock || 0)

    if (newQuantity > stock) {
      setMessage(`Only ${stock} items are available.`)
      return
    }

    try {
      setActionLoading(true)
      setMessage('')

      const response = await fetch(
        `${API}/cart/update/${item.id}/`,
        {
          method: 'PATCH',
          headers,
          body: JSON.stringify({
            quantity: newQuantity,
          }),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.detail || data.message || 'Unable to update quantity.'
        )
      }

      setItems((currentItems) =>
        currentItems.map((currentItem) =>
          currentItem.id === item.id
            ? { ...currentItem, quantity: newQuantity }
            : currentItem
        )
      )
    } catch (error) {
      setMessage(error.message)
    } finally {
      setActionLoading(false)
    }
  }

  const removeItem = async (itemId) => {
    try {
      setActionLoading(true)
      setMessage('')

      const response = await fetch(
        `${API}/cart/remove/${itemId}/`,
        {
          method: 'DELETE',
          headers,
        }
      )

      if (!response.ok) {
        throw new Error('Unable to remove item.')
      }

      setItems((prev) =>
        prev.filter((item) => item.id !== itemId)
      )

      setMessage('Item removed from cart.')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setActionLoading(false)
    }
  }

  const clearCart = async () => {
    try {
      setActionLoading(true)

      const response = await fetch(`${API}/cart/clear/`, {
        method: 'DELETE',
        headers,
      })

      if (!response.ok) {
        throw new Error('Unable to clear cart.')
      }

      setItems([])
      setMessage('Cart cleared successfully.')
    } catch (error) {
      setMessage(error.message)
    } finally {
      setActionLoading(false)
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

  const subtotal = items.reduce((total, item) => {
    const product = item.product || item

    return (
      total +
      Number(product.discount_price ?? product.price ?? 0) * Number(item.quantity || 1)
    )
  }, 0)

  const hasInvalidItems = items.some((item) => {
    const product = item.product || item
    const quantity = Number(item.quantity || 0)
    return (
      product.is_available === false ||
      product.is_deleted ||
      product.is_published === false ||
      Number(product.stock || 0) < quantity ||
      quantity > MAX_CART_QUANTITY
    )
  })

  const formatPrice = (price) =>
    `₹${Number(price).toLocaleString('en-IN')}`

  if (!token) {
    return (
      <div className="cart-page">
        <Navbar isLoggedIn={false} profileImage={profileImage} initial={initial} />
        <div className="cart-status">
          <ShoppingBag size={45} />
          <h2>Please Login</h2>
          <p>Login to view your shopping cart.</p>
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
      <div className="cart-page">
        <Navbar
          isLoggedIn={Boolean(token)}
          profileImage={profileImage}
          initial={initial}
        />
        <div className="cart-status">
          <div className="cart-loader"></div>
          <p>Loading your cart...</p>
        </div>
        <SiteFooter />
      </div>
    )
  }

  return (
    <div className="cart-page">

      <Navbar
        isLoggedIn={Boolean(token)}
        profileImage={profileImage}
        initial={initial}
      />

      <section className="cart-header">
        <p>YOUR SHOPPING BAG</p>
        <h1>Shopping Cart</h1>
        <span>
          {items.length} {items.length === 1 ? 'item' : 'items'} in your cart
        </span>
      </section>

      {message && (
        <div className="cart-message">
          {message}
          <button onClick={() => setMessage('')}>×</button>
        </div>
      )}

      {items.length === 0 ? (
        <section className="empty-cart">
          <ShoppingBag size={55} strokeWidth={1.2} />
          <h2>Your cart is empty</h2>
          <p>
            Looks like you haven't added anything to your bag yet.
          </p>
          <button onClick={() => navigate('/shop')}>
            Explore Collection
          </button>
        </section>
      ) : (
        <section className="cart-container">

          <div className="cart-items-section">

            <div className="cart-items-heading">
              <h3>YOUR ITEMS</h3>

              <button
                onClick={() => setConfirmAction({ type: 'clear' })}
                disabled={actionLoading}
              >
                Clear Cart
              </button>
            </div>

            {items.map((item) => {
              const product = item.product || item
              const quantity = Number(item.quantity || 1)
              const stock = Number(product.stock || 0)
              const itemPrice = Number(product.discount_price ?? product.price ?? 0)

              return (
                <div className="cart-item" key={item.id}>

                  <div className="cart-item-image">
                    <img
                      src={getImage(product)}
                      alt={product.name}
                      onError={(e) => {
                        e.currentTarget.onerror = null
                        e.currentTarget.src =
                          '/images/bag-placeholder.jpg'
                      }}
                    />
                  </div>

                  <div className="cart-item-details">

                    <p className="cart-item-category">
                      {product.category_name || 'LOURA COLLECTION'}
                    </p>

                    <h3>{product.name}</h3>

                    <p className="cart-item-price">
                      {formatPrice(itemPrice)}
                    </p>

                    <div className="cart-quantity">

                      <button
                        onClick={() =>
                          updateQuantity(item, quantity - 1)
                        }
                        disabled={quantity <= 1 || actionLoading}
                      >
                        <Minus size={14} />
                      </button>

                      <span>{quantity}</span>

                      <button
                        onClick={() =>
                          updateQuantity(item, quantity + 1)
                        }
                        disabled={
                          quantity >= Math.min(stock, MAX_CART_QUANTITY) || actionLoading
                        }
                      >
                        <Plus size={14} />
                      </button>

                    </div>

                    {(stock <= 0 || product.is_available === false || product.is_deleted || product.is_published === false || quantity > MAX_CART_QUANTITY) && (
                      <p className="cart-out-stock">
                        Currently unavailable
                      </p>
                    )}

                  </div>

                  <div className="cart-item-end">

                    <p>
                      {formatPrice(itemPrice * quantity)}
                    </p>

                    <button
                      className="cart-remove"
                      onClick={() => setConfirmAction({ type: 'remove', itemId: item.id, name: product.name })}
                      disabled={actionLoading}
                      aria-label="Remove item"
                    >
                      <Trash2 size={17} />
                    </button>

                  </div>

                </div>
              )
            })}

          </div>

          <aside className="cart-summary">

            <h2>Order Summary</h2>

            <div className="summary-row">
              <span>Subtotal</span>
              <span>{formatPrice(subtotal)}</span>
            </div>

            <div className="summary-row">
              <span>Shipping</span>
              <span>Calculated at checkout</span>
            </div>

            <div className="summary-divider"></div>

            <div className="summary-total">
              <span>Total</span>
              <strong>{formatPrice(subtotal)}</strong>
            </div>

            <button
              className="checkout-button"
              disabled={items.length === 0 || hasInvalidItems}
              onClick={() => navigate('/checkout')}
            >
              Proceed to Checkout
            </button>

            <div className="cart-secure">
              <ShoppingBag size={17} />
              <span>Secure shopping at LOURA</span>
            </div>

          </aside>
        </section>
      )}

      <SiteFooter />

      {confirmAction && <ConfirmDialog
        eyebrow="CART UPDATE"
        title={confirmAction.type === 'clear' ? 'Clear your cart?' : 'Remove this item?'}
        message={confirmAction.type === 'clear' ? 'All items will be removed from your shopping cart.' : `${confirmAction.name || 'This product'} will be removed from your shopping cart.`}
        confirmLabel={confirmAction.type === 'clear' ? 'Clear cart' : 'Remove item'}
        cancelLabel="Keep items"
        busy={actionLoading}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          const action = confirmAction
          setConfirmAction(null)
          if (action.type === 'clear') void clearCart()
          else void removeItem(action.itemId)
        }}
      />}

    </div>
  )
}

export default Cart
