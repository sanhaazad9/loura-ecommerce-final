import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom'
import { Component, useEffect } from 'react'

import Login from './pages/Login'
import Register from './pages/Register'
import Otp from './pages/Otp'
import ForgotPassword from './pages/ForgotPassword'
import ForgotPassOTP from './pages/ForgotPassOTP'
import ResetPassword from './pages/ResetPassword'
import EmailVerified from './pages/EmailVerified'
import OtpSent from './pages/OtpSent'
import Profile from './pages/Profile'
import Home from './pages/Home'
import AdminLogin from './pages/AdminLogin'
import AdminCustomers from './pages/AdminCustomers'
import AdminCategories from './pages/AdminCategories'
import AdminProducts from './pages/AdminProducts'
import Addresses from './pages/Addresses'
import ChangePassword from './pages/ChangePassword'
import EmailChange from './pages/EmailChange'
import Product from './pages/Product'
// Product Browsing
import Collections from './pages/Collections'
import Shop from './pages/Shop'
import NewArrivals from './pages/NewArrivals'
import BestSellers from './pages/BestSellers'
import Cart from './pages/Cart'
import Checkout from './pages/Checkout'
import Wishlist from './pages/Wishlist'
import AccountSection from './pages/AccountSection'
import AdminDashboard from './pages/AdminDashboard'
import AdminOrders from './pages/AdminOrders'
import AdminInventory from './pages/AdminInventory'
import AdminCoupons from './pages/AdminCoupons'
import AdminOffers from './pages/AdminOffers'
import AdminSettings from './pages/AdminSettings'
import AdminReviews from './pages/AdminReviews'
import AdminReturns from './pages/AdminReturns'
import Contact from './pages/Contact'
function AdminLoginGuard() {
  const adminToken = localStorage.getItem('adminToken')

  if (adminToken) {
    return <Navigate to="/admin/dashboard" replace />
  }

  return <AdminLogin />
}
class AdminPageErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  render() {
    if (this.state.error) {
      return (
        <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: '#fbf9f5', color: '#363129', fontFamily: 'Inter, sans-serif' }}>
          <section style={{ width: 'min(520px, 100%)', padding: 28, background: '#fff', border: '1px solid #e8e0d5', borderRadius: 10 }}>
            <p style={{ margin: '0 0 8px', color: '#a58a5c', fontSize: 10, fontWeight: 700, letterSpacing: 1.5 }}>ADMIN PAGE ERROR</p>
            <h1 style={{ margin: '0 0 10px', font: '500 24px Georgia, serif' }}>This admin page could not be displayed.</h1>
            <p role="alert" style={{ margin: 0, color: '#71695e', fontSize: 12, lineHeight: 1.6 }}>{this.state.error.message || 'An unexpected rendering error occurred.'}</p>
            <button type="button" onClick={() => this.setState({ error: null })} style={{ marginTop: 18, padding: '10px 15px', border: 0, borderRadius: 5, background: '#a58a5c', color: '#fff', cursor: 'pointer' }}>Try again</button>
          </section>
        </main>
      )
    }

    return this.props.children
  }
}

function InternalLinkHandler() {
  const navigate = useNavigate()

  useEffect(() => {
    const handleClick = (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return

      const clickTarget = event.target instanceof Element ? event.target : event.target?.parentElement
      const anchor = clickTarget?.closest('a[href]')
      if (!anchor || anchor.target || anchor.hasAttribute('download')) return

      const destination = new URL(anchor.href, window.location.href)
      if (destination.origin !== window.location.origin) return
      if (destination.pathname === window.location.pathname && destination.hash) return

      event.preventDefault()
      navigate(`${destination.pathname}${destination.search}${destination.hash}`)
    }

    document.addEventListener('click', handleClick)
    return () => document.removeEventListener('click', handleClick)
  }, [navigate])

  return null
}

function App() {
  return (
    <BrowserRouter>
      <InternalLinkHandler />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/home" element={<Home />} />

        {/* Authentication */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/otp" element={<Otp />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/otp-sent" element={<OtpSent />} />
        <Route path="/forgot-password-otp" element={<ForgotPassOTP />} />
        <Route path="/email-verified" element={<EmailVerified />} />
        <Route path="/reset-password" element={<ResetPassword />} />

        {/* User */}
        <Route path="/profile" element={<Profile />} />
        <Route path="/addresses" element={<Addresses />} />
        <Route path="/account/:section" element={<AccountSection />} />
        <Route path="/change-password" element={<ChangePassword />} />
        <Route path="/change-email" element={<EmailChange />} />

        {/* Admin */}
        <Route path="/admin/login" element={<AdminLoginGuard />} />
        <Route path="/admin/customers" element={<AdminPageErrorBoundary><AdminCustomers /></AdminPageErrorBoundary>} />
        <Route path="/admin/categories" element={<AdminPageErrorBoundary><AdminCategories /></AdminPageErrorBoundary>} />
        <Route path="/admin/products" element={<AdminPageErrorBoundary><AdminProducts /></AdminPageErrorBoundary>} />
        <Route path="/admin/dashboard" element={<AdminPageErrorBoundary><AdminDashboard /></AdminPageErrorBoundary>} />
        <Route path="/admin/orders" element={<AdminPageErrorBoundary><AdminOrders /></AdminPageErrorBoundary>} />
        <Route path="/admin/inventory" element={<AdminPageErrorBoundary><AdminInventory /></AdminPageErrorBoundary>} />
        <Route path="/admin/coupons" element={<AdminPageErrorBoundary><AdminCoupons /></AdminPageErrorBoundary>} />
        <Route path="/admin/offers" element={<AdminPageErrorBoundary><AdminOffers /></AdminPageErrorBoundary>} />
        <Route path="/admin/settings" element={<AdminPageErrorBoundary><AdminSettings /></AdminPageErrorBoundary>} />
        <Route path="/admin/reviews" element={<AdminPageErrorBoundary><AdminReviews /></AdminPageErrorBoundary>} />
        <Route path="/admin/returns" element={<AdminPageErrorBoundary><AdminReturns /></AdminPageErrorBoundary>} />

        {/* Product Browsing */}
        <Route path="/shop" element={<Shop />} />
        <Route path="/collections" element={<Collections />} />
        <Route path="/new-arrivals" element={<NewArrivals />} />
        <Route path="/best-sellers" element={<BestSellers />} />
        <Route path="/product/:id" element={<Product/>} />
        <Route path="/cart" element={<Cart />} />
        <Route path="/checkout" element={<Checkout />} />
        <Route path="/wishlist" element={<Wishlist />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      
      </Routes>
    </BrowserRouter>
  )
}

export default App
