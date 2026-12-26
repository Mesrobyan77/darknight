import { getAccessToken, refreshSession } from './api'
import type { ExportJobView } from './types'

/** What the print shop calls each file. */
export const formatLabel = (format: string) => (format === 'AI' ? 'Adobe Illustrator' : format)

export const sideLabel = (side: string, isHy: boolean) => (isHy ? (side === 'BACK' ? 'Հետև' : 'Դիմաց') : side)

export const exportStatus = (status: ExportJobView['status'], isHy: boolean) =>
  isHy ? { QUEUED: 'Հերթում', PROCESSING: 'Պատրաստվում է', COMPLETED: 'Պատրաստ', FAILED: 'Ձախողվեց' }[status] : status

export const formatNotice = (job: Pick<ExportJobView, 'requestedFormat' | 'formatNotice'>, isHy: boolean) =>
  isHy && job.requestedFormat === 'AI'
    ? 'Բացիր Illustrator-ում՝ File → Open։ Չափն ու տեղը 1:1 են, ինչպես հաճախորդն է դրել, տեքստը ուրվագիծ է։ Սպիտակ նկարը տեսնելու համար՝ View → Show Transparency Grid։'
    : job.formatNotice

/** The Illustrator file is a PDF, so its name says which of the two PDFs it is. */
const fileName = (base: string, side: string, format: string) =>
  base + '-' + side.toLowerCase() + (format === 'AI' ? '-illustrator.pdf' : '.' + format.toLowerCase())

/** Saves a file the admin is allowed to read; throws when the server refuses. */
export const saveExport = (path: string, base: string, side: string, format: string) => saveFile(path, fileName(base, side, format))

export async function saveFile(path: string, name: string) {
  const ask = () => {
    const token = getAccessToken()
    return fetch('/api' + path, { credentials: 'include', headers: token ? { Authorization: 'Bearer ' + token } : {} })
  }
  let response = await ask()
  // The page may have been open longer than a sign-in lasts.
  if (response.status === 401 && (await refreshSession())) response = await ask()
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: { message?: string } } | null
    throw new Error((body?.error?.message ?? 'The download failed.') + ' (' + response.status + ')')
  }
  saveBlob(await response.blob(), name)
}

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
