import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildFrontendCsp } from '../src/lib/frontendCsp'
import { buildFrontendSecurityHeaders } from '../src/lib/staticSecurityHeaders'

const html = readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8')
const productionEnv = readFileSync(path.resolve(process.cwd(), '.env.production'), 'utf8')
const productionApiUrl = productionEnv.match(/^VITE_API_BASE_URL=(.+)$/m)?.[1]?.trim()
const productionCsp = buildFrontendCsp({ apiBaseUrl: productionApiUrl })
const wasmerConfig = readFileSync(path.resolve(process.cwd(), 'settings', 'config.toml'), 'utf8')

describe('frontend document CSP', () => {
  it('uses the generated CSP placeholder and no external font hosts', () => {
    expect(html).toContain('<meta http-equiv="Content-Security-Policy" content="__EYADATY_CSP__" />')
    expect(html).not.toContain('fonts.googleapis.com')
    expect(html).not.toContain('fonts.gstatic.com')
  })

  it('keeps production scripts, styles and fonts same-origin only', () => {
    const csp = buildFrontendCsp()
    expect(csp).toContain("default-src 'self'")
    expect(csp).toContain("script-src 'self';")
    expect(csp).toContain("style-src 'self';")
    expect(csp).toContain("font-src 'self'")
    expect(csp).toContain("object-src 'none'")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).not.toContain('unsafe-inline')
    expect(csp).toContain("connect-src 'self'")
  })

  it('adds the configured API origin and dev-only hot-reload allowances', () => {
    const production = buildFrontendCsp({ apiBaseUrl: 'https://api.example.test/api/v1' })
    expect(production).toContain("connect-src 'self' https://api.example.test")

    const dev = buildFrontendCsp({ dev: true, host: 'localhost', port: 5174 })
    expect(dev).toContain("script-src 'self' 'unsafe-inline'")
    expect(dev).toContain("style-src 'self' 'unsafe-inline'")
    expect(dev).toContain('http://127.0.0.1:3000')
    expect(dev).toContain('ws://localhost:5174')
    expect(dev).toContain('ws://127.0.0.1:5174')

    const strict = buildFrontendCsp({ additionalConnectOrigins: ['https://cdn.example.test'] })
    expect(strict).toContain("connect-src 'self' https://cdn.example.test")
    expect(strict).not.toContain('unsafe-inline')
  })

  it('builds real HTTP security headers without relaxing the document CSP', () => {
    const headers = Object.fromEntries(
      buildFrontendSecurityHeaders({ apiBaseUrl: productionApiUrl }).map(({ name, value }) => [name, value]),
    )
    expect(headers['Content-Security-Policy']).toBe(productionCsp)
    expect(headers['Strict-Transport-Security']).toBe('max-age=63072000; includeSubDomains')
    expect(headers['X-Frame-Options']).toBe('DENY')
    expect(headers['X-Content-Type-Options']).toBe('nosniff')
    expect(headers['Referrer-Policy']).toBe('strict-origin-when-cross-origin')
    expect(headers['Permissions-Policy']).toBe('camera=(), microphone=(), geolocation=()')
    expect(headers['Content-Security-Policy']).not.toContain('unsafe-inline')
  })

  it('keeps the Wasmer static-host header config in sync with the production API origin', () => {
    expect(wasmerConfig).toContain(`Content-Security-Policy = "${productionCsp}"`)
    expect(wasmerConfig).toContain('Strict-Transport-Security = "max-age=63072000; includeSubDomains"')
    expect(wasmerConfig).toContain('X-Frame-Options = "DENY"')
    expect(wasmerConfig).toContain('X-Content-Type-Options = "nosniff"')
    expect(wasmerConfig).toContain('directory-listing = false')
  })
})
