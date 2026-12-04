const API = 'http://127.0.0.1:8000/api'

function errorMessage(data, fallback) {
  if (typeof data === 'string') return data
  if (data?.detail || data?.error || data?.message) return data.detail || data.error || data.message
  if (data && typeof data === 'object') {
    const first = Object.values(data).flat(Infinity).find((value) => typeof value === 'string')
    if (first) return first
  }
  return fallback
}

export async function adminApi(path, options = {}) {
  const token = localStorage.getItem('adminToken')
  if (!token) {
    window.location.assign('/admin/login')
    throw new Error('Admin sign-in required.')
  }

  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...options.headers,
    },
  })

  const data = await response.json().catch(() => ({}))


if (response.status === 401 || response.status === 403) {
  console.error('ADMIN API ERROR:', response.status, data)

  // Remove invalid or expired admin token
  localStorage.removeItem('adminToken')

  // Redirect to admin login
  window.location.assign('/admin/login')

  throw new Error(
    errorMessage(data, `Request failed: ${response.status}`)
  )
}
  if (!response.ok) throw new Error(errorMessage(data, 'The request could not be completed.'))
  return data
}

export function imageUrl(image) {
  if (!image) return ''
  const value = typeof image === 'string' ? image : image.image || image.url || ''
  return value.startsWith('http') ? value : `http://127.0.0.1:8000${value.startsWith('/') ? '' : '/'}${value}`
}
