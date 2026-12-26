import { env } from '../config/env.js'

/** A photo this site may show: one it ships with (/photos) or stores itself, or a secure address elsewhere. */
export const isPhotoUrl = (url: string): boolean =>
  /^\/(uploads|photos)\//.test(url) || /^https:\/\//i.test(url) || url.startsWith(env.PUBLIC_BASE_URL + '/uploads/')
