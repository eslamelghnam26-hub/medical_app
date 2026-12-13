import { existsSync, readFileSync } from 'node:fs'
import dns from 'node:dns'
import path from 'node:path'

// Prefer IPv4: some environments have an unreachable IPv6 route to the host.
dns.setDefaultResultOrder('ipv4first')

const url = process.argv[2] ?? 'https://medical-app.wasmer.app/'
const required = [
  ['content-security-policy', (value) => value.includes("frame-ancestors 'none'")],
  ['strict-transport-security', (value) => /^max-age=\d+/.test(value)],
  ['x-frame-options', (value) => value.toUpperCase() === 'DENY'],
  ['x-content-type-options', (value) => value.toLowerCase() === 'nosniff'],
  ['referrer-policy', (value) => value === 'strict-origin-when-cross-origin'],
]

function expectedCspFromBuild() {
  const htmlPath = path.resolve(process.cwd(), 'dist', 'index.html')
  if (!existsSync(htmlPath)) return undefined
  const html = readFileSync(htmlPath, 'utf8')
  return html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1]
}

let response
try {
  response = await fetch(url, { method: 'HEAD', redirect: 'follow' })
} catch (error) {
  console.error(`Hosted header check FAILED: could not reach ${url}: ${error instanceof Error ? error.message : String(error)}`)
  process.exitCode = 1
}

if (!response) {
  // The failure above is already reported.
} else if (!response.ok) {
  console.error(`Hosted header check FAILED: ${url} returned HTTP ${response.status}.`)
  process.exitCode = 1
} else {
  const failures = []
  for (const [name, validate] of required) {
    const value = response.headers.get(name)
    if (!value) failures.push(`missing ${name}`)
    else if (!validate(value)) failures.push(`invalid ${name}: ${value}`)
  }

  const expectedCsp = expectedCspFromBuild()
  const liveCsp = response.headers.get('content-security-policy')
  if (expectedCsp && liveCsp && liveCsp !== expectedCsp) {
    failures.push('live CSP does not match dist/index.html CSP (API origin drift?)')
  }

  if (failures.length > 0) {
    console.error(`Hosted header check FAILED for ${url}: ${failures.join('; ')}`)
    process.exitCode = 1
  } else {
    console.log(`Hosted header check passed for ${url}.`)
  }
}
