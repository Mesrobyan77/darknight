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
  PICTURE_NOT_YOURS: 'Այս նկարը հասանելի չէ։ Մուտք գործիր քո հաշիվ կամ նորից վերբեռնիր այն։',
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: unknown

  constructor(status: number, body: ApiErrorBody) {
    super((typeof document !== 'undefined' && document.documentElement.lang === 'hy' && IN_ARMENIAN[body.code]) || body.message)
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
