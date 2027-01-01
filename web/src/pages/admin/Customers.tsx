import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { api } from '../../lib/api'
import { useI18n } from '../../lib/i18n'
import { formatDate, formatPhone, formatPrice } from '../../lib/format'
import { ErrorState, LoadingState } from '../../components/ui/Feedback'
import { DataView, Pager, SearchInput, Toolbar } from '../../components/admin/DataView'
import { useAdminPage } from './AdminLayout'

interface Customer {
  id: string
  email: string
  name: string
  phone?: string
  isActive: boolean
  createdAt: string
  lastLoginAt?: string
  orders: number
  spent: number
}

export default function Customers() {
  const { locale, isHy } = useI18n()
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState(params.get('search') ?? '')
  const page = Number(params.get('page') ?? 1)

  useAdminPage({ title: 'Customers', titleHy: 'Հաճախորդներ', crumbs: ['Dashboard', 'Customers'] }, [])

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    if (key !== 'page') next.delete('page')
    setParams(next, { replace: true })
  }

  const query = useQuery({
    queryKey: ['admin', 'customers', page, params.get('search')],
    queryFn: () =>
      api.get<{ items: Customer[]; page: number; total: number; totalPages: number }>(
        '/admin/customers?' +
          new URLSearchParams({
            page: String(page),
            ...(params.get('search') ? { search: params.get('search')! } : {}),
          }),
      ),
    placeholderData: keepPreviousData,
  })

  if (query.isLoading) return <LoadingState />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />

  const data = query.data!

  return (
    <>
      <Toolbar>
        <SearchInput value={search} onChange={setSearch} onSearch={(text) => setParam('search', text)} placeholder={isHy ? 'Անուն, էլ. փոստ...' : 'Name, email...'} />
        <span className="meta numeric ml-auto">
          {data.total} {isHy ? 'հաճախորդ' : 'customers'}
        </span>
      </Toolbar>
      <p className="meta">
        {isHy ? 'Այստեղ միայն հաշիվ բացածներն են։ Առանց հաշվի պատվիրողին փնտրիր պատվերներում՝ անունով կամ հեռախոսով։ ' : 'Only people with an account are here. Look for the others among the orders, by name or phone. '}
        <Link className="link" to={'/admin/orders' + (params.get('search') ? '?search=' + encodeURIComponent(params.get('search')!) : '')}>{isHy ? 'Փնտրել պատվերներում' : 'Search the orders'}</Link>
      </p>

      <DataView
        empty={data.items.length === 0}
        headers={[
          isHy ? 'Անուն' : 'Name',
          isHy ? 'Կապ' : 'Contact',
          isHy ? 'Գրանցվել է' : 'Joined',
          isHy ? 'Պատվերներ' : 'Orders',
          isHy ? 'Ծախսած' : 'Spent',
        ]}
        rows={data.items.map((customer) => (
          <tr key={customer.id}>
            <td>
              <span className="font-bold">{customer.name}</span>
              {!customer.isActive && <span className="badge badge--danger ml-2">{isHy ? 'Անակտիվ' : 'Inactive'}</span>}
            </td>
            <td>
              <a href={'mailto:' + customer.email} className="link block">
                {customer.email}
              </a>
              {customer.phone && <span className="meta">{formatPhone(customer.phone)}</span>}
            </td>
            <td className="meta">{formatDate(customer.createdAt, locale)}</td>
            <td className="numeric">
              {customer.orders > 0 ? <Link className="link" to={'/admin/orders?search=' + encodeURIComponent(customer.email)}>{customer.orders}</Link> : 0}
            </td>
            <td className="numeric font-bold">{formatPrice(customer.spent, locale)}</td>
          </tr>
        ))}
        cards={data.items.map((customer) => (
          <div key={customer.id} className="row-card">
            <div className="row-card__head">
              <span className="row-card__id">{customer.name}</span>
              {!customer.isActive && <span className="badge badge--danger">{isHy ? 'Անակտիվ' : 'Inactive'}</span>}
            </div>
            <p className="text-step--1">{customer.email}</p>
            {customer.phone && <p className="meta">{formatPhone(customer.phone)}</p>}
            <dl className="row-card__meta">
              <div>
                <dt>{isHy ? 'Պատվերներ' : 'Orders'}</dt>
                <dd>{customer.orders}</dd>
              </div>
              <div>
                <dt>{isHy ? 'Ծախսած' : 'Spent'}</dt>
                <dd className="font-bold">{formatPrice(customer.spent, locale)}</dd>
              </div>
            </dl>
          </div>
        ))}
      />

      <Pager page={data.page} totalPages={data.totalPages} onChange={(next) => setParam('page', String(next))} />
    </>
  )
}
