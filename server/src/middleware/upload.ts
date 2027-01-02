import multer from 'multer'
import { env } from '../config/env.js'
import { PATH_SEPARATOR } from '../lib/regex.js'

/**
 * Files are buffered in memory and judged by the real decoder, never by their name: phones send
 * pictures called "image" or ".jfif". Nothing is refused half way either, since that breaks the
 * connection and the customer reads about the internet instead of the picture.
 */
export const artworkUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_BYTES, files: 1, fields: 12 },
})

/** Strips directory components and control characters from an untrusted filename. */
export function safeFilename(name: string): string {
  const base = name.split(PATH_SEPARATOR).pop() ?? 'artwork'
  // eslint-disable-next-line no-control-regex
  return base.replace(/[\u0000-\u001f<>:"|?*]/g, '').slice(0, 200) || 'artwork'
}
