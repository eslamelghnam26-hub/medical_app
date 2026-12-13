import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const distDir = path.resolve(process.cwd(), 'dist')
const html = readFileSync(path.join(distDir, 'index.html'), 'utf8')
const match = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/)
const policy = match?.[1]

if (!policy || policy.includes('__EYADATY_CSP__')) {
  console.error('Static header generation FAILED: generated CSP meta tag was not found.')
  process.exitCode = 1
} else if (policy.includes('unsafe-inline')) {
  console.error('Static header generation FAILED: production CSP contains unsafe-inline.')
  process.exitCode = 1
} else {
  const lines = [
    '/*',
    `  Content-Security-Policy: ${policy}`,
    '  Strict-Transport-Security: max-age=63072000; includeSubDomains',
    '  X-Frame-Options: DENY',
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '  Permissions-Policy: camera=(), microphone=(), geolocation=()',
    '',
    '/index.html',
    '  Cache-Control: no-cache',
    '',
    '/assets/*',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
  ]
  writeFileSync(path.join(distDir, '_headers'), lines.join('\n'), 'utf8')
  console.log('Wrote dist/_headers with CSP, HSTS and framing/caching headers.')
}
