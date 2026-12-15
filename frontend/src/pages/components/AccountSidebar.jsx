import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import {
  UserRound,
  MapPin,
  LogOut,
  Heart,
  TicketPercent,
  Wallet,
  Package,
} from 'lucide-react'

import ConfirmDialog from '../../components/ConfirmDialog'
import {
  announceAuthChange,
  getInitials,
} from '../../hooks/useProfile'

function AccountSidebar({ activePage, name, avatar }) {
  const navigate = useNavigate()
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)

  function logout() {
    localStorage.removeItem('token')

    announceAuthChange()

    navigate('/', { replace: true })
  }

  return (
    <>
      <aside className="profile-sidebar account-sidebar account-sidebar-sticky">
        <div className="profile-sidebar-card">

          {/* USER INFORMATION */}
          <div className="profile-sidebar-user">
            <span className="profile-avatar small">
              {avatar ? (
                <img src={avatar} alt="" />
              ) : (
                getInitials(name) || 'L'
              )}
            </span>

            <div>
              <strong>{name || 'Your account'}</strong>
              <small>MY ACCOUNT</small>
            </div>
          </div>

          {/* ACCOUNT NAVIGATION */}
          <nav aria-label="Account navigation">

            <Link
              className={activePage === 'profile' ? 'selected' : ''}
              to="/profile"
            >
              <UserRound size={16} />
              Profile
            </Link>

            <Link
              className={activePage === 'wishlist' ? 'selected' : ''}
              to="/wishlist"
            >
              <Heart size={16} />
              Wishlist
            </Link>

            <Link
              className={activePage === 'addresses' ? 'selected' : ''}
              to="/addresses"
            >
              <MapPin size={16} />
              Addresses
            </Link>

            <Link
              className={activePage === 'coupons' ? 'selected' : ''}
              to="/account/coupons"
            >
              <TicketPercent size={16} />
              My Coupons
            </Link>

            <Link
              className={activePage === 'wallet' ? 'selected' : ''}
              to="/account/wallet"
            >
              <Wallet size={16} />
              My Wallet
            </Link>

            <Link
              className={activePage === 'orders' ? 'selected' : ''}
              to="/account/orders"
            >
              <Package size={16} />
              My Orders
            </Link>

            {/* LOGOUT */}
            <button
              className="account-sidebar-logout"
              type="button"
              onClick={() => setShowLogoutConfirm(true)}
            >
              <LogOut size={16} />
              Log out
            </button>

          </nav>
        </div>
      </aside>

      {showLogoutConfirm && <ConfirmDialog
        eyebrow="YOUR ACCOUNT"
        title="Log out?"
        message="Are you sure you want to log out of your account?"
        confirmLabel="Log out"
        cancelLabel="Stay logged in"
        tone="neutral"
        onCancel={() => setShowLogoutConfirm(false)}
        onConfirm={logout}
      />}
    </>
  )
}

export default AccountSidebar