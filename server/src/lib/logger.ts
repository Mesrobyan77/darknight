type Level = 'debug' | 'info' | 'warn' | 'error'

const COLORS: Record<Level, string> = {
  debug: '\x1b[90m',
  info: '\x1b[36m',
  warn: '\x1b[33m',
  error: '\x1b[31m',
}
const RESET = '\x1b[0m'

function emit(level: Level, scope: string, msg: string, meta?: unknown) {
  const ts = new Date().toISOString().slice(11, 23)
  const head = `${COLORS[level]}${ts} ${level.toUpperCase().padEnd(5)}${RESET} \x1b[2m[${scope}]${RESET}`
  if (meta !== undefined) console.log(head, msg, meta)
  else console.log(head, msg)
}

export function createLogger(scope: string) {
  return {
    debug: (m: string, meta?: unknown) => process.env.NODE_ENV !== 'production' && emit('debug', scope, m, meta),
    info: (m: string, meta?: unknown) => emit('info', scope, m, meta),
    warn: (m: string, meta?: unknown) => emit('warn', scope, m, meta),
    error: (m: string, meta?: unknown) => emit('error', scope, m, meta),
  }
}

export const logger = createLogger('app')
