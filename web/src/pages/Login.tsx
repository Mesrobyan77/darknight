import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'

import { ApiError } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { useAuthStore } from '../store/auth'
import { Seo } from '../components/ui/Feedback'
import { IconAlert } from '../components/ui/Icons'

export default function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const { t, locale, isHy } = useI18n()
  const login = useAuthStore((s) => s.login)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const from = (location.state as { from?: string } | null)?.from ?? '/account'

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await login(email.trim(), password)
      // A guest cart is merged server-side on sign-in, so refresh it.
      await queryClient.invalidateQueries({ queryKey: ['cart'] })
      navigate(from, { replace: true })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('common.somethingWrong'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="shell">
      <Seo title={t('auth.login')} noindex path="/login" />

      <form className="auth" onSubmit={submit} noValidate>
        <h1 className="auth__title" lang={locale}>
          {t('auth.login')}
        </h1>

        {error && (
          <p className="notice notice--error" role="alert">
            <IconAlert size={16} />
            {error}
          </p>
        )}

        <label className="field">
          <span className="field__label">{t('auth.email')}</span>
          <input
            className="input"
            type="email"
            inputMode="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>

        <label className="field">
          <span className="field__label">{t('auth.password')}</span>
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        <button type="submit" className="btn btn--primary btn--lg btn--block" data-busy={busy} disabled={busy}>
          {t('auth.submit')}
        </button>

        <p className="meta text-center">
          {t('auth.noAccount')}{' '}
          <Link to="/register" className="link">
            {t('auth.register')}
          </Link>
        </p>

        <p className="meta text-center">
          {isHy ? 'Ադմին ես՞' : 'Staff?'}{' '}
          <Link to="/admin/login" className="link">
            {t('auth.adminTitle')}
          </Link>
        </p>
      </form>
    </div>
  )
}
