import multer from 'multer'
import { env } from '../config/env.js'
import { badRequest } from '../lib/errors.js'
import { PATH_SEPARATOR } from '../lib/regex.js'

const ACCEPTED_EXTENSIONS = /\.(png|jpe?g|webp|svg)$/i

/**
 * Files are buffered in memory and then inspected by the real decoder. The filter here is
 * only a cheap first pass; it is never the security boundary.
 */
export const artworkUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_BYTES, files: 1, fields: 12 },
  fileFilter: (_req, file, cb) => {
    if (!ACCEPTED_EXTENSIONS.test(file.originalname)) {
      cb(badRequest('Artwork must be a PNG, JPG, WEBP or SVG file.'))
      return
    }
    cb(null, true)
  },
})

/** Strips directory components and control characters from an untrusted filename. */
export function safeFilename(name: string): string {
  const base = name.split(PATH_SEPARATOR).pop() ?? 'artwork'
  // eslint-disable-next-line no-control-regex
  return base.replace(/[\u0000-\u001f<>:"|?*]/g, '').slice(0, 200) || 'artwork'
}
