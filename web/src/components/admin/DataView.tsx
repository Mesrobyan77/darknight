import { useRef, type ReactNode } from 'react'

import { useI18n } from '../../lib/i18n'
import { IconSearch } from '../ui/Icons'

/**
 * Responsive data view.
 *
 * The same rows render as a real table from 1024px and as cards below it. This is not a
 * table squeezed onto a phone: the card layout is a separate presentation of the same
 * data, because an administrator checking an order on the shop floor is a real user.
 */

export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="table-toolbar">{children}</div>
}

/** The search field and its button: Enter works too, and an empty search leads back to the field. */
export function SearchInput({
  value,
  onChange,
  onSearch,
  placeholder,
}: {
  value: string
  onChange: (value: string) => void
  onSearch: (value: string) => void
  placeholder?: string
}) {
  const { isHy } = useI18n()
  const input = useRef<HTMLInputElement>(null)
  return (
    <form
      role="search"
      className="flex w-full items-center gap-2 sm:w-auto sm:min-w-[180px] sm:flex-1"
      onSubmit={(event) => {
        event.preventDefault()
        onSearch(value.trim())
        if (!value.trim()) input.current?.focus()
      }}
    >
      <label className="relative flex-1">
        <span className="sr-only">{isHy ? 'Որոնում' : 'Search'}</span>
        <IconSearch size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
        <input
          ref={input}
          className="input pl-9"
          value={value}
          maxLength={100}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder ?? (isHy ? 'Որոնել...' : 'Search...')}
          type="search"
        />
      </label>
      <button type="submit" className="btn btn--ghost btn--sm">
        {isHy ? 'Որոնել' : 'Search'}
      </button>
    </form>
  )
}

export function DataView({
  headers,
  rows,
  cards,
  empty,
}: {
  headers: string[]
  rows: ReactNode
  cards: ReactNode
  empty?: boolean
}) {
  const { isHy } = useI18n()

  if (empty) {
    return (
      <div className="table-wrap">
        <p className="meta py-12 text-center">{isHy ? 'Արդյունքներ չկան' : 'No results'}</p>
      </div>
    )
  }

  return (
    <div className="table-wrap">
      <div className="scroll-x">
        <table className="table">
          <thead>
            <tr>
              {headers.map((header) => (
                <th key={header}>{header}</th>
              ))}
            </tr>
          </thead>
          <tbody>{rows}</tbody>
        </table>
      </div>
      <div className="rows">{cards}</div>
    </div>
  )
}

export function Pager({
  page,
  totalPages,
  onChange,
}: {
  page: number
  totalPages: number
  onChange: (page: number) => void
}) {
  const { isHy } = useI18n()
  if (totalPages <= 1) return null

  return (
    <nav className="flex items-center justify-center gap-3 pt-4" aria-label="Pagination">
      <button
        type="button"
        className="btn btn--ghost btn--sm"
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
      >
        {isHy ? 'Նախորդ' : 'Previous'}
      </button>
      <span className="meta numeric">
        {page} / {totalPages}
      </span>
      <button
        type="button"
        className="btn btn--ghost btn--sm"
        onClick={() => onChange(page + 1)}
        disabled={page >= totalPages}
      >
        {isHy ? 'Հաջորդ' : 'Next'}
      </button>
    </nav>
  )
}
