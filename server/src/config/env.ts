import 'dotenv/config'

function str(key: string, fallback?: string): string {
  const v = process.env[key]
  if (v === undefined || v === '') {
    if (fallback !== undefined) return fallback
    throw new Error(`Missing required environment variable: ${key}`)
  }
  return v
}

function num(key: string, fallback: number): number {
  const v = process.env[key]
  if (v === undefined || v === '') return fallback
  const n = Number(v)
  if (Number.isNaN(n)) throw new Error(`Environment variable ${key} must be a number`)
  return n
}

function bool(key: string, fallback: boolean): boolean {
  const v = process.env[key]
  if (v === undefined || v === '') return fallback
  return v === 'true' || v === '1'
}

const NODE_ENV = str('NODE_ENV', 'development')
const isProd = NODE_ENV === 'production'

/**
 * In production every secret must be supplied explicitly. In development we fall back to
 * a fixed dev-only secret so the platform boots without configuration, but we never allow
 * that fallback to reach production.
 */
function secret(key: string, devFallback: string): string {
  if (isProd) return str(key)
  return str(key, devFallback)
}

export const env = {
  NODE_ENV,
  isProd,
  isTest: NODE_ENV === 'test',
  PORT: num('PORT', 4000),

  // Empty MONGODB_URI in development spins up an in-memory MongoDB instance.
  MONGODB_URI: process.env.MONGODB_URI ?? '',
  MONGODB_DB: str('MONGODB_DB', 'darknight'),

  JWT_ACCESS_SECRET: secret('JWT_ACCESS_SECRET', 'dev-only-access-secret-change-me'),
  JWT_REFRESH_SECRET: secret('JWT_REFRESH_SECRET', 'dev-only-refresh-secret-change-me'),
  ACCESS_TOKEN_TTL: str('ACCESS_TOKEN_TTL', '15m'),
  REFRESH_TOKEN_TTL_DAYS: num('REFRESH_TOKEN_TTL_DAYS', 30),

  COOKIE_DOMAIN: process.env.COOKIE_DOMAIN || undefined,
  CORS_ORIGINS: str('CORS_ORIGINS', 'http://localhost:5173').split(',').map((s) => s.trim()),

  // Storage
  STORAGE_DRIVER: str('STORAGE_DRIVER', 'local') as 'local' | 's3' | 'cloudinary',
  CLOUDINARY_URL: process.env.CLOUDINARY_URL || '',
  STORAGE_LOCAL_DIR: str('STORAGE_LOCAL_DIR', 'storage'),
  PUBLIC_BASE_URL: str('PUBLIC_BASE_URL', `http://localhost:${num('PORT', 4000)}`),
  S3_ENDPOINT: process.env.S3_ENDPOINT || '',
  S3_REGION: process.env.S3_REGION || 'us-east-1',
  S3_BUCKET: process.env.S3_BUCKET || '',
  S3_ACCESS_KEY: process.env.S3_ACCESS_KEY || '',
  S3_SECRET_KEY: process.env.S3_SECRET_KEY || '',

  MAX_UPLOAD_BYTES: num('MAX_UPLOAD_BYTES', 25 * 1024 * 1024),

  // Payments — providers stay in development mode until real credentials are supplied.
  IDRAM_MERCHANT_ID: process.env.IDRAM_MERCHANT_ID || '',
  IDRAM_SECRET: process.env.IDRAM_SECRET || '',
  TELCELL_SHOP_ID: process.env.TELCELL_SHOP_ID || '',
  TELCELL_SECRET: process.env.TELCELL_SECRET || '',
  ARCA_MERCHANT_ID: process.env.ARCA_MERCHANT_ID || '',
  ARCA_SECRET: process.env.ARCA_SECRET || '',

  EXPORT_WORKER_ENABLED: bool('EXPORT_WORKER_ENABLED', true),
  EXPORT_WORKER_INTERVAL_MS: num('EXPORT_WORKER_INTERVAL_MS', 2000),

  SEED_ADMIN_EMAIL: str('SEED_ADMIN_EMAIL', 'admin@darknight.am'),
  // Development default only. Production has none: the seed refuses to run without one.
  SEED_ADMIN_PASSWORD: process.env.SEED_ADMIN_PASSWORD || (isProd ? '' : 'Darknight2026!'),
}

export type Env = typeof env
