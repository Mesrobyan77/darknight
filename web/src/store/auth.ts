import { create } from 'zustand'
import { api, setAccessToken, setUnauthorizedHandler } from '../lib/api'
import type { User } from '../lib/types'

interface SessionResponse {
  accessToken: string
  user: User
  permissions: string[]
}

interface AuthState {
  user: User | null
  permissions: string[]
  /** True until the initial session probe completes, so guards do not flash. */
  loading: boolean
  login: (email: string, password: string, admin?: boolean) => Promise<User>
  register: (input: { email: string; password: string; firstName: string; lastName: string; phone?: string }) => Promise<User>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
  bootstrap: () => Promise<void>
  can: (permission: string) => boolean
  isStaff: () => boolean
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  permissions: [],
  loading: true,

  login: async (email, password, admin = false) => {
    const path = admin ? '/auth/admin/login' : '/auth/login'
    const session = await api.post<SessionResponse>(path, { email, password })
    setAccessToken(session.accessToken)
    set({ user: session.user, permissions: session.permissions, loading: false })
    return session.user
  },

  register: async (input) => {
    const session = await api.post<SessionResponse>('/auth/register', input)
    setAccessToken(session.accessToken)
    set({ user: session.user, permissions: session.permissions, loading: false })
    return session.user
  },

  logout: async () => {
    try {
      await api.post('/auth/logout')
    } catch {
      // Offline or refused: this device still forgets the person and moves on.
    } finally {
      // Clear local state even if the network call failed, so the UI never claims the
      // user is still signed in.
      setAccessToken(null)
      set({ user: null, permissions: [] })
    }
  },

  refreshUser: async () => {
    const data = await api.get<{ user: User; permissions: string[] }>('/auth/me')
    set({ user: data.user, permissions: data.permissions })
  },

  /**
   * Restores a session on page load using the httpOnly refresh cookie. A failure here is
   * the normal "not signed in" path and is not surfaced as an error.
   */
  bootstrap: async () => {
    try {
      const refreshed = await api.refreshSession()
      if (refreshed) await get().refreshUser()
    } catch {
      setAccessToken(null)
      set({ user: null, permissions: [] })
    } finally {
      set({ loading: false })
    }
  },

  can: (permission) => get().permissions.includes(permission),
  isStaff: () => {
    const role = get().user?.role
    return role === 'ADMIN' || role === 'MANAGER'
  },
}))

/** Wired once at startup: a hard 401 anywhere drops local session state. */
setUnauthorizedHandler(() => {
  setAccessToken(null)
  useAuthStore.setState({ user: null, permissions: [] })
})
