import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import type { AuthResponse } from './types'

let accessToken: string | null = null
const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '')
const apiOrigin = (apiBaseUrl.match(/^https?:\/\/[^/]+/) || [''])[0]

/** Turn a backend path such as /api/public/branding/logo/... into a full URL when the API lives on another origin. */
export function resolveAssetUrl(path: string | null | undefined): string {
  if (!path) return ''
  if (/^(https?:|data:|blob:)/i.test(path)) return path
  if (apiOrigin && path.startsWith('/api/')) return `${apiOrigin}${path}`
  return path
}

export function setAccessToken(token: string | null) {
  accessToken = token
}

export function getAccessToken() {
  return accessToken
}

export const api = axios.create({
  baseURL: apiBaseUrl,
  withCredentials: true,
  timeout: 40000,
})

api.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`
  }
  return config
})

type RetryConfig = InternalAxiosRequestConfig & { _retry?: boolean }
let refreshPromise: Promise<AuthResponse | null> | null = null

/** Rotates the httpOnly refresh cookie and stores the new short-lived access token in memory. */
export async function refreshSession(): Promise<AuthResponse | null> {
  if (!refreshPromise) {
    refreshPromise = axios
      .post<AuthResponse>(`${apiBaseUrl}/auth/refresh`, {}, { withCredentials: true, timeout: 15000 })
      .then((res) => {
        accessToken = res.data.accessToken
        return res.data
      })
      .catch(() => {
        accessToken = null
        return null
      })
      .finally(() => {
        refreshPromise = null
      })
  }
  return refreshPromise
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config as RetryConfig | undefined
    if (
      error.response?.status === 401 &&
      original &&
      !original._retry &&
      !(original.url || '').includes('/auth/')
    ) {
      original._retry = true
      const session = await refreshSession()
      if (session?.accessToken) {
        original.headers.Authorization = `Bearer ${session.accessToken}`
        return api(original)
      }
      window.dispatchEvent(new Event('group2:auth-expired'))
    }
    return Promise.reject(error)
  },
)

export interface ApiErrorInfo {
  message: string
  code?: string
  status?: number
  fieldErrors?: Record<string, string>
}

export function getApiError(error: unknown): ApiErrorInfo {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as
      | { message?: string; code?: string; fieldErrors?: Record<string, string> }
      | undefined
    if (!error.response) {
      return { message: 'We could not reach the server. Check your internet connection and try again.', code: 'NETWORK_ERROR' }
    }
    return {
      message: data?.message || 'Something went wrong. Please try again.',
      code: data?.code,
      status: error.response.status,
      fieldErrors: data?.fieldErrors,
    }
  }
  if (error instanceof Error) return { message: error.message }
  return { message: 'Something went wrong. Please try again.' }
}

/** Fetch a file through the authenticated API and trigger a browser download. */
export async function downloadFile(path: string, fallbackName: string) {
  const res = await api.get(path, { responseType: 'blob' })
  const disposition = res.headers['content-disposition'] as string | undefined
  const match = disposition?.match(/filename="?([^";]+)"?/i)
  const name = match?.[1] || fallbackName
  const url = URL.createObjectURL(res.data as Blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
