import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, refreshSession, setAccessToken } from './api'
import type { AuthResponse, RegisterResponse, User } from './types'

interface LoginInput {
  identifier: string
  password: string
  rememberMe: boolean
}

interface RegisterInput {
  fullName: string
  email: string
  phone: string
  password: string
  confirmPassword: string
}

interface AuthContextValue {
  user: User | null
  loading: boolean
  login: (input: LoginInput) => Promise<AuthResponse>
  register: (input: RegisterInput) => Promise<RegisterResponse>
  verifyOtp: (identifier: string, channel: 'EMAIL' | 'SMS', code: string) => Promise<AuthResponse>
  logout: () => Promise<void>
  refreshMe: () => Promise<User | null>
  setUser: (u: User | null) => void
  can: (permission: string) => boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)
const SESSION_HINT = 'group2:session'

function markSession(active: boolean) {
  try {
    if (active) localStorage.setItem(SESSION_HINT, '1')
    else localStorage.removeItem(SESSION_HINT)
  } catch {
    // ignore storage failures
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    ;(async () => {
      // Only ask the server to rotate a refresh cookie when this browser had a session.
      // This avoids an expected 401/403 on every anonymous visit to the public site.
      let hint = false
      try {
        hint = localStorage.getItem(SESSION_HINT) === '1'
      } catch {
        hint = false
      }
      if (!hint) {
        setLoading(false)
        return
      }
      const session = await refreshSession()
      if (!active) return
      if (!session) markSession(false)
      setUser(session?.user ?? null)
      setLoading(false)
    })()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const onExpired = () => {
      markSession(false)
      setAccessToken(null)
      queryClient.clear()
      setUser(null)
    }
    window.addEventListener('group2:auth-expired', onExpired)
    return () => window.removeEventListener('group2:auth-expired', onExpired)
  }, [queryClient])

  const login = useCallback(async (input: LoginInput) => {
    const { data } = await api.post<AuthResponse>('/auth/login', input)
    queryClient.clear()
    setAccessToken(data.accessToken)
    setUser(data.user)
    markSession(true)
    return data
  }, [queryClient])

  const register = useCallback(async (input: RegisterInput) => {
    const { data } = await api.post<RegisterResponse>('/auth/register', input)
    return data
  }, [])

  const verifyOtp = useCallback(async (identifier: string, channel: 'EMAIL' | 'SMS', code: string) => {
    const { data } = await api.post<AuthResponse>('/auth/verify-otp', { identifier, channel, code })
    queryClient.clear()
    setAccessToken(data.accessToken)
    setUser(data.user)
    markSession(true)
    return data
  }, [queryClient])

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout')
    } catch {
      // Clear the local session even if the network call fails.
    }
    markSession(false)
    setAccessToken(null)
    queryClient.clear()
    setUser(null)
  }, [queryClient])

  const refreshMe = useCallback(async () => {
    try {
      const { data } = await api.get<User>('/auth/me')
      setUser(data)
      return data
    } catch {
      return null
    }
  }, [])

  const can = useCallback(
    (permission: string) => !!user && (user.roles.includes('SUPER_ADMIN') || user.permissions.includes(permission)),
    [user],
  )

  return (
    <AuthContext.Provider value={{ user, loading, login, register, verifyOtp, logout, refreshMe, setUser, can }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
