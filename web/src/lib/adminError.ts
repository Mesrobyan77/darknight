import { ApiError } from './api'

const HY: Record<string, string> = {
  DUPLICATE: 'Այս հասցեն (slug) արդեն օգտագործվում է։ Գրիր ուրիշը։',
  FORBIDDEN: 'Այս գործողության իրավունքը չունես։',
  UNAUTHORIZED: 'Մուտքի ժամանակը լրացել է։ Նորից մուտք գործիր։',
  NETWORK: 'Կապ չկա։ Ստուգիր ինտերնետը և նորից փորձիր։',
}

/** What went wrong, in the admin's language, naming the field when the server says which. */
export function adminError(error: unknown, isHy: boolean): string {
  if (!(error instanceof ApiError)) return isHy ? 'Չհաջողվեց։ Նորից փորձիր։' : 'Something went wrong. Please try again.'
  if (error.code === 'VALIDATION_FAILED' && Array.isArray(error.details)) {
    const first = error.details[0] as { path?: string; message?: string } | undefined
    if (first) return (isHy ? 'Ստուգիր այս դաշտը՝ ' : 'Check this field: ') + first.path + (isHy ? '' : '. ' + first.message)
  }
  return (isHy && HY[error.code]) || error.message
}
