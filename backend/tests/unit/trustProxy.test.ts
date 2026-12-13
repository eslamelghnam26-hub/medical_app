import Fastify from 'fastify'
import { afterEach, describe, expect, it } from 'vitest'
import { createTrustProxy, parseTrustProxy } from '../../src/config/trustProxy.js'
import { stripQueryString } from '../../src/lib/redactUrl.js'

const apps: ReturnType<typeof Fastify>[] = []

afterEach(async () => {
  while (apps.length) await apps.pop()?.close()
})

describe('TRUST_PROXY parser', () => {
  it('defaults to disabled and accepts only scoped trust settings', () => {
    expect(parseTrustProxy('false')).toEqual({ ok: true, value: false })
    expect(parseTrustProxy('off')).toEqual({ ok: true, value: false })
    expect(parseTrustProxy('loopback')).toEqual({ ok: true, value: 'loopback' })
    expect(parseTrustProxy('linklocal')).toEqual({ ok: true, value: 'linklocal' })
    expect(parseTrustProxy('uniquelocal')).toEqual({ ok: true, value: 'uniquelocal' })
    expect(parseTrustProxy('203.0.113.0/24, 2001:db8::/32')).toEqual({
      ok: true,
      value: ['203.0.113.0/24', '2001:db8::/32'],
    })
  })

  it('rejects blanket proxy trust and malformed ranges', () => {
    expect(parseTrustProxy('true').ok).toBe(false)
    expect(parseTrustProxy('on').ok).toBe(false)
    expect(parseTrustProxy('0.0.0.0/0').ok).toBe(false)
    expect(parseTrustProxy('::/0').ok).toBe(false)
    expect(parseTrustProxy('0.0.0.0/7').ok).toBe(false)
    expect(parseTrustProxy('not-an-ip').ok).toBe(false)
    expect(parseTrustProxy('203.0.113.0/33').ok).toBe(false)
  })
})

describe('trusted proxy matching', () => {
  function appFor(value: Parameters<typeof createTrustProxy>[0]) {
    const app = Fastify({ trustProxy: createTrustProxy(value) })
    apps.push(app)
    app.get('/ip', async (request) => ({ ip: request.ip }))
    return app
  }

  it('trusts loopback and IPv4-mapped loopback addresses only', () => {
    const trust = createTrustProxy('loopback') as (address: string) => boolean
    expect(trust('127.0.0.1')).toBe(true)
    expect(trust('127.20.30.40')).toBe(true)
    expect(trust('::1')).toBe(true)
    expect(trust('::ffff:127.0.0.1')).toBe(true)
    expect(trust('203.0.113.10')).toBe(false)
  })

  it('matches explicit proxy CIDRs and ignores X-Forwarded-For from untrusted peers', async () => {
    const app = appFor(['203.0.113.0/24'])
    const untrusted = await app.inject({
      method: 'GET',
      url: '/ip',
      headers: { 'x-forwarded-for': '198.51.100.7' },
      remoteAddress: '127.0.0.1',
    })
    expect(untrusted.json()).toEqual({ ip: '127.0.0.1' })

    const trusted = await app.inject({
      method: 'GET',
      url: '/ip',
      headers: { 'x-forwarded-for': '198.51.100.7' },
      remoteAddress: '203.0.113.9',
    })
    expect(trusted.json()).toEqual({ ip: '198.51.100.7' })
  })

  it('uses the rightmost untrusted hop when the local tunnel is trusted', async () => {
    const app = appFor('loopback')
    const response = await app.inject({
      method: 'GET',
      url: '/ip',
      headers: { 'x-forwarded-for': '192.0.2.200, 198.51.100.7' },
      remoteAddress: '127.0.0.1',
    })
    expect(response.json()).toEqual({ ip: '198.51.100.7' })
  })

  it('ignores X-Forwarded-For entirely when trust is disabled', async () => {
    const app = appFor(false)
    const response = await app.inject({
      method: 'GET',
      url: '/ip',
      headers: { 'x-forwarded-for': '198.51.100.7' },
      remoteAddress: '127.0.0.1',
    })
    expect(response.json()).toEqual({ ip: '127.0.0.1' })
  })
})

describe('request URL redaction', () => {
  it('removes query strings and fragments while keeping the route path', () => {
    expect(stripQueryString('/api/v1/tenant/patients?search=name&phone=+966500000123')).toBe(
      '/api/v1/tenant/patients',
    )
    expect(stripQueryString('/api/v1/auth/me#fragment')).toBe('/api/v1/auth/me')
    expect(stripQueryString('?token=secret')).toBe('/')
    expect(stripQueryString('/api/v1/health')).toBe('/api/v1/health')
  })
})
