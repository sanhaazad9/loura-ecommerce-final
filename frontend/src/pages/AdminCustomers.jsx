import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Search,
  ChevronLeft,
  ChevronRight,
  X,
  ShieldAlert,
} from 'lucide-react'

import './Admin.css'
import AdminShell from './AdminShell'
import { adminApi } from './adminApi'

const API = '/accounts'

export default function AdminCustomers() {
  const navigate = useNavigate()

  const [customers, setCustomers] = useState([])
  const [counts, setCounts] = useState({
    all: 0,
    active: 0,
    blocked: 0,
  })

  const [statusFilter, setStatusFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pageCount, setPageCount] = useState(1)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [selectedCustomer, setSelectedCustomer] = useState(null)
  const [statusChangeCustomer, setStatusChangeCustomer] = useState(null)
  const [statusChangeLoading, setStatusChangeLoading] = useState(false)

  // LOAD CUSTOMERS
  const load = useCallback(async () => {
    const token = localStorage.getItem('adminToken')

    if (!token) {
      navigate('/admin/login')
      return
    }

    setLoading(true)
    setError('')

    try {
      const query = new URLSearchParams({
        page: String(page),
        status: statusFilter,
        search,
      })

      const data = await adminApi(`${API}/admin/customers/?${query}`)
      const payload = data.results && !Array.isArray(data.results) ? data.results : {}
      setCustomers(payload.results || (Array.isArray(data.results) ? data.results : []))
      setCounts(payload.counts || { all: data.count || 0, active: data.count || 0, blocked: 0 })
      setPageCount(Math.max(1, Math.ceil((data.count || 0) / 8)))
    } catch (err) {
      setError(err.message || 'Server connection failed.')
    } finally {
      setLoading(false)
    }
  }, [page, statusFilter, search, navigate])

  useEffect(() => {
    load()
  }, [load])

  // BLOCK / UNBLOCK CUSTOMER
  async function setBlocked(customer) {
    const blocked = customer.status !== 'Blocked'

    try {
      await adminApi(`${API}/admin/customers/${customer.id}/block/`, {
        method: 'POST',
        body: JSON.stringify({ blocked }),
      })

      await load()

      return true
    } catch (err) {
      setError(err.message)
      return false
    }
  }

  // CONFIRM STATUS CHANGE
  async function confirmStatusChange() {
    if (!statusChangeCustomer) return

    setStatusChangeLoading(true)

    const updated = await setBlocked(statusChangeCustomer)

    if (updated) {
      setStatusChangeCustomer(null)
    }

    setStatusChangeLoading(false)
  }

  return (
    <AdminShell activePage="Customers" title="Customers">
        <section className="admin-customers-card">

          {/* STATUS DROPDOWN + SEARCH */}
          <div className="admin-table-tools">

            <select
              className="customer-sort"
              value={statusFilter}
              onChange={event => {
                setStatusFilter(event.target.value)
                setPage(1)
              }}
              aria-label="Filter customers by status"
            >
              <option value="all">
                All ({counts.all})
              </option>

              <option value="active">
                Active ({counts.active})
              </option>

              <option value="blocked">
                Blocked ({counts.blocked})
              </option>
            </select>

            {/* SEARCH */}
            <div className="admin-searchbox">

              <Search size={16} />

              <input
                id="customer-search"
                placeholder="Search by name, email or mobile"
                value={search}
                onChange={event => {
                  setSearch(event.target.value)
                  setPage(1)
                }}
              />

              {search && (
                <button
                  aria-label="Clear search"
                  onClick={() => setSearch('')}
                >
                  <X size={15} />
                </button>
              )}

            </div>

          </div>

          {/* ERROR */}
          {error && (
            <p
              className="admin-error admin-inline-error"
              role="alert"
            >
              {error}
            </p>
          )}

          {/* CUSTOMER TABLE */}
          <div className="admin-table-wrap">

            <table className="admin-customer-table">

              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Email</th>
                  <th>Mobile</th>
                  <th>Orders</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>

                {loading ? (
                  <tr>
                    <td colSpan="6" className="admin-empty">
                      Loading customers…
                    </td>
                  </tr>
                ) : customers.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="admin-empty">
                      No customers found.
                    </td>
                  </tr>
                ) : (
                  customers.map(customer => (
                    <tr key={customer.id}>

                      {/* CUSTOMER */}
                      <td>
                        <div className="admin-customer-name">

                          <span className="admin-avatar">
                            {customer.name?.charAt(0)?.toUpperCase() || 'C'}
                          </span>

                          <strong>{customer.name}</strong>

                        </div>
                      </td>

                      {/* EMAIL */}
                      <td>{customer.email}</td>

                      {/* MOBILE */}
                      <td>{customer.mobile || '—'}</td>

                      {/* ORDERS */}
                      <td>{customer.orders}</td>

                      {/* STATUS */}
                      <td>
                        <span
                          className={`admin-status ${customer.status.toLowerCase()}`}
                        >
                          <i />
                          {customer.status}
                        </span>
                      </td>

                      {/* ACTIONS */}
                      <td>
                        <div className="admin-row-actions">

                          <button
                            onClick={() => setSelectedCustomer(customer)}
                          >
                            View
                          </button>

                          <button
                            className={
                              customer.status === 'Blocked'
                                ? 'unblock'
                                : 'block'
                            }
                            onClick={() =>
                              setStatusChangeCustomer(customer)
                            }
                          >
                            {customer.status === 'Blocked'
                              ? 'Unblock'
                              : 'Block'}
                          </button>

                        </div>
                      </td>

                    </tr>
                  ))
                )}

              </tbody>

            </table>

          </div>

          {/* PAGINATION */}
          <footer className="admin-table-footer">

            <span>
              Showing{' '}
              {customers.length
                ? (page - 1) * 8 + 1
                : 0}
              –
              {(page - 1) * 8 + customers.length}
              {' '}of{' '}
              {counts[statusFilter]}
            </span>

            <div>

              <button
                disabled={page <= 1 || loading}
                onClick={() => setPage(p => p - 1)}
              >
                <ChevronLeft size={15} />
                Previous
              </button>

              <button
                disabled={page >= pageCount || loading}
                onClick={() => setPage(p => p + 1)}
              >
                Next
                <ChevronRight size={15} />
              </button>

            </div>

          </footer>

        </section>

      {/* CUSTOMER VIEW MODAL */}
      {selectedCustomer && (
        <div
          className="admin-modal-backdrop"
          role="presentation"
          onClick={event => {
            if (event.target === event.currentTarget) {
              setSelectedCustomer(null)
            }
          }}
        >

          <section
            className="admin-customer-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="customer-detail-title"
          >

            <button
              className="admin-modal-close"
              onClick={() => setSelectedCustomer(null)}
              aria-label="Close"
            >
              ×
            </button>

            <span className="admin-avatar large">
              {selectedCustomer.name?.charAt(0)?.toUpperCase() || 'C'}
            </span>

            <h2 id="customer-detail-title">
              {selectedCustomer.name}
            </h2>

            <p className="admin-modal-caption">
              Customer account
            </p>

            <dl>

              <div>
                <dt>Email</dt>
                <dd>{selectedCustomer.email}</dd>
              </div>

              <div>
                <dt>Mobile</dt>
                <dd>{selectedCustomer.mobile || 'Not provided'}</dd>
              </div>

              <div>
                <dt>Orders</dt>
                <dd>{selectedCustomer.orders}</dd>
              </div>

              <div>
                <dt>Joined</dt>
                <dd>
                  {new Date(
                    selectedCustomer.created_at
                  ).toLocaleDateString()}
                </dd>
              </div>

              <div>
                <dt>Status</dt>
                <dd>
                  <span
                    className={`admin-status ${selectedCustomer.status.toLowerCase()}`}
                  >
                    <i />
                    {selectedCustomer.status}
                  </span>
                </dd>
              </div>

            </dl>

            <button
              className="admin-modal-action"
              onClick={() => {
                setSelectedCustomer(null)
                setStatusChangeCustomer(selectedCustomer)
              }}
            >
              {selectedCustomer.status === 'Blocked'
                ? 'Unblock customer'
                : 'Block customer'}
            </button>

          </section>

        </div>
      )}

      {/* BLOCK / UNBLOCK CONFIRMATION */}
      {statusChangeCustomer && (
        <div
          className="admin-modal-backdrop"
          role="presentation"
          onClick={event => {
            if (
              event.target === event.currentTarget &&
              !statusChangeLoading
            ) {
              setStatusChangeCustomer(null)
            }
          }}
        >

          <section
            className="admin-status-confirm"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="admin-status-confirm-title"
            aria-describedby="admin-status-confirm-description"
          >

            <span className="admin-confirm-icon">
              <ShieldAlert size={21} />
            </span>

            <h2 id="admin-status-confirm-title">
              {statusChangeCustomer.status === 'Blocked'
                ? 'Unblock customer?'
                : 'Block customer?'}
            </h2>

            <p id="admin-status-confirm-description">
              {statusChangeCustomer.status === 'Blocked'
                ? `${statusChangeCustomer.name} will be able to sign in and use their account again.`
                : `${statusChangeCustomer.name} will no longer be able to sign in to their account.`}
            </p>

            <div className="admin-confirm-actions">

              <button
                className="admin-confirm-cancel"
                onClick={() => setStatusChangeCustomer(null)}
                disabled={statusChangeLoading}
              >
                Cancel
              </button>

              <button
                className={
                  statusChangeCustomer.status === 'Blocked'
                    ? 'admin-confirm-unblock'
                    : 'admin-confirm-block'
                }
                onClick={confirmStatusChange}
                disabled={statusChangeLoading}
              >
                {statusChangeLoading
                  ? 'Updating…'
                  : statusChangeCustomer.status === 'Blocked'
                    ? 'Unblock customer'
                    : 'Block customer'}
              </button>

            </div>

          </section>

        </div>
      )}

    </AdminShell>
  )
}
