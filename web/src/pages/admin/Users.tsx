import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, api } from '../../lib/api'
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

  useAdminPage({ title: 'USERS', titleHy: 'ՕԳՏԱՏԵՐԵՐ', crumbs: ['DASHBOARD', 'USERS'] }, [])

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
    onError: (error) => toast.error(error instanceof ApiError ? error.message : 'Could not update the user.'),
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
                        <span className="slash">//</span>
                        {isHy ? 'ՎԵՐՋԻՆ ՄՈՒՏՔ ' : 'LAST LOGIN '}
                        {formatDateTime(user.lastLoginAt, locale)}
                      </>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={'badge ' + (user.role === 'ADMIN' ? 'badge--solid' : '')}>{user.role}</span>
                  <span className={'badge ' + (user.isActive ? 'badge--ok' : 'badge--danger')}>
                    {user.isActive ? (isHy ? 'ԱԿՏԻՎ' : 'ACTIVE') : isHy ? 'ԱՆԱԿՏԻՎ' : 'DISABLED'}
                  </span>
                </div>
              </div>

              <div className="chart-card__body grid gap-4">
                <div className="flex flex-wrap items-end gap-3">
                  <label className="field">
                    <span className="field__label">{isHy ? 'ԴԵՐ' : 'ROLE'}</span>
                    <select
                      className="select w-auto"
                      value={user.role}
                      disabled={isSelf || update.isPending}
                      onChange={(event) => update.mutate({ id: user.id, patch: { role: event.target.value } })}
                    >
                      <option value="MANAGER">MANAGER</option>
                      <option value="ADMIN">ADMIN</option>
                      <option value="CUSTOMER">CUSTOMER</option>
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
                  <p className="field__label mb-2">{isHy ? 'ԹՈՒՅԼՏՎՈՒԹՅՈՒՆՆԵՐ' : 'PERMISSIONS'}</p>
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
                          {permission}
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
