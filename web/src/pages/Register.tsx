import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'

import { ApiError } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { useAuthStore } from '../store/auth'
import { Seo } from '../components/ui/Feedback'
import { IconAlert } from '../components/ui/Icons'

export default function Register() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { t, locale, isHy } = useI18n()
  const register = useAuthStore((s) => s.register)
  const user = useAuthStore((s) => s.user)

  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', phone: '', password: '' })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm((prev) => ({ ...prev, [key]: event.target.value }))

  const passwordHint = isHy
    ? 'Առնվազն 8 նիշ, տառ և թիվ։'
    : 'At least 8 characters, with a letter and a number.'

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await register({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim(),
        password: form.password,
        phone: form.phone.trim() || undefined,
      })
      await queryClient.invalidateQueries({ queryKey: ['cart'] })
      navigate('/account', { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('common.somethingWrong'))
    } finally {
      setBusy(false)
    }
  }

  if (user && !busy) return <Navigate to="/account" replace />

  return (
    <div className="shell">
      <Seo title={t('auth.register')} noindex path="/register" />

      <form className="auth" onSubmit={submit} noValidate>
        <h1 className="auth__title" lang={locale}>
          {t('auth.register')}
        </h1>

        {error && (
          <p className="notice notice--error" role="alert">
            <IconAlert size={16} />
            {error}
          </p>
        )}

        <div className="field-grid field-grid--2">
          <label className="field">
            <span className="field__label">{t('auth.firstName')}</span>
            <input className="input" autoComplete="given-name" required value={form.firstName} onChange={set('firstName')} />
          </label>
          <label className="field">
            <span className="field__label">{t('auth.lastName')}</span>
            <input className="input" autoComplete="family-name" required value={form.lastName} onChange={set('lastName')} />
          </label>
        </div>

        <label className="field">
          <span className="field__label">{t('auth.email')}</span>
          <input
            className="input"
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            value={form.email}
            onChange={set('email')}
          />
        </label>

        <label className="field">
          <span className="field__label">
            {t('auth.phone')} <span className="text-ink-muted">({t('common.optional')})</span>
          </span>
          <input
            className="input"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="077 12 34 56"
            value={form.phone}
            onChange={set('phone')}
          />
        </label>

        <label className="field">
          <span className="field__label">{t('auth.password')}</span>
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={form.password}
            onChange={set('password')}
          />
          <span className="field__hint">{passwordHint}</span>
        </label>

        <button type="submit" className="btn btn--primary btn--lg btn--block" data-busy={busy} disabled={busy}>
          {t('auth.submitRegister')}
        </button>

        <p className="meta text-center">
          {t('auth.hasAccount')}{' '}
          <Link to="/login" className="link">
            {t('auth.login')}
          </Link>
        </p>
      </form>
    </div>
  )
}
