import { create } from 'zustand'

export interface ConfirmOptions {
  title: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
  /** Styles the confirm button as destructive. */
  danger?: boolean
}

interface ConfirmState {
  open: (ConfirmOptions & { resolve: (ok: boolean) => void }) | null
}

export const useConfirmStore = create<ConfirmState>(() => ({ open: null }))

/** In-page replacement for window.confirm: resolves true on confirm, false on cancel/Esc. */
export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    // A second request while one is open cancels the first rather than stacking.
    useConfirmStore.getState().open?.resolve(false)
    useConfirmStore.setState({ open: { ...options, resolve } })
  })
}
