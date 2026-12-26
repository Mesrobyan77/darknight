import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useI18n } from '../../lib/i18n'
import { useThemeStore, type ThemePreference } from '../../store/theme'
import { IconChevronDown, IconMoon, IconSun, IconSystem } from '../ui/Icons'

const THEMES: Array<{ value: ThemePreference; label: string; hy: string; Icon: typeof IconSun }> = [
  { value: 'dark', label: 'Dark', hy: 'Մուգ', Icon: IconMoon },
  { value: 'light', label: 'Light', hy: 'Բաց', Icon: IconSun },
  { value: 'system', label: 'System', hy: 'Ինչպես սարքում', Icon: IconSystem },
]

/**
 * Theme selector.
 *
 * Switching this changes interface surfaces only. Garment colour and artwork colour are
 * product and design data, so nothing here can alter what will be printed.
 */
export function ThemeToggle() {
  const preference = useThemeStore((s) => s.preference)
  const setPreference = useThemeStore((s) => s.setPreference)
  const { t, isHy } = useI18n()

  return (
    <div className="toggle-group" role="group" aria-label={t('nav.theme')}>
      {THEMES.map(({ value, label, hy, Icon }) => (
        <button
          key={value}
          type="button"
          onClick={() => setPreference(value)}
          aria-pressed={preference === value}
          aria-label={isHy ? hy : label}
          title={isHy ? hy : label}
        >
          <Icon size={15} />
        </button>
      ))}
    </div>
  )
}

export function LocaleToggle() {
  const { locale, setLocale, t } = useI18n()

  return (
    <div className="toggle-group" role="group" aria-label={t('nav.language')}>
      <button type="button" onClick={() => setLocale('hy')} aria-pressed={locale === 'hy'} lang="hy">
        Հայ
      </button>
      <button type="button" onClick={() => setLocale('en')} aria-pressed={locale === 'en'} lang="en">
        ENG
      </button>
    </div>
  )
}

interface Choice {
  value: string
  label: string
  lang?: string
  Icon?: typeof IconSun
}

/** A small list under its button. Arrows move in it; Escape, a choice or a press elsewhere closes it. */
function Dropdown({ name, value, choices, onPick, children }: { name: string; value: string; choices: Choice[]; onPick: (value: string) => void; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    root.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus()
    const away = (e: Event) => !root.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('pointerdown', away)
    document.addEventListener('focusin', away)
    return () => {
      document.removeEventListener('pointerdown', away)
      document.removeEventListener('focusin', away)
    }
  }, [open])

  const close = () => {
    setOpen(false)
    button.current?.focus()
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (!open) return
    if (e.key === 'Escape') return close()
    const items = [...root.current!.querySelectorAll<HTMLElement>('[role="menuitemradio"]')]
    const at = items.indexOf(document.activeElement as HTMLElement)
    const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[e.key]
    if (next === undefined) return
    e.preventDefault()
    items[(next + items.length) % items.length].focus()
  }

  return (
    <div className="dropdown" ref={root} onKeyDown={onKeyDown}>
      <button ref={button} type="button" className="dropdown__button" onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} aria-label={name + ': ' + choices.find((c) => c.value === value)?.label} title={name}>
        {children}
        <IconChevronDown size={14} />
      </button>
      {open && (
        <div className="dropdown__list" role="menu" aria-label={name}>
          {choices.map(({ value: v, label, lang, Icon }) => (
            <button
              key={v}
              type="button"
              role="menuitemradio"
              aria-checked={v === value}
              lang={lang}
              onClick={() => {
                onPick(v)
                close()
              }}
            >
              {Icon && <Icon size={18} />}
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function ThemeDropdown() {
  const preference = useThemeStore((s) => s.preference)
  const setPreference = useThemeStore((s) => s.setPreference)
  const { t, isHy } = useI18n()
  const { Icon } = THEMES.find((theme) => theme.value === preference)!
  return (
    <Dropdown name={t('nav.theme')} value={preference} onPick={(v) => setPreference(v as ThemePreference)} choices={THEMES.map(({ value, label, hy, Icon }) => ({ value, label: isHy ? hy : label, Icon }))}>
      <Icon size={20} />
    </Dropdown>
  )
}

export function LocaleDropdown() {
  const { locale, setLocale, t } = useI18n()
  return (
    <Dropdown
      name={t('nav.language')}
      value={locale}
      onPick={(v) => setLocale(v as 'hy' | 'en')}
      choices={[
        { value: 'hy', label: 'Հայերեն', lang: 'hy' },
        { value: 'en', label: 'English', lang: 'en' },
      ]}
    >
      {locale === 'hy' ? 'Հայ' : 'ENG'}
    </Dropdown>
  )
}
