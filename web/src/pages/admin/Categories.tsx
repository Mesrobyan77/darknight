import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { ApiError, api } from '../../lib/api'
import { adminError } from '../../lib/adminError'
import { useI18n } from '../../lib/i18n'
import { confirmDialog } from '../../store/confirm'
import { toast } from '../../store/toast'
import { ErrorState, LoadingState } from '../../components/ui/Feedback'
import { Check, LField, Text } from '../../components/admin/ContentFields'
import ImageField from '../../components/admin/ImageField'
import { useAdminPage } from './AdminLayout'

interface AdminCategory {
  _id: string
  name: string
  nameHy: string
  slug: string
  description?: string
  descriptionHy?: string
  image?: string
  active: boolean
  sortOrder: number
  productCount: number
}

export default function Categories() {
  const { isHy } = useI18n()
  const queryClient = useQueryClient()
  const [adding, setAdding] = useState(false)
  useAdminPage({ title: 'Categories', titleHy: 'Կատեգորիաներ', crumbs: ['Dashboard', 'Categories'] }, [])

  const query = useQuery({ queryKey: ['admin', 'categories'], queryFn: () => api.get<{ items: AdminCategory[] }>('/admin/categories') })

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] })
    void queryClient.invalidateQueries({ queryKey: ['categories'] })
  }
  const reorder = useMutation({
    mutationFn: async (list: AdminCategory[]) => {
      await Promise.all(list.map((c, i) => (c.sortOrder === i ? null : api.put('/admin/categories/' + c._id, { sortOrder: i }))))
    },
    onSettled: refresh,
    onError: (error) => toast.error(adminError(error, isHy)),
  })

  if (query.isLoading) return <LoadingState />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />
  const items = query.data!.items

  const shift = (i: number, by: number) => {
    const next = [...items]
    const [item] = next.splice(i, 1)
    next.splice(i + by, 0, item)
    reorder.mutate(next)
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="meta">{isHy ? 'Երևում են խանութի ֆիլտրում, «Հավաքածուներ» էջում և կայքի ներքևում։' : 'Shown in the shop filter, on the collections page and in the footer.'}</p>
        {!adding && (
          <button type="button" className="btn btn--primary btn--sm" onClick={() => setAdding(true)} data-testid="category-add">
            + {isHy ? 'Նոր կատեգորիա' : 'New category'}
          </button>
        )}
      </div>
      {adding && (
        <Editor
          key="new"
          initial={{ _id: '', name: '', nameHy: '', slug: '', active: true, sortOrder: items.length, productCount: 0 }}
          onSaved={() => {
            setAdding(false)
            refresh()
          }}
          onCancel={() => setAdding(false)}
        />
      )}
      {items.map((c, i) => (
        <Editor key={c._id} initial={c} onSaved={refresh} onUp={i > 0 ? () => shift(i, -1) : undefined} onDown={i < items.length - 1 ? () => shift(i, 1) : undefined} busy={reorder.isPending} />
      ))}
    </>
  )
}

function Editor({ initial, onSaved, onCancel, onUp, onDown, busy }: { initial: AdminCategory; onSaved: () => void; onCancel?: () => void; onUp?: () => void; onDown?: () => void; busy?: boolean }) {
  const { isHy } = useI18n()
  const [c, setC] = useState(initial)
  const isNew = !initial._id
  /** Two quick presses must not make two categories. */
  const sending = useRef(false)

  const save = useMutation({
    onSettled: () => {
      sending.current = false
    },
    mutationFn: () => {
      const body = {
        name: c.name.trim() || c.nameHy.trim(),
        nameHy: c.nameHy.trim() || c.name.trim(),
        slug: c.slug.trim(),
        description: c.description ?? '',
        descriptionHy: c.descriptionHy ?? '',
        image: c.image ?? '',
        active: c.active,
      }
      return isNew ? api.post('/admin/categories', { ...body, sortOrder: c.sortOrder }) : api.put('/admin/categories/' + c._id, body)
    },
    onSuccess: () => {
      toast.success(isHy ? 'Պահպանված է' : 'Saved')
      onSaved()
    },
    onError: (error) => toast.error(adminError(error, isHy)),
  })
  const remove = useMutation({
    mutationFn: () => api.delete('/admin/categories/' + c._id),
    onSuccess: () => {
      toast.success(isHy ? 'Ջնջված է' : 'Deleted')
      onSaved()
    },
    onError: (error) =>
      toast.error(
        isHy && error instanceof ApiError && error.code === 'CONFLICT'
          ? 'Այս կատեգորիայում ապրանքներ կան։ Նախ տեղափոխիր դրանք կամ թաքցրու կատեգորիան։'
          : adminError(error, isHy),
      ),
  })

  return (
    <section className="chart-card" data-testid={'category-' + (initial.slug || 'new')}>
      <div className="chart-card__head">
        <h2 className="chart-card__title">
          {(isHy ? c.nameHy : c.name) || (isHy ? 'Նոր կատեգորիա' : 'New category')}
          {!isNew && <span className="meta"> · {initial.productCount} {isHy ? 'ապրանք' : 'products'}</span>}
        </h2>
        <div className="flex flex-wrap gap-2">
          {onUp && <button type="button" className="btn btn--sm" disabled={busy} onClick={onUp} aria-label={isHy ? 'Տեղափոխել վերև' : 'Move up'}>↑</button>}
          {onDown && <button type="button" className="btn btn--sm" disabled={busy} onClick={onDown} aria-label={isHy ? 'Տեղափոխել ներքև' : 'Move down'}>↓</button>}
          {onCancel && <button type="button" className="btn btn--sm" onClick={onCancel}>{isHy ? 'Չեղարկել' : 'Cancel'}</button>}
          {!isNew && (
            <button
              type="button"
              className="btn btn--sm"
              disabled={remove.isPending}
              onClick={async () => {
                if (await confirmDialog({ title: isHy ? 'Ջնջե՞լ կատեգորիան' : 'Delete this category?', confirmLabel: isHy ? 'Ջնջել' : 'Delete', danger: true })) remove.mutate()
              }}
            >
              {isHy ? 'Ջնջել' : 'Delete'}
            </button>
          )}
          <button type="button" className="btn btn--primary btn--sm" disabled={save.isPending || !c.slug || !(c.name.trim() || c.nameHy.trim())} onClick={() => {
            if (sending.current) return
            sending.current = true
            save.mutate()
          }} data-testid="category-save">
            {isHy ? 'Պահպանել' : 'Save'}
          </button>
        </div>
      </div>
      <div className="chart-card__body grid gap-4">
        <Check label={isHy ? 'Երևում է կայքում' : 'Shown on the site'} checked={c.active} onChange={(active) => setC({ ...c, active })} />
        <LField
          label={isHy ? 'Անուն' : 'Name'}
          value={{ hy: c.nameHy, en: c.name }}
          onChange={(v) => setC({ ...c, nameHy: v.hy, name: v.en, ...(isNew && v.en !== c.name ? { slug: v.en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') } : {}) })}
        />
        <Text label={isHy ? 'Հասցե (slug, լատինատառ) → /shop/…' : 'Slug → /shop/…'} value={c.slug} onChange={(v) => setC({ ...c, slug: v.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} />
        <LField label={isHy ? 'Նկարագրություն' : 'Description'} value={{ hy: c.descriptionHy ?? '', en: c.description ?? '' }} onChange={(v) => setC({ ...c, descriptionHy: v.hy, description: v.en })} />
        <ImageField label={isHy ? 'Նկար' : 'Image'} value={c.image ?? ''} onChange={(image) => setC({ ...c, image })} />
      </div>
    </section>
  )
}
