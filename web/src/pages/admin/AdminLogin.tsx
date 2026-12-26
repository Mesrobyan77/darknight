import { BRAND } from '../../lib/brand'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { ApiError } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { useAuthStore } from '../../store/auth'
import { Seo } from '../../components/ui/Feedback'
import { Grain } from '../../components/ui/Reveal'
import { IconAlert, IconArrowLeft } from '../../components/ui/Icons'

export default function AdminLogin() {
  const navigate = useNavigate()
  const { isHy } = useI18n()
  const login = useAuthStore((s) => s.login)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await login(email.trim(), password, true)
      navigate('/admin', { replace: true })
    } catch (err) {
      // A customer signing in here gets the same generic failure as a wrong password,
      // so the form cannot be used to discover which accounts are staff accounts.
      setError(err instanceof ApiError ? err.message : 'Sign-in failed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="admin-login">
      <Seo title="Admin sign in" noindex />
      <Grain className="hero__grain" opacity={0.4} />

      <form className="admin-login__card" onSubmit={submit} noValidate>
        <div className="admin-login__brand">
          {BRAND}<span className="logo__dot">.</span>
        </div>

        <h1 className="admin-login__title">
          ADMIN LOGIN
          <span className="slash">·</span>
          <span lang="hy">Ադմին մուտք</span>
        </h1>

        {error && (
          <p className="notice notice--error" role="alert">
            <IconAlert size={16} />
            {error}
          </p>
        )}

        <label className="field">
          <span className="sr-only">Email</span>
          <input
            className="input"
            type="email"
            inputMode="email"
            autoComplete="username"
            required
            placeholder={isHy ? 'Էլ. փոստ / EMAIL' : 'Email'}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>

        <label className="field">
          <span className="sr-only">Password</span>
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            required
            placeholder={isHy ? 'Գաղտնաբառ / PASSWORD' : 'Password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        <button type="submit" className="btn btn--primary btn--lg btn--block" data-busy={busy} disabled={busy}>
          SIGN IN <span className="slash">·</span> <span lang="hy">Մուտք</span>
        </button>

        <Link to="/" className="link meta justify-self-center inline-flex items-center gap-2">
          <IconArrowLeft size={13} />
          BACK TO WEBSITE
        </Link>

        <p className="admin-login__foot">
          © {BRAND} <span className="slash">·</span> <span lang="hy">Աշխատակազմի մուտք</span>
        </p>
      </form>
    </div>
  )
}
