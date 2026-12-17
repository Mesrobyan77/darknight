import { useEffect, useRef } from 'react'
import { useConfirmStore } from '../../store/confirm'
import { useI18n } from '../../lib/i18n'

/** Mount once. Renders the confirmation modal requested via confirmDialog(). */
export default function ConfirmHost() {
  const open = useConfirmStore((s) => s.open)
  const { isHy } = useI18n()
  const confirmRef = useRef<HTMLButtonElement>(null)

  const close = (ok: boolean) => {
    open?.resolve(ok)
    useConfirmStore.setState({ open: null })
  }

  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    confirmRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        open.resolve(false)
        useConfirmStore.setState({ open: null })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      previous?.focus?.()
    }
  }, [open])

  if (!open) return null
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close(false)} data-testid="confirm-backdrop">
      <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby={open.message ? 'confirm-msg' : undefined}>
        <h2 id="confirm-title" className="modal__title">{open.title}</h2>
        {open.message && <p id="confirm-msg" className="modal__text">{open.message}</p>}
        <div className="modal__actions">
          <button type="button" className="btn btn--ghost" onClick={() => close(false)}>
            {open.cancelLabel ?? (isHy ? 'Չեղարկել' : 'Cancel')}
          </button>
          <button type="button" ref={confirmRef} className={'btn ' + (open.danger ? 'btn--danger' : 'btn--primary')} onClick={() => close(true)} data-testid="confirm-ok">
            {open.confirmLabel ?? (isHy ? 'Հաստատել' : 'Confirm')}
          </button>
        </div>
      </div>
    </div>
  )
}
