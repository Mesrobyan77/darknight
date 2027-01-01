import { getAccessToken, refreshSession } from './api'
import { useLocaleStore } from './i18n'
import type { ExportJobView } from './types'

/** What the print shop calls each file. */
export const formatLabel = (format: string) => (format === 'AI' ? 'Adobe Illustrator (.ai)' : format)

export const sideLabel = (side: string, isHy: boolean) => (isHy ? (side === 'BACK' ? 'Հետև' : 'Դիմաց') : side)

export const exportStatus = (status: ExportJobView['status'], isHy: boolean) =>
  isHy ? { QUEUED: 'Հերթում', PROCESSING: 'Պատրաստվում է', COMPLETED: 'Պատրաստ', FAILED: 'Ձախողվեց' }[status] : status

export const formatNotice = (job: Pick<ExportJobView, 'requestedFormat' | 'formatNotice'>, isHy: boolean) =>
  job.requestedFormat !== 'AI'
    ? job.formatNotice
    : isHy
      ? 'Սա .ai ֆայլ է, բացիր Illustrator-ով։ Չափն ու տեղը 1:1 են, ինչպես հաճախորդն է դրել, ձևերը խմբագրվում են, տեքստը ուրվագիծ է։ Սպիտակ նկարը տեսնելու համար՝ View → Show Transparency Grid։'
      : 'This is an .ai file, open it with Illustrator. Size and place are 1:1 as the customer set them, shapes are editable, text is outlines. To see white artwork: View → Show Transparency Grid.'

const fileName = (base: string, side: string, format: string) => base + '-' + side.toLowerCase() + '.' + format.toLowerCase()

/** The server is away for a few seconds when it restarts, so a refused connection is tried again before giving up. */
async function patiently(ask: () => Promise<Response>): Promise<Response> {
  for (const wait of [1500, 4000]) {
    try {
      return await ask()
    } catch {
      await new Promise((resolve) => setTimeout(resolve, wait))
    }
  }
  try {
    return await ask()
  } catch {
    throw new Error(
      useLocaleStore.getState().locale === 'hy'
        ? 'Կայքի հետ կապ չկա։ Ստուգիր ինտերնետը և մեկ րոպեից նորից սեղմիր։'
        : 'The site cannot be reached. Check the internet and press again in a minute.',
    )
  }
}

/** Saves a file the admin is allowed to read; throws when the server refuses. */
export const saveExport = (path: string, base: string, side: string, format: string) => saveFile(path, fileName(base, side, format))

/** Without a name the file is called what the server calls it. */
export async function saveFile(path: string, name?: string) {
  const ask = () => {
    const token = getAccessToken()
    return fetch('/api' + path, { credentials: 'include', headers: token ? { Authorization: 'Bearer ' + token } : {} })
  }
  let response = await patiently(ask)
  // The page may have been open longer than a sign-in lasts.
  if (response.status === 401 && (await refreshSession())) response = await ask()
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null
    throw new Error((body?.error?.message ?? 'The download failed.') + ' (' + response.status + ')')
  }
  saveBlob(await response.blob(), name ?? /filename="([^"]+)"/.exec(response.headers.get('Content-Disposition') ?? '')?.[1] ?? 'print')
}

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
