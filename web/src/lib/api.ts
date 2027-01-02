/**
 * API client.
 *
 * One place understands the wire format, so every screen gets typed data and a single,
 * consistent error shape. Access tokens live in memory; the refresh token is an httpOnly
 * cookie the browser never exposes to JavaScript.
 */

export interface ApiErrorBody {
  code: string
  message: string
  details?: unknown
}

/** Refusals a customer can meet and can act on, said in Armenian wherever they surface. */
const IN_ARMENIAN: Record<string, string> = {
  IMAGE_TOO_LARGE: 'Նկարը չափազանց մեծ է։ Ընտրիր ավելի փոքր նկար։',
  IMAGE_DAMAGED: 'Նկարն ամբողջությամբ չի հասել կամ վնասված է։ Ուղարկիր նորից կամ ընտրիր ուրիշը։',
  HEIC_PICTURE: 'Սա iPhone-ի HEIC նկար է, այստեղ չի բացվում։ Պահիր JPG տեսքով և նորից ընտրիր։',
  RATE_LIMITED: 'Շատ փորձեր եղան։ Մի փոքր սպասիր և նորից փորձիր։',
  BACKGROUND_NOT_PLAIN: 'Այս նկարի ֆոնը միագույն չէ, ուստի մաքուր հեռացնել չի ստացվի։ Ընտրիր նկար, որի ֆոնը մեկ գույնի է, օրինակ՝ սպիտակ։',
  NO_BACKGROUND: 'Այս նկարն արդեն առանց ֆոնի է։',
  FORBIDDEN: 'Այս բաժնի կամ գործողության իրավունքը չունես։',
  PICTURE_NOT_YOURS: 'Այս նկարը հասանելի չէ։ Մուտք գործիր քո հաշիվ կամ նորից վերբեռնիր այն։',
}

/** The rest are told apart only by their English sentence. */
const SENTENCES: Record<string, string> = {
  'An account with this email already exists. Try signing in instead.': 'Այս էլ. փոստով հաշիվ արդեն կա։ Փորձիր մուտք գործել։',
  'Email or password is incorrect.': 'Էլ. փոստը կամ գաղտնաբառը սխալ է։',
  'This account has been deactivated. Please contact support.': 'Այս հաշիվն անջատված է։',
  'This account has been deactivated.': 'Այս հաշիվն անջատված է։',
  'Your session has expired. Please sign in again.': 'Մուտք գործիր նորից։',
  'Your current password is incorrect.': 'Ներկայիս գաղտնաբառը սխալ է։',
  'This size is out of stock.': 'Այս չափսն այժմ չկա։',
  'Your cart is empty.': 'Զամբյուղը դատարկ է։',
  'This item is no longer in your cart.': 'Սա այլևս զամբյուղում չէ։',
  'An item in your cart is no longer available. Please review your cart.': 'Զամբյուղի ապրանքներից մեկն այլևս չկա։ Նայիր զամբյուղը։',
  'A design in your cart is no longer available.': 'Զամբյուղի դիզայներից մեկն այլևս չկա։ Նայիր զամբյուղը։',
  'This order is already being placed.': 'Այս պատվերն արդեն ուղարկվում է։',
  'This design cannot be ordered yet. Open the design studio to fix the issues.': 'Այս դիզայնը դեռ չի կարելի պատվիրել։ Բացիր այն և ուղղիր նշվածը։',
  'This design has been ordered and can no longer be edited. Duplicate it to make changes.': 'Այս դիզայնն արդեն պատվիրված է և չի փոխվում։ Պատճենիր այն և փոխիր պատճենը։',
  'This delivery method is not available.': 'Առաքման այս ձևը հասանելի չէ։',
  'Artwork must be a PNG, JPG, WEBP or SVG file.': 'Ընտրիր PNG, JPG, WEBP կամ SVG նկար։',
  'This file could not be read as an image. It may be corrupted or in an unsupported format.': 'Այս ֆայլը որպես նկար չի բացվում։ Գուցե վնասված է։ Ընտրիր ուրիշ նկար։',
  'The file is not a valid PNG, JPG or WEBP image.': 'Այս ֆայլը նկար չէ։ Ընտրիր PNG, JPG կամ WEBP նկար։',
  'This order was just changed. Open it again.': 'Պատվերը հենց նոր ուրիշ տեղից փոխվեց։ Նայիր՝ հիմա ինչ վիճակում է։',
  'This order is cancelled.': 'Այս պատվերը չեղարկված է։',
  'The uploaded file is empty.': 'Այս ֆայլը դատարկ է։ Ընտրիր ուրիշ նկար։',
}

const FIELDS: Record<string, string> = {
  firstName: 'անունը',
  lastName: 'ազգանունը',
  email: 'էլ. փոստը',
  phone: 'հեռախոսը (օրինակ՝ 077 12 34 56)',
  password: 'գաղտնաբառը (առնվազն 8 նիշ, տառ և թիվ)',
  newPassword: 'նոր գաղտնաբառը (առնվազն 8 նիշ, տառ և թիվ)',
}

/** Which of the filled fields to look at again. */
function invalidFields(details: unknown): string {
  const paths = Array.isArray(details) ? details.map((d: { path?: string }) => d.path?.split('.').pop() ?? '') : []
  const names = [...new Set(paths.map((path) => FIELDS[path]).filter(Boolean))]
  return names.length ? 'Ստուգիր ' + names.join(', ') + '։' : 'Ստուգիր լրացված տվյալները։'
}

const FIELDS_EN: Record<string, string> = {
  firstName: 'the first name', lastName: 'the last name', email: 'the email', phone: 'the phone (for example 077 12 34 56)',
  password: 'the password (at least 8 characters, with a letter and a number)', newPassword: 'the new password (at least 8 characters, with a letter and a number)',
}
/** The same in English, where the server says only that something is wrong. */
function inEnglish({ code, details }: ApiErrorBody): string | undefined {
  if (code !== 'VALIDATION_FAILED' || !Array.isArray(details)) return undefined
  const names = [...new Set(details.map((d: { path?: string }) => FIELDS_EN[d.path?.split('.').pop() ?? '']).filter(Boolean))]
  return names.length ? 'Check ' + names.join(', ') + '.' : undefined
}

function inArmenian({ code, message, details }: ApiErrorBody): string | undefined {
  if (message.startsWith('An order cannot move from')) return 'Պատվերն արդեն ուրիշ վիճակում է։ Նայիր՝ հիմա որտեղ է, և շարունակիր այնտեղից։'
  const left = /^Only (\d+) left in this size/.exec(message)
  if (left) return 'Այս չափսից մնացել է ' + left[1] + ' հատ։'
  const short = /^"(.+)" no longer has enough stock/.exec(message)
  if (short) return '«' + short[1] + '»՝ այսքան հատ այլևս չկա։ Պակասեցրու քանակը։'
  return IN_ARMENIAN[code] ?? SENTENCES[message] ?? (code === 'VALIDATION_FAILED' ? invalidFields(details) : undefined)
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: unknown

  constructor(status: number, body: ApiErrorBody) {
    super((typeof document !== 'undefined' && (document.documentElement.lang === 'hy' ? inArmenian(body) : inEnglish(body))) || body.message)
    this.name = 'ApiError'
    this.status = status
    this.code = body.code
    this.details = body.details
  }

  /** True when the caller can usefully offer a retry. */
  get retryable(): boolean {
    return this.status === 0 || this.status === 429 || this.status >= 500
  }
}

/** What was asked for is not there, as opposed to a failure worth trying again. */
export const gone = (error: unknown) => error instanceof ApiError && error.status === 404

let accessToken: string | null = null
let onUnauthorized: (() => void) | null = null

export function setAccessToken(token: string | null): void {
  accessToken = token
}

export function getAccessToken(): string | null {
  return accessToken
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler
}

let refreshInFlight: Promise<boolean> | null = null

/**
 * Refreshes the access token, coalescing concurrent callers so a burst of 401s triggers
 * exactly one refresh rather than a stampede.
 */
export async function refreshSession(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight

  refreshInFlight = (async () => {
    try {
      const res = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' })
      if (!res.ok) return false
      const data = (await res.json()) as { accessToken: string }
      accessToken = data.accessToken
      return true
    } catch {
      return false
    } finally {
      refreshInFlight = null
    }
  })()

  return refreshInFlight
}

export interface RequestOptions {
  method?: string
  body?: unknown
  signal?: AbortSignal
  /** Set false for auth endpoints so a failed refresh does not recurse. */
  allowRefresh?: boolean
  headers?: Record<string, string>
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, signal, allowRefresh = true, headers = {} } = options

  const init: RequestInit = {
    method,
    credentials: 'include',
    signal,
    headers: {
      ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(accessToken ? { Authorization: 'Bearer ' + accessToken } : {}),
      ...headers,
    },
  }

  if (body !== undefined) {
    init.body = body instanceof FormData ? body : JSON.stringify(body)
  }

  let res: Response
  try {
    res = await fetch('/api' + path, init)
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err
    throw new ApiError(0, {
      code: 'NETWORK',
      message: 'Could not reach the server. Check your connection and try again.',
    })
  }

  if (res.status === 401 && allowRefresh) {
    if (await refreshSession()) {
      return request<T>(path, { ...options, allowRefresh: false })
    }
    accessToken = null
    onUnauthorized?.()
  }

  if (res.status === 204) return undefined as T

  const isJson = res.headers.get('content-type')?.includes('application/json')
  const payload = isJson ? await res.json().catch(() => null) : null

  if (!res.ok) {
    const errorBody = (payload as { error?: ApiErrorBody } | null)?.error
    throw new ApiError(res.status, errorBody ?? { code: 'UNKNOWN', message: 'Something went wrong. Please try again.' })
  }

  return payload as T
}

export const api = {
  get: <T,>(path: string, signal?: AbortSignal) => request<T>(path, { signal }),
  post: <T,>(path: string, body?: unknown, options?: RequestOptions) => request<T>(path, { ...options, method: 'POST', body }),
  put: <T,>(path: string, body?: unknown) => request<T>(path, { method: 'PUT', body }),
  patch: <T,>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body }),
  delete: <T,>(path: string) => request<T>(path, { method: 'DELETE' }),
  refreshSession,
}

/**
 * Uploads a file with real progress reporting.
 *
 * fetch cannot report upload progress, and the studio needs it: artwork can be tens of
 * megabytes over a mobile connection and a frozen bar is not an acceptable answer.
 */
export function uploadFile<T>(
  path: string,
  file: File,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const form = new FormData()
    form.append('file', file)

    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api' + path)
    xhr.withCredentials = true
    if (accessToken) xhr.setRequestHeader('Authorization', 'Bearer ' + accessToken)

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100))
    })

    xhr.addEventListener('load', () => {
      let payload: unknown = null
      try {
        payload = JSON.parse(xhr.responseText)
      } catch {
        /* Non-JSON response is handled by the status check below. */
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100)
        resolve(payload as T)
        return
      }

      const errorBody = (payload as { error?: ApiErrorBody } | null)?.error
      reject(new ApiError(xhr.status, errorBody ?? { code: 'UPLOAD_FAILED', message: 'The upload failed. Please try again.' }))
    })

    xhr.addEventListener('error', () =>
      reject(new ApiError(0, { code: 'NETWORK', message: 'The upload was interrupted. Check your connection and retry.' })),
    )
    xhr.addEventListener('abort', () => reject(new DOMException('Upload cancelled', 'AbortError')))

    signal?.addEventListener('abort', () => xhr.abort())
    xhr.send(form)
  })
}
