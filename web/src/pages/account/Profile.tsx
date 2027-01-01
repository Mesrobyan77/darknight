import { useEffect, useState } from 'react'
import { useMutation } from '@tanstack/react-query'

import { ApiError, api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { useAuthStore } from '../../store/auth'
import { useThemeStore } from '../../store/theme'
import { toast } from '../../store/toast'
import type { User } from '../../lib/types'
import { IconAlert } from '../../components/ui/Icons'
import { LocaleToggle, ThemeToggle } from '../../components/layout/Toggles'

export default function Profile() {
  const { t, isHy, setLocale } = useI18n()
  const user = useAuthStore((s) => s.user)
  const refreshUser = useAuthStore((s) => s.refreshUser)
  const logout = useAuthStore((s) => s.logout)
  const setThemePreference = useThemeStore((s) => s.setPreference)

  const [form, setForm] = useState({ firstName: '', lastName: '', phone: '' })
  const [passwords, setPasswords] = useState({ currentPassword: '', newPassword: '' })
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    setForm({ firstName: user.firstName, lastName: user.lastName, phone: user.phone ?? '' })
  }, [user])

  const save = useMutation({
    mutationFn: () =>
      api.patch<{ user: User }>('/auth/me', {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        phone: form.phone.trim() || undefined,
      }),
    onSuccess: async () => {
      await refreshUser()
      setError(null)
      toast.success(isHy ? 'Պահպանված է' : 'Saved')
    },
    onError: (err) => toast.error(err instanceof ApiError ? err.message : t('common.somethingWrong')),
  })

  const changePassword = useMutation({
    mutationFn: () => api.post('/auth/change-password', passwords),
    onSuccess: () => {
      setPasswords({ currentPassword: '', newPassword: '' })
      // The server ends every session on a password change. Signing out here, without
      // loading the page anew, leaves the message on the screen; the account page then
      // sends the customer to sign in.
      toast.success(isHy ? 'Գաղտնաբառը փոխվեց։ Մուտք գործիր կրկին։' : 'Password changed. Please sign in again.')
      void logout()
    },
    onError: (err) => setError(err instanceof ApiError ? err.message : t('common.somethingWrong')),
  })

  /** Preferences are stored on the account so they follow the customer across devices. */
  const savePreference = useMutation({
    mutationFn: (preferences: { theme?: 'system' | 'light' | 'dark'; language?: 'hy' | 'en' }) =>
      api.patch<{ user: User }>('/auth/me', { preferences }),
  })

  if (!user) return null

  return (
    <div className="grid max-w-xl gap-8">
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          save.mutate()
        }}
      >
        <h2 className="panel-title">{t('account.profile')}</h2>

        <div className="field-grid field-grid--2">
          <label className="field">
            <span className="field__label">{t('auth.firstName')}</span>
            <input
              className="input"
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
              autoComplete="given-name"
            />
          </label>
          <label className="field">
            <span className="field__label">{t('auth.lastName')}</span>
            <input
              className="input"
              value={form.lastName}
              onChange={(e) => setForm({ ...form, lastName: e.target.value })}
              autoComplete="family-name"
            />
          </label>
        </div>

        <label className="field">
          <span className="field__label">{t('auth.phone')}</span>
          <input
            className="input"
            type="tel"
            inputMode="tel"
            placeholder="077 12 34 56"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            autoComplete="tel"
          />
        </label>

        <label className="field">
          <span className="field__label">{t('auth.email')}</span>
          <input className="input" value={user.email} disabled />
          <span className="field__hint">
            {isHy ? 'Էլ. փոստը փոխելու համար գրիր մեզ։' : 'Contact us to change your email address.'}
          </span>
        </label>

        <button type="submit" className="btn btn--primary" data-busy={save.isPending} disabled={save.isPending}>
          {t('common.save')}
        </button>
      </form>

      <section className="grid gap-4 border-t border-line pt-6">
        <h2 className="panel-title">{isHy ? 'Նախապատվություններ' : 'Preferences'}</h2>
        <div className="flex flex-wrap items-center gap-4">
          <div className="grid gap-2">
            <span className="field__label">{t('nav.theme')}</span>
            <div onClick={() => savePreference.mutate({ theme: useThemeStore.getState().preference })}>
              <ThemeToggle />
            </div>
          </div>
          <div className="grid gap-2">
            <span className="field__label">{t('nav.language')}</span>
            <div onClick={() => savePreference.mutate({ language: user.preferences.language })}>
              <LocaleToggle />
            </div>
          </div>
        </div>
        <p className="field__hint">
          {isHy
            ? 'Թեման փոխում է միայն կայքի տեսքը։ Դիզայնի և հագուստի գույները չեն փոխվում։'
            : 'The theme only changes the interface. Garment and artwork colours never change with it.'}
        </p>
      </section>

      <form
        className="grid gap-4 border-t border-line pt-6"
        onSubmit={(event) => {
          event.preventDefault()
          setError(null)
          changePassword.mutate()
        }}
      >
        <h2 className="panel-title">{isHy ? 'Գաղտնաբառ' : 'Password'}</h2>

        {error && (
          <p className="notice notice--error" role="alert">
            <IconAlert size={15} />
            {error}
          </p>
        )}

        <label className="field">
          <span className="field__label">{isHy ? 'Ընթացիկ գաղտնաբառ' : 'Current password'}</span>
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            value={passwords.currentPassword}
            onChange={(e) => setPasswords({ ...passwords, currentPassword: e.target.value })}
          />
        </label>

        <label className="field">
          <span className="field__label">{isHy ? 'Նոր գաղտնաբառ' : 'New password'}</span>
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={passwords.newPassword}
            onChange={(e) => setPasswords({ ...passwords, newPassword: e.target.value })}
          />
          <span className="field__hint">
            {isHy ? 'Առնվազն 8 նիշ, տառ և թիվ։' : 'At least 8 characters, with a letter and a number.'}
          </span>
        </label>

        <button
          type="submit"
          className="btn btn--ghost"
          data-busy={changePassword.isPending}
          disabled={changePassword.isPending || !passwords.currentPassword || !passwords.newPassword}
        >
          {isHy ? 'Փոխել գաղտնաբառը' : 'Change password'}
        </button>
      </form>
    </div>
  )
}

export { }
