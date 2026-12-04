import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useEffect, useState, useCallback } from 'react'
import { Search, Heart, ShoppingBag } from 'lucide-react'
import './Navbar.css'

const API = 'http://127.0.0.1:8000/api'

function Navbar({ isLoggedIn, profileImage, initial }) {
  const navigate = useNavigate()

  const [query, setQuery] = useState('')
  const [cartCount, setCartCount] = useState(0)
  const [wishlistCount, setWishlistCount] = useState(0)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    setQuery(params.get('search') || '')
  }, [])

  // Get cart and wishlist counts
  const fetchCounts = useCallback(async () => {
    const token = localStorage.getItem('token')

    if (!token || !isLoggedIn) {
      setCartCount(0)
      setWishlistCount(0)
      return
    }

    try {
      const headers = {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      }

      const [cartResponse, wishlistResponse] = await Promise.all([
        fetch(`${API}/cart/`, { headers }),
        fetch(`${API}/wishlist/`, { headers }),
      ])

      if (!cartResponse.ok || !wishlistResponse.ok) {
        return
      }

      const cartData = await cartResponse.json()
      const wishlistData = await wishlistResponse.json()

      const cartItems = Array.isArray(cartData)
        ? cartData
        : cartData.items || cartData.cart_items || cartData.results || []

      const wishlistItems = Array.isArray(wishlistData)
        ? wishlistData
        : wishlistData.results || wishlistData.wishlist || []

      // Cart count = total quantity
      const totalCartItems = cartItems.reduce(
        (total, item) => total + Number(item.quantity || 1),
        0
      )

      setCartCount(totalCartItems)
      setWishlistCount(wishlistItems.length)

    } catch (error) {
      console.error('Failed to fetch navbar counts:', error)
    }
  }, [isLoggedIn])

  useEffect(() => {
    fetchCounts()

    // Refresh counts when cart/wishlist changes
    window.addEventListener('loura:cart-updated', fetchCounts)
    window.addEventListener('loura:wishlist-updated', fetchCounts)

    // Refresh counts when user returns to the tab
    window.addEventListener('focus', fetchCounts)

    return () => {
      window.removeEventListener('loura:cart-updated', fetchCounts)
      window.removeEventListener('loura:wishlist-updated', fetchCounts)
      window.removeEventListener('focus', fetchCounts)
    }
  }, [fetchCounts])

  const submitSearch = (event) => {
    event.preventDefault()

    const search = query.trim()

    navigate(
      search
        ? `/shop?search=${encodeURIComponent(search)}`
        : '/shop'
    )
  }

  const updateSearch = (value) => {
    setQuery(value)

    const search = value.trim()

    navigate(
      search
        ? `/shop?search=${encodeURIComponent(search)}`
        : '/shop'
    )
  }

  return (
    <header className="home-nav">

      <Link to="/" className="home-logo" aria-label="Loura home">
        <span className="home-logo-initial">L</span>
        <span className="home-logo-wordmark">OURA</span>
      </Link>

      <nav className="home-nav-links" aria-label="Main navigation">
        <NavLink to="/" end>Home</NavLink>
        <NavLink to="/shop">Shop</NavLink>
        <NavLink to="/collections">Collections</NavLink>
      </nav>

      <form
        className="home-nav-search"
        role="search"
        onSubmit={submitSearch}
      >
        <input
          type="search"
          aria-label="Search products"
          placeholder="Search products..."
          value={query}
          onChange={(event) => updateSearch(event.target.value)}
        />

        <button type="submit" aria-label="Submit product search">
          <Search size={19} strokeWidth={1.7} />
        </button>
      </form>

      <div className="home-nav-icons">

        {/* Wishlist */}
        <Link
          to="/wishlist"
          className="nav-count-link"
          aria-label={`Wishlist, ${wishlistCount} items`}
        >
          <Heart size={20} strokeWidth={1.6} />

          {wishlistCount > 0 && (
            <span className="nav-count-badge">
              {wishlistCount > 99 ? '99+' : wishlistCount}
            </span>
          )}
        </Link>

        {/* Cart */}
        <Link
          to="/cart"
          className="nav-count-link"
          aria-label={`Cart, ${cartCount} items`}
        >
          <ShoppingBag size={20} strokeWidth={1.6} />

          {cartCount > 0 && (
            <span className="nav-count-badge">
              {cartCount > 99 ? '99+' : cartCount}
            </span>
          )}
        </Link>

        {/* Profile */}
        <Link
          to={isLoggedIn ? '/profile' : '/login?next=%2Fprofile'}
          className={`home-avatar${isLoggedIn ? '' : ' guest'}`}
          aria-label={isLoggedIn ? 'Profile' : 'Sign in'}
        >
          {isLoggedIn && profileImage
            ? <img src={profileImage} alt="Profile" />
            : isLoggedIn
              ? initial || 'L'
              : 'Sign in'}
        </Link>

      </div>
    </header>
  )
}

export default Navbar