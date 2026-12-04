const API = 'http://127.0.0.1:8000/api'

export async function apiRequest(path, options = {}) {
  const token = localStorage.getItem('customerToken')

  const headers = {
    ...(options.body instanceof FormData
      ? {}
      : { 'Content-Type': 'application/json' }),
    ...options.headers,
  }

 if (token && options.auth !== false) {
  headers.Authorization = `Bearer ${token}`
}

  const response = await fetch(`${API}${path}`, {
    ...options,
    headers,
  })

  const data = await response.json().catch(() => ({}))

  if (!response.ok) {
    const message =
      data.detail ||
      data.error ||
      data.message ||
      Object.values(data).flat(Infinity).find(
        (value) => typeof value === 'string'
      ) ||
      'Something went wrong'

    throw new Error(message)
  }

  return data
}

export default API