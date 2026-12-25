import { useI18n } from '../../lib/i18n'
import { useThemeStore, type ThemePreference } from '../../store/theme'
import { IconMoon, IconSun, IconSystem } from '../ui/Icons'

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
