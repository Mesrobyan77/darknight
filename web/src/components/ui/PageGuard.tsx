import { Component, type ReactNode } from 'react'
import { useI18n } from '../../lib/i18n'

function Broken() {
  const { isHy } = useI18n()
  return (
    <main className="shell section" data-testid="page-broken">
      <div className="state" role="alert">
        <h1 className="state__title">{isHy ? 'Էջը չբացվեց' : 'The page did not open'}</h1>
        <p className="state__body">{isHy ? 'Ստուգիր ինտերնետը և նորից փորձիր։' : 'Check the internet and try again.'}</p>
        <button type="button" className="btn btn--primary" onClick={() => location.reload()}>
          {isHy ? 'Նորից բացել' : 'Try again'}
        </button>
        <a href="/" className="btn btn--ghost">{isHy ? 'Գլխավոր էջ' : 'Home page'}</a>
      </div>
    </main>
  )
}

/** Without it one page that fails leaves the whole window empty. */
export default class PageGuard extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() {
    return { broken: true }
  }
  render() {
    return this.state.broken ? <Broken /> : this.props.children
  }
}
