import { useEffect, useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import {
  BarChart3, BadgePercent, Boxes, LayoutDashboard, LogOut, MessageSquareText,
  Package, RotateCcw, Settings, Tags, Users, Bell,
} from 'lucide-react'
import './Admin.css'
import './AdminCatalog.css'

const navigation = [
  { label: 'Dashboard', icon: LayoutDashboard ,to: '/admin/dashboard'},
  { label: 'Orders', icon: Package, to: '/admin/orders' },  
  { label: 'Products', icon: Tags, to: '/admin/products' },
  { label: 'Categories', icon: Boxes, to: '/admin/categories' },
  { label: 'Inventory', icon: BarChart3, to: '/admin/inventory' },
  { label: 'Returns & Cancellations', icon: RotateCcw, to: '/admin/returns' },
  { label: 'Coupons', icon: BadgePercent, to: '/admin/coupons' },
  { label: 'Offers', icon: Tags, to: '/admin/offers' },
  { label: 'Reviews', icon: MessageSquareText, to: '/admin/reviews' },
  { label: 'Customers', icon: Users, to: '/admin/customers' },
  { label: 'Settings', icon: Settings, to: '/admin/settings' },
]

export default function AdminShell({ activePage, title, children }) {
  const navigate = useNavigate()
  const [name, setName] = useState(() => localStorage.getItem('adminName') || 'Loura Admin')

  useEffect(() => {
    if (!localStorage.getItem('adminToken')) navigate('/admin/login', { replace: true })
  }, [navigate])

  useEffect(() => {
    const updateName = () => setName(localStorage.getItem('adminName') || 'Loura Admin')
    window.addEventListener('adminProfileUpdated', updateName)
    window.addEventListener('storage', updateName)
    return () => {
      window.removeEventListener('adminProfileUpdated', updateName)
      window.removeEventListener('storage', updateName)
    }
  }, [])

  function logout() {
    localStorage.removeItem('adminToken')
    localStorage.removeItem('adminName')
    navigate('/admin/login', { replace: true })
  }

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <Link className="admin-brand" to="/admin/products">
          <span className="admin-brand-mark">L</span><span>Loura Admin</span>
        </Link>
        <nav aria-label="Admin navigation">
          {navigation.map(({ label, icon: Icon, to }) => to ? (
            <NavLink key={label} to={to} className={({ isActive }) => isActive ? 'selected' : ''}>
              <Icon size={16} />{label}
            </NavLink>
          ) : (
            <a key={label} className="disabled" aria-disabled="true" tabIndex={-1}>
              <Icon size={16} />{label}
            </a>
          ))}
        </nav>
        <button className="admin-sidebar-user" onClick={logout} type="button">
          <span className="admin-avatar dark">{name.slice(0, 1).toUpperCase()}</span>
          <span><strong>{name}</strong><small>Operations · Sign out</small></span>
          <LogOut size={15} />
        </button>
      </aside>
      <main className="admin-main">
        <header className="admin-topbar">
          <span>{title}</span>
          <div><button aria-label="Notifications" type="button"><Bell size={17} /></button><i /><span className="admin-avatar dark">{name.slice(0, 1).toUpperCase()}</span></div>
        </header>
        {children}
      </main>
    </div>
  )
}
