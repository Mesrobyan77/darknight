import type { ReactNode } from 'react'
import { NavLink } from 'react-router-dom'

/** A link typed in the admin: pages of this site stay in the app, other sites open beside it. */
export default function MenuLink({ to, children, ...rest }: { to: string; children: ReactNode; className?: string; lang?: string }) {
  if (/^https:/i.test(to)) {
    return (
      <a href={to} target="_blank" rel="noreferrer noopener" {...rest}>
        {children}
      </a>
    )
  }
  return (
    <NavLink to={to || '/'} {...rest}>
      {children}
    </NavLink>
  )
}
