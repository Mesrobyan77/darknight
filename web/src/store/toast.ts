import { create } from 'zustand'

export type ToastKind = 'info' | 'success' | 'error'

export interface Toast {
  id: number
  kind: ToastKind
  message: string
  /** Optional inline retry, used when an operation can be attempted again. */
  action?: { label: string; run: () => void }
}

interface ToastState {
  toasts: Toast[]
  push: (message: string, kind?: ToastKind, action?: Toast['action']) => number
  dismiss: (id: number) => void
}

let nextId = 1

export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],

  push: (message, kind = 'info', action) => {
    const id = nextId++
    set({ toasts: [...get().toasts, { id, kind, message, action }] })

    // Errors stay longer, and anything with an action stays until it is used or dismissed.
    if (!action) {
      const ttl = kind === 'error' ? 7000 : 4000
      window.setTimeout(() => get().dismiss(id), ttl)
    }
    return id
  },

  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}))

export const toast = {
  info: (message: string) => useToastStore.getState().push(message, 'info'),
  success: (message: string) => useToastStore.getState().push(message, 'success'),
  error: (message: string, action?: Toast['action']) => useToastStore.getState().push(message, 'error', action),
}
