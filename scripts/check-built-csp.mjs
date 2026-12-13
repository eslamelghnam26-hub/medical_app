import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

const htmlPath = path.resolve(process.cwd(), 'dist', 'index.html')
const html = readFileSync(htmlPath, 'utf8')
const match = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/)
const policy = match?.[1] ?? ''
const required = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
]
const failures = [
  ...required.filter((directive) => !policy.includes(directive)).map((directive) => `missing ${directive}`),
  ...(policy.includes('__EYADATY_CSP__') ? ['placeholder not replaced'] : []),
  ...(policy.includes('unsafe-inline') ? ['production policy allows inline script/style'] : []),
  ...(html.includes('fonts.googleapis.com') || html.includes('fonts.gstatic.com') ? ['external font host present'] : []),
]

const headersPath = path.resolve(process.cwd(), 'dist', '_headers')
if (!existsSync(headersPath)) {
  failures.push('dist/_headers was not generated')
} else {
  const headers = readFileSync(headersPath, 'utf8')
  if (!headers.includes(`Content-Security-Policy: ${policy}`)) failures.push('dist/_headers CSP differs from index.html')
  if (!headers.includes('Strict-Transport-Security: max-age=')) failures.push('dist/_headers is missing HSTS')
  if (!headers.includes('X-Frame-Options: DENY')) failures.push('dist/_headers is missing frame denial')
  if (!headers.includes('X-Content-Type-Options: nosniff')) failures.push('dist/_headers is missing nosniff')
}

const wasmerConfigPath = path.resolve(process.cwd(), 'settings', 'config.toml')
if (!existsSync(wasmerConfigPath)) {
  failures.push('settings/config.toml is missing')
} else {
  const config = readFileSync(wasmerConfigPath, 'utf8')
  if (!config.includes(`Content-Security-Policy = "${policy}"`)) {
    failures.push('settings/config.toml CSP differs from index.html (update it after changing VITE_API_BASE_URL)')
  }
  if (!config.includes('Strict-Transport-Security = "max-age=')) {
    failures.push('settings/config.toml is missing HSTS')
  }
  if (!config.includes('X-Frame-Options = "DENY"')) {
    failures.push('settings/config.toml is missing frame denial')
  }
  if (!config.includes('X-Content-Type-Options = "nosniff"')) {
    failures.push('settings/config.toml is missing nosniff')
  }
}

if (failures.length > 0) {
  console.error(`Built frontend CSP check FAILED: ${failures.join(', ')}`)
  process.exitCode = 1
} else {
  console.log('Built frontend CSP check passed, including dist/_headers and settings/config.toml.')
}
