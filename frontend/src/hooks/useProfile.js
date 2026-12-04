import { useEffect, useState } from 'react'

const API = 'http://127.0.0.1:8000'

function announceAuthChange() {
  window.dispatchEvent(new Event('authChanged'))
}

export { announceAuthChange }

export function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (parts.length > 1) return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
  return (parts[0] || '').slice(0, 2).toUpperCase()
}

export default function useProfile() {
  const [profile, setProfile] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    const refresh = () => setRefreshKey((current) => current + 1)
    window.addEventListener('authChanged', refresh)
    window.addEventListener('profileUpdated', refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener('authChanged', refresh)
      window.removeEventListener('profileUpdated', refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [])

  useEffect(() => {
    const token = localStorage.getItem('token')
    if (!token) {
      setProfile(null)
      return undefined
    }

    const controller = new AbortController()
    let active = true

    fetch(`${API}/api/accounts/profile/`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          if (response.status === 401 || response.status === 403) {
            if (localStorage.getItem('token') === token) {
              localStorage.removeItem('token')
              if (active) setProfile(null)
              announceAuthChange()
            }
          }
          return null
        }
        return response.json()
      })
      .then((data) => {
        if (active && data) setProfile(data.user || data.profile || data)
      })
      .catch((error) => {
        if (error.name !== 'AbortError') {
          console.error('Profile fetch error:', error)
        }
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [refreshKey])

  const imageValue = profile?.profile_image || profile?.profileImage || profile?.avatar
  const imagePath = typeof imageValue === 'object'
    ? imageValue?.url || imageValue?.image || imageValue?.image_url
    : imageValue
  const profileImage = typeof imagePath === 'string' && imagePath
    ? imagePath.startsWith('http')
      ? imagePath
      : `${API}${imagePath.startsWith('/') ? '' : '/'}${imagePath}`
    : ''
  const displayName = profile?.full_name || profile?.name || profile?.username || ''
  const initial = getInitials(displayName)

  return { profile, profileImage, initial, displayName }
}
