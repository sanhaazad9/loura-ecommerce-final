
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  BadgeCheck,
  Camera,
  ChevronRight,
  LockKeyhole,
  MapPin,
} from 'lucide-react'

import AccountSidebar from './components/AccountSidebar'
import Navbar from './components/Navbar'
import SiteFooter from './components/SiteFooter'
import useProfile, {
  announceAuthChange,
  getInitials,
} from '../hooks/useProfile'

import './Profile.css'

const API = 'http://127.0.0.1:8000'

function getProfileImageUrl(image) {
  if (!image) return ''

  const imagePath =
    typeof image === 'object'
      ? image.url || image.image || image.image_url
      : image

  if (!imagePath || typeof imagePath !== 'string') return ''

  if (imagePath.startsWith('http')) return imagePath

  return `${API}/${imagePath.replace(/^\/+/, '')}`
}

function Profile() {
  const navigate = useNavigate()
  const token = localStorage.getItem('token')
  const navbarProfile = useProfile()

  const [profile, setProfile] = useState({
    username: '',
    email: '',
    phone: '',
    profile_image: null,
  })

  const [image, setImage] = useState(null)
  const [imagePreview, setImagePreview] = useState('')
  const [imageError, setImageError] = useState(false)
  const [imageVersion, setImageVersion] = useState(Date.now())

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(false)

  // TOAST NOTIFICATION STATE
  const [toast, setToast] = useState({
    message: '',
    type: 'success',
  })

  // SHOW TOAST
  function showToast(message, type = 'success') {
    setToast({ message, type })
  }

  // AUTO HIDE TOAST AFTER 3 SECONDS
  useEffect(() => {
    if (!toast.message) return

    const timer = setTimeout(() => {
      setToast({
        message: '',
        type: 'success',
      })
    }, 3000)

    return () => clearTimeout(timer)
  }, [toast])

  // FETCH PROFILE
  useEffect(() => {
    if (!token) {
      navigate('/login?next=%2Fprofile', { replace: true })
      return
    }

    fetchProfile()
  }, [])

  // IMAGE PREVIEW
  useEffect(() => {
    if (!image) {
      setImagePreview('')
      return undefined
    }

    const objectUrl = URL.createObjectURL(image)

    setImagePreview(objectUrl)

    return () => URL.revokeObjectURL(objectUrl)
  }, [image])

  async function fetchProfile() {
    setLoading(true)
    setError('')

    try {
      const response = await fetch(
        `${API}/api/accounts/profile/`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      )

      const data = await response.json()

      if (!response.ok) {
        if (response.status === 401) {
          localStorage.removeItem('token')
          announceAuthChange()

          navigate('/login?next=%2Fprofile', {
            replace: true,
          })

          return
        }

        setError(
          data.error ||
          data.detail ||
          'Unable to load profile'
        )

        return
      }

      const userData =
        data.user ||
        data.profile ||
        data

      const profileImage =
        userData.profile_image ||
        userData.profileImage ||
        userData.avatar ||
        null

      setProfile({
        username: userData.username || '',
        email: userData.email || '',
        phone: userData.phone || '',
        profile_image: profileImage,
      })

      setImageError(false)
    } catch (err) {
      console.error('Profile loading error:', err)
      setError('Server connection failed')
    } finally {
      setLoading(false)
    }
  }

  // HANDLE INPUT CHANGES
  function handleChange(event) {
    setProfile((current) => ({
      ...current,
      [event.target.name]: event.target.value,
    }))
  }

  // HANDLE PROFILE IMAGE
  function handleImageChange(event) {
    const selectedImage =
      event.target.files?.[0] || null

    if (selectedImage) {
      setImage(selectedImage)
      setImageError(false)
    }
  }

  // UPDATE PROFILE
  async function handleSubmit(event) {
    event.preventDefault()

    setError('')
    setSuccess('')
    setSaving(true)

    const hadImage = Boolean(image)

    const formData = new FormData()

    formData.append('username', profile.username)
    formData.append('phone', profile.phone)

    if (image) {
      formData.append('profile_image', image)
    }

    try {
      const response = await fetch(
        `${API}/api/accounts/profile/`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        }
      )

      const data = await response.json()

      if (!response.ok) {
        const errorMessage =
          data.detail ||
          data.error ||
          'Profile update failed.'

        setError(errorMessage)
        showToast(errorMessage, 'error')

        return
      }

      const updatedUser =
        data.user ||
        data.profile ||
        data

      const newImage =
        updatedUser.profile_image ||
        updatedUser.profileImage ||
        updatedUser.avatar

      if (newImage) {
        setProfile((prev) => ({
          ...prev,
          username:
            updatedUser.username ||
            prev.username,
          phone:
            updatedUser.phone ||
            prev.phone,
          profile_image: newImage,
        }))
      } else {
        await fetchProfile()
      }

      setImage(null)
      setImagePreview('')
      setImageError(false)
      setImageVersion(Date.now())

      window.dispatchEvent(
        new Event('profileUpdated')
      )

      const successMessage = hadImage
        ? 'Profile and photo updated successfully!'
        : 'Profile updated successfully!'

      showToast(
        data.message || successMessage,
        'success'
      )

      setEditing(false)
    } catch (err) {
      console.error('Profile update error:', err)

      setError('Server connection failed')

      showToast(
        'Server connection failed.',
        'error'
      )
    } finally {
      setSaving(false)
    }
  }

  // CANCEL EDITING
  function cancelEditing() {
    setImage(null)
    setImagePreview('')
    setImageError(false)
    setError('')
    setSuccess('')
    setEditing(false)

    fetchProfile()
  }

  // PROFILE IMAGE URL
  const imageUrl = getProfileImageUrl(
    profile.profile_image
  )

  const savedAvatar =
    imagePreview ||
    (imageUrl
      ? `${imageUrl}?v=${imageVersion}`
      : '')

  const initial =
    getInitials(profile.username) || 'L'

  return (
    <div className="profile-page">

      {/* NAVBAR */}
      <Navbar
        isLoggedIn={Boolean(token)}
        profileImage={navbarProfile.profileImage}
        initial={navbarProfile.initial}
      />

      {/* TOAST NOTIFICATION */}
      {toast.message && (
        <div
          className={`loura-toast ${toast.type}`}
          role="status"
          aria-live="polite"
        >
          <span className="loura-toast-icon">
            {toast.type === 'success' ? '✓' : '!'}
          </span>

          <span>{toast.message}</span>

          <button
            type="button"
            onClick={() =>
              setToast({
                message: '',
                type: 'success',
              })
            }
            aria-label="Close notification"
          >
            ×
          </button>
        </div>
      )}

      <main className="profile-main">

        {/* PAGE TITLE */}
        <div className="profile-title-row">
          <div>
            <span className="profile-gold-dot" />

            <h1>Profile.</h1>

            <p>
              Manage your personal information and account preferences.
            </p>
          </div>

          <span className="profile-secure-badge">
            <BadgeCheck size={14} />
            SECURE CUSTOMER ACCOUNT
          </span>
        </div>

        <div className="profile-layout">

          {/* ACCOUNT SIDEBAR */}
          <AccountSidebar
            activePage="profile"
            name={profile.username || 'Your account'}
            avatar={
              savedAvatar && !imageError
                ? savedAvatar
                : ''
            }
          />

          <section className="profile-details">

            {/* PROFILE SUMMARY */}
            <div className="profile-summary-card">

              <span className="profile-avatar large">
                {savedAvatar && !imageError ? (
                  <img
                    src={savedAvatar}
                    alt="Profile"
                    onError={() => setImageError(true)}
                  />
                ) : (
                  initial
                )}
              </span>

              <div className="profile-summary-copy">
                <h2>
                  {profile.username ||
                    (loading
                      ? 'Loading profile…'
                      : 'Your profile')}
                </h2>

                <p>
                  {profile.email || 'Your email address'}
                </p>
              </div>

              {/* CHANGE PROFILE PHOTO */}
              {editing && (
                <label
                  className="profile-edit-photo"
                  title="Change profile photo"
                >
                  <Camera size={14} />

                  <span>Change photo</span>

                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageChange}
                  />
                </label>
              )}

            </div>

            {/* PERSONAL INFORMATION */}
            <section className="profile-information-card">

              <div className="profile-card-heading">
                <div>
                  <h2>Personal Information</h2>

                  <p>
                    Update your name and contact details.
                  </p>
                </div>

                <BadgeCheck size={17} />
              </div>

              <form onSubmit={handleSubmit}>

                <div className="profile-fields-grid">

                  {/* FULL NAME */}
                  <label>
                    FULL NAME

                    <input
                      type="text"
                      name="username"
                      value={profile.username}
                      onChange={handleChange}
                      placeholder="Your full name"
                      required
                      readOnly={!editing}
                    />
                  </label>

                  {/* EMAIL */}
                  <label>
                    EMAIL ADDRESS

                    <span className="profile-field-status">
                      VERIFIED ACCOUNT
                    </span>

                    <input
                      type="email"
                      value={profile.email}
                      readOnly
                    />

                    <a
                      className="profile-change-email-button"
                      href="/change-email"
                    >
                      Change email <ArrowRight size={12} />
                    </a>
                  </label>

                  {/* PHONE */}
                  <label>
                    CONTACT NUMBER

                    <input
                      type="tel"
                      name="phone"
                      value={profile.phone}
                      onChange={handleChange}
                      placeholder="Add a phone number"
                      readOnly={!editing}
                    />
                  </label>

                  {/* SAVED ADDRESSES */}
                  <div className="profile-settings-tile">

                    <span className="profile-tile-icon">
                      <MapPin size={15} />
                    </span>

                    <div>
                      <strong>Saved addresses</strong>

                      <small>
                        Manage your delivery details.
                      </small>
                    </div>

                    <a
                      href="/addresses"
                      aria-label="Manage saved addresses"
                    >
                      <ChevronRight size={16} />
                    </a>

                  </div>

                </div>

                {/* INLINE ERROR */}
                {error && (
                  <p
                    className="profile-error"
                    role="alert"
                  >
                    {error}
                  </p>
                )}

                {/* INLINE SUCCESS */}
                {success && (
                  <p
                    className="profile-success"
                    role="status"
                  >
                    {success}
                  </p>
                )}

                {/* FORM FOOTER */}
                <div className="profile-form-footer">

                  <span>
                    Profile details are securely stored with Loura.
                  </span>

                  <div className="profile-form-actions">

                    {editing ? (
                      <>
                        <button
                          type="button"
                          className="profile-cancel-button"
                          onClick={cancelEditing}
                          disabled={saving}
                        >
                          Cancel
                        </button>

                        <button
                          type="submit"
                          disabled={saving || loading}
                        >
                          {saving
                            ? 'Saving…'
                            : 'Save Profile'}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setError('')
                          setSuccess('')
                          setEditing(true)
                        }}
                        disabled={loading}
                      >
                        Edit Profile
                      </button>
                    )}

                  </div>

                </div>

              </form>
            </section>

            {/* SECURITY CARD */}
            <section className="profile-security-card">

              <span className="profile-tile-icon">
                <LockKeyhole size={16} />
              </span>

              <div>
                <strong>
                  Keep your account secure
                </strong>

                <p>
                  Use a unique password and keep your contact details current.
                </p>
              </div>

              <a href="/change-password">
                Password settings <ArrowRight size={13} />
              </a>

            </section>

          </section>
        </div>
      </main>

      {/* FOOTER */}
      <SiteFooter />

    </div>
  )
}

export default Profile
