import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, api } from '../../lib/api'
import { adminError } from '../../lib/adminError'
import { permissionLabel, roleLabel } from '../../lib/adminLabels'
import { useI18n } from '../../lib/i18n'
import { formatDateTime } from '../../lib/format'
import { useAuthStore } from '../../store/auth'
import { toast } from '../../store/toast'
import { ErrorState, LoadingState } from '../../components/ui/Feedback'
import { useAdminPage } from './AdminLayout'

interface StaffUser {
  id: string
  email: string
  name: string
  role: 'ADMIN' | 'MANAGER' | 'CUSTOMER'
  isActive: boolean
  permissions: string[]
  lastLoginAt?: string
}

export default function Users() {
  const { locale, isHy } = useI18n()
  const queryClient = useQueryClient()
  const currentUser = useAuthStore((s) => s.user)

  useAdminPage({ title: 'Users', titleHy: 'Օգտատերեր', crumbs: ['Dashboard', 'Users'] }, [])

  const query = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: () => api.get<{ items: StaffUser[]; availablePermissions: string[] }>('/admin/users'),
  })

  const update = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Record<string, unknown> }) =>
      api.patch('/admin/users/' + id, patch),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] })
      toast.success(isHy ? 'Թարմացվեց' : 'Updated')
    },
    onError: (error) => toast.error(adminError(error, isHy)),
  })

  if (query.isLoading) return <LoadingState />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />

  const { items, availablePermissions } = query.data!

  return (
    <>
      <p className="meta">
        {isHy
          ? 'Թույլտվությունները ստուգվում են սերվերում ամեն հարցման ժամանակ։ Հղումների թաքցնելը անվտանգություն չէ։'
          : 'Permissions are enforced by the server on every request. Hiding links is not security.'}
      </p>

      <AddStaff />

      <div className="grid gap-3">
        {items.map((user) => {
          const isSelf = user.id === currentUser?.id

          return (
            <article key={user.id} className="chart-card">
              <div className="chart-card__head">
                <div>
                  <h2 className="chart-card__title">{user.name}</h2>
                  <p className="meta mt-1">
                    {user.email}
                    {user.lastLoginAt && (
                      <>
                        <span className="slash">·</span>
                        {isHy ? 'Վերջին մուտք ' : 'Last login '}
                        {formatDateTime(user.lastLoginAt, locale)}
                      </>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={'badge ' + (user.role === 'ADMIN' ? 'badge--solid' : '')}>{roleLabel(user.role, isHy)}</span>
                  <span className={'badge ' + (user.isActive ? 'badge--ok' : 'badge--danger')}>
                    {user.isActive ? (isHy ? 'Ակտիվ' : 'Active') : isHy ? 'Անակտիվ' : 'Disabled'}
                  </span>
                </div>
              </div>

              <div className="chart-card__body grid gap-4">
                <div className="flex flex-wrap items-end gap-3">
                  <label className="field">
                    <span className="field__label">{isHy ? 'Դեր' : 'Role'}</span>
                    <select
                      className="select w-auto"
                      value={user.role}
                      disabled={isSelf || update.isPending}
                      onChange={(event) => update.mutate({ id: user.id, patch: { role: event.target.value } })}
                    >
                      <option value="MANAGER">{roleLabel('MANAGER', isHy)}</option>
                      <option value="ADMIN">{roleLabel('ADMIN', isHy)}</option>
                      <option value="CUSTOMER">{roleLabel('CUSTOMER', isHy)}</option>
                    </select>
                  </label>

                  <label className="check">
                    <input
                      type="checkbox"
                      checked={user.isActive}
                      disabled={isSelf || update.isPending}
                      onChange={(event) => update.mutate({ id: user.id, patch: { isActive: event.target.checked } })}
                    />
                    <span>{isHy ? 'Ակտիվ' : 'Active'}</span>
                  </label>

                  {/* Locking yourself out is the one change that cannot be undone here. */}
                  {isSelf && (
                    <p className="field__hint">
                      {isHy
                        ? 'Չես կարող փոխել քո սեփական դերը կամ անջատել քո հաշիվը։'
                        : 'You cannot change your own role or disable your own account.'}
                    </p>
                  )}
                </div>

                <div>
                  <p className="field__label mb-2">{isHy ? 'Թույլտվություններ' : 'Permissions'}</p>
                  <div className="flex flex-wrap gap-2">
                    {availablePermissions.map((permission) => {
                      const granted = user.permissions.includes(permission)
                      return (
                        <button
                          key={permission}
                          type="button"
                          className="chip"
                          aria-pressed={granted}
                          disabled={update.isPending}
                          onClick={() =>
                            update.mutate({
                              id: user.id,
                              patch: {
                                permissions: granted
                                  ? user.permissions.filter((p) => p !== permission)
                                  : [...user.permissions, permission],
                              },
                            })
                          }
                        >
                          {permissionLabel(permission, isHy)}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </>
  )
}

const NEW = { email: '', firstName: '', lastName: '', password: '', role: '' }

function AddStaff() {
  const { isHy } = useI18n()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(NEW)
  const add = useMutation({
    mutationFn: () => api.post<{ existed: boolean }>('/admin/users', { ...form, password: form.password || undefined }),
    onSuccess: ({ existed }) => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] })
      setForm(NEW)
      setOpen(false)
      toast.success(
        existed
          ? isHy ? 'Ավելացվեց։ Մուտքը՝ իր հին գաղտնաբառով։' : 'Added. They sign in with their existing password.'
          : isHy ? 'Ավելացվեց' : 'Added',
      )
    },
    onError: (error) => toast.error(isHy && error instanceof ApiError && error.code === 'CONFLICT' ? 'Այս մարդն արդեն մուտք ունի։' : adminError(error, isHy)),
  })

  if (!open) {
    return (
      <button type="button" className="btn btn--primary btn--sm w-fit" onClick={() => setOpen(true)} data-testid="staff-add">
        + {isHy ? 'Ավելացնել ադմին' : 'Add admin'}
      </button>
    )
  }
  const field = (key: 'firstName' | 'lastName' | 'email' | 'password', label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="field">
      <span className="field__label">{label}</span>
      <input className="input" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...extra} />
    </label>
  )
  return (
    <form
      className="chart-card"
      data-testid="staff-form"
      onSubmit={(e) => {
        e.preventDefault()
        add.mutate()
      }}
    >
      <div className="chart-card__head">
        <h2 className="chart-card__title">{isHy ? 'Նոր ադմին' : 'New admin'}</h2>
      </div>
      <div className="chart-card__body grid gap-4">
        <div className="field-grid field-grid--2">
          {field('firstName', isHy ? 'Անուն' : 'First name', { required: true })}
          {field('lastName', isHy ? 'Ազգանուն' : 'Last name')}
          {field('email', isHy ? 'Էլ. հասցե' : 'Email', { type: 'email', required: true, autoComplete: 'off' })}
          {field('password', isHy ? 'Գաղտնաբառ (առնվազն 8 նիշ, տառ և թիվ)' : 'Password', { type: 'password', autoComplete: 'new-password' })}
        </div>
        <p className="field__hint">
          {isHy ? 'Եթե այս հասցեով արդեն գրանցված է, կմտնի իր հին գաղտնաբառով։' : 'Someone already registered keeps their own password.'}
        </p>
        <label className="field">
          <span className="field__label">{isHy ? 'Դեր' : 'Role'}</span>
          <select className="select w-auto" required value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <option value="" disabled>{isHy ? 'Ընտրիր' : 'Choose'}</option>
            <option value="ADMIN">{isHy ? 'Ադմին՝ ամեն ինչ' : 'Admin: everything'}</option>
            <option value="MANAGER">{isHy ? 'Մենեջեր՝ առանց կարգավորումների' : 'Manager: no settings'}</option>
          </select>
        </label>
        <div className="flex gap-2">
          <button type="submit" className="btn btn--primary btn--sm" disabled={add.isPending}>{isHy ? 'Ավելացնել' : 'Add'}</button>
          <button type="button" className="btn btn--sm" onClick={() => setOpen(false)}>{isHy ? 'Չեղարկել' : 'Cancel'}</button>
        </div>
      </div>
    </form>
  )
}
