import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Plus,
  MapPin,
  Trash2,
  Star,
  ArrowLeft,
} from 'lucide-react'

import AccountSidebar from './components/AccountSidebar'
import Navbar from './components/Navbar'
import SiteFooter from './components/SiteFooter'
import useProfile from '../hooks/useProfile'

import './CustomerAccount.css'

const API = 'http://127.0.0.1:8000/api/accounts'

const empty = {
  full_name: '',
  phone: '',
  address_line1: '',
  address_line2: '',
  city: '',
  state: '',
  postal_code: '',
  country: 'India',
  is_default: false,
}

export default function Addresses() {
  const navigate = useNavigate()

  const { profileImage, initial, profile } = useProfile()

  const token = localStorage.getItem('token')
  const isLoggedIn = Boolean(token)

  const [addresses, setAddresses] = useState([])
  const [form, setForm] = useState(empty)
  const [editing, setEditing] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [updatingDefault, setUpdatingDefault] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  // LOAD ADDRESSES
  const load = useCallback(async () => {
    if (!token) {
      navigate('/login', { replace: true })
      return
    }

    try {
      const response = await fetch(`${API}/addresses/`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      const data = await response.json()

      if (response.status === 403) {
        setError(data.error || data.detail || 'Access denied.')
        return
      }

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to load addresses.')
      }

      setAddresses(data)
      setError('')
    } catch (err) {
      setError(err.message || 'Unable to load addresses.')
    }
  }, [navigate, token])

  useEffect(() => {
    load()
  }, [load])

  // ADD / EDIT ADDRESS
  function startEdit(address = null) {
    setEditing(address?.id || null)
    setForm(address ? { ...address } : { ...empty })
    setShowForm(true)
    setError('')
  }

  // SAVE ADDRESS
  async function save(event) {
    event.preventDefault()

    setLoading(true)
    setError('')

    try {
      const response = await fetch(
        `${API}/addresses/${editing ? `${editing}/` : ''}`,
        {
          method: editing ? 'PATCH' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(form),
        },
      )

      const data = response.status === 204
        ? {}
        : await response.json()

      if (!response.ok) {
        throw new Error(
          Object.values(data).flat().join(' ') ||
          'Unable to save address.',
        )
      }

      setShowForm(false)
      setForm({ ...empty })
      setEditing(null)

      await load()
    } catch (err) {
      setError(err.message || 'Unable to save address.')
    } finally {
      setLoading(false)
    }
  }

  // DELETE ADDRESS
  async function remove(address) {
    if (!address) return

    setDeleting(true)
    setError('')

    try {
      const response = await fetch(
        `${API}/addresses/${address.id}/`,
        {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      )

      if (!response.ok) {
        throw new Error('Unable to delete address.')
      }

      setDeleteTarget(null)
      await load()
    } catch (err) {
      setError(err.message || 'Server connection failed.')
    } finally {
      setDeleting(false)
    }
  }

  // SET DEFAULT ADDRESS
  async function setDefault(address) {
    setUpdatingDefault(address.id)
    setError('')

    try {
      const response = await fetch(
        `${API}/addresses/${address.id}/`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            is_default: true,
          }),
        },
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.error || data.detail ||
          'Unable to set the default address.',
        )
      }

      setAddresses(current =>
        current.map(item => ({
          ...item,
          is_default: item.id === address.id,
        })),
      )
    } catch (err) {
      setError(err.message)
    } finally {
      setUpdatingDefault(null)
    }
  }

  return (
    <div className="profile-page">

      {/* SAME NAVBAR AS OTHER ACCOUNT PAGES */}
      <Navbar
        isLoggedIn={isLoggedIn}
        profileImage={profileImage}
        initial={initial}
      />

      <main className="account-section-main">

        {/* PAGE HEADING */}
        <div className="profile-title-row">
          <div>
            <span className="profile-gold-dot" />
            <h1>Saved Addresses</h1>
            <p>Manage delivery destinations for your orders.</p>
          </div>
        </div>

        {/* SAME SIDEBAR LAYOUT AS OTHER ACCOUNT PAGES */}
        <div className="profile-layout">

          <AccountSidebar
            activePage="addresses"
            name={profile?.username || 'Your account'}
            avatar={profileImage}
          />

          {/* ADDRESS CONTENT */}
          <section className="customer-account-content">

            <button
              className="customer-back"
              onClick={() => navigate('/profile')}
            >
              <ArrowLeft size={15} />
              Account
            </button>

            {/* ADDRESS HEADING */}
            <div className="customer-account-heading">

              <div>
                <span className="customer-eyebrow">
                  ADDRESS BOOK
                </span>

                <h1>Saved Addresses</h1>

                <p>
                  Manage delivery destinations for your orders.
                </p>
              </div>

              <button
                type="button"
                className="customer-gold-button"
                onClick={() => startEdit()}
              >
                <Plus size={16} />
                Add New Address
              </button>

            </div>

            {/* ERROR MESSAGE */}
            {error && (
              <p className="customer-error" role="alert">
                {error}
              </p>
            )}

            {/* ADDRESS FORM */}
            {showForm && (

              <form
                className="customer-address-form"
                onSubmit={save}
              >

                <div className="customer-form-heading">

                  <h2>
                    {editing ? 'Edit address' : 'New delivery address'}
                  </h2>

                  <button
                    type="button"
                    onClick={() => {
                      setShowForm(false)
                      setEditing(null)
                      setForm({ ...empty })
                      setError('')
                    }}
                  >
                    Cancel
                  </button>

                </div>

                <div className="customer-form-grid">

                  {[
                    ['full_name', 'Full name'],
                    ['phone', 'Phone'],
                    ['address_line1', 'Address line'],
                    ['address_line2', 'Apartment, suite (optional)'],
                    ['city', 'City'],
                    ['state', 'State'],
                    ['postal_code', 'Postal code'],
                    ['country', 'Country'],
                  ].map(([key, label]) => (

                    <label key={key}>
                      {label}

                      <input
                        required={key !== 'address_line2'}
                        value={form[key] || ''}
                        onChange={event =>
                          setForm({
                            ...form,
                            [key]: event.target.value,
                          })
                        }
                      />
                    </label>

                  ))}

                </div>

                <label className="customer-default-check">

                  <input
                    type="checkbox"
                    checked={form.is_default}
                    onChange={event =>
                      setForm({
                        ...form,
                        is_default: event.target.checked,
                      })
                    }
                  />

                  Set as default address

                </label>

                <button
                  type="submit"
                  className="customer-gold-button"
                  disabled={loading}
                >
                  {loading ? 'Saving…' : 'Save address'}
                </button>

              </form>
            )}

            {/* ADDRESS CARDS */}
            {addresses.length > 0 ? (

              <div className="customer-address-grid">

                {addresses.map(address => (

                  <article
                    className="customer-address-card"
                    key={address.id}
                  >

                    <div className="customer-address-card-top">

                      <span className="customer-address-icon">
                        <MapPin size={16} />
                      </span>

                      <div className="customer-address-tags">

                        {address.is_default && (
                          <span className="customer-default-tag">
                            <Star size={11} />
                            DEFAULT
                          </span>
                        )}

                        <span>DELIVERY ADDRESS</span>

                      </div>

                    </div>

                    <h2>{address.full_name}</h2>

                    <p>
                      {address.address_line1}
                      {address.address_line2 &&
                        `, ${address.address_line2}`}
                      <br />

                      {address.city}, {address.state}{' '}
                      {address.postal_code}

                      <br />

                      {address.country}
                    </p>

                    <div className="customer-address-phone">
                      {address.phone}
                    </div>

                    <footer>

                      {!address.is_default && (

                        <button
                          type="button"
                          className="customer-default-button"
                          onClick={() => setDefault(address)}
                          disabled={updatingDefault !== null}
                        >
                          <Star size={13} />

                          {updatingDefault === address.id
                            ? 'Setting…'
                            : 'Set as default'}
                        </button>

                      )}

                      <button
                        type="button"
                        onClick={() => startEdit(address)}
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        className="customer-delete-button"
                        onClick={() => setDeleteTarget(address)}
                      >
                        <Trash2 size={13} />
                        Delete
                      </button>

                    </footer>

                  </article>

                ))}

              </div>

            ) : (

              !showForm && (

                <div className="customer-address-empty">

                  <MapPin size={24} />

                  <h2>No saved addresses yet</h2>

                  <p>
                    Add your first address for smoother delivery.
                  </p>

                  <button
                    type="button"
                    className="customer-gold-button"
                    onClick={() => startEdit()}
                  >
                    <Plus size={15} />
                    Add an address
                  </button>

                </div>

              )

            )}

            {/* DELETE CONFIRMATION MODAL */}
            {deleteTarget && (

              <div
                className="address-modal-overlay"
                onClick={() => !deleting && setDeleteTarget(null)}
              >

                <div
                  className="address-delete-modal"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="delete-address-title"
                  onClick={event => event.stopPropagation()}
                >

                  <div className="address-delete-icon">
                    <Trash2 size={24} />
                  </div>

                  <h2 id="delete-address-title">
                    Delete Address?
                  </h2>

                  <p>
                    Are you sure you want to delete the address in{' '}
                    <strong>{deleteTarget.city}</strong>?
                    This action cannot be undone.
                  </p>

                  <div className="address-modal-actions">

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(null)}
                      disabled={deleting}
                    >
                      Cancel
                    </button>

                    <button
                      type="button"
                      className="address-confirm-delete"
                      onClick={() => remove(deleteTarget)}
                      disabled={deleting}
                    >
                      {deleting ? 'Deleting...' : 'Yes, Delete'}
                    </button>

                  </div>

                </div>

              </div>

            )}

          </section>

        </div>

      </main>

      {/* SAME FOOTER AS OTHER ACCOUNT PAGES */}
      <SiteFooter />

    </div>
  )
}