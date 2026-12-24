import { env } from '../config/env.js'

/** A photo this site may show: one it stores itself, or a secure address elsewhere. */
export const isPhotoUrl = (url: string): boolean =>
  /^\/uploads\//.test(url) || /^https:\/\//i.test(url) || url.startsWith(env.PUBLIC_BASE_URL + '/uploads/')
