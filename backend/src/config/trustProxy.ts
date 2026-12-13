import { BlockList, isIP } from 'node:net'
import type { FastifyServerOptions } from 'fastify'

export const TRUST_PROXY_PRESETS = ['loopback', 'linklocal', 'uniquelocal'] as const
export type TrustProxyPreset = (typeof TRUST_PROXY_PRESETS)[number]
export type TrustProxyValue = false | TrustProxyPreset | string[]

export type ParseTrustProxyResult =
  | { ok: true; value: TrustProxyValue }
  | { ok: false; error: string }

const PRESET_CIDRS: Record<TrustProxyPreset, readonly string[]> = {
  loopback: ['127.0.0.0/8', '::1/128'],
  linklocal: ['169.254.0.0/16', 'fe80::/10'],
  uniquelocal: ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', 'fc00::/7'],
}

function isPreset(value: string): value is TrustProxyPreset {
  return (TRUST_PROXY_PRESETS as readonly string[]).includes(value)
}

function validateCidr(value: string): string | undefined {
  const parts = value.split('/')
  if (parts.length > 2) return 'must be an IP address or CIDR range'

  const [address, prefixValue] = parts
  const family = address ? isIP(address) : 0
  if (!address || family === 0) return 'contains an invalid IP address'

  if (prefixValue !== undefined) {
    if (!/^\d+$/.test(prefixValue)) return 'contains an invalid CIDR prefix'
    const prefix = Number(prefixValue)
    const maximum = family === 4 ? 32 : 128
    // A /0 (and very broad ranges) effectively trusts every client and must
    // never be used as a proxy allow-list.
    const minimum = family === 4 ? 8 : 16
    if (prefix < minimum || prefix > maximum) {
      return `CIDR prefixes must be between /${minimum} and /${maximum}`
    }
  }

  return undefined
}

/**
 * Parses TRUST_PROXY without ever accepting a boolean "trust every proxy"
 * value. The only accepted forms are:
 *   - false/off/0
 *   - loopback (e.g. the local cloudflared process)
 *   - linklocal
 *   - uniquelocal (private container/host networks)
 *   - a comma-separated list of explicit IP addresses or CIDR ranges
 */
export function parseTrustProxy(raw: string): ParseTrustProxyResult {
  const value = raw.trim()
  const normalized = value.toLowerCase()

  if (value === '' || normalized === 'false' || normalized === 'off' || value === '0') {
    return { ok: true, value: false }
  }

  if (normalized === 'true' || normalized === 'on' || value === '1') {
    return {
      ok: false,
      error:
        'TRUST_PROXY=true is unsafe because it trusts X-Forwarded-For from any peer; use loopback, linklocal, uniquelocal, or explicit CIDRs',
    }
  }

  if (isPreset(normalized)) return { ok: true, value: normalized }

  const cidrs = value
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0)
  if (cidrs.length === 0) {
    return { ok: false, error: 'must contain at least one IP address or CIDR range' }
  }

  for (const cidr of cidrs) {
    const error = validateCidr(cidr)
    if (error) return { ok: false, error: `${cidr} ${error}` }
  }

  return { ok: true, value: cidrs }
}

function addCidr(list: BlockList, cidr: string): void {
  const [address, prefixValue] = cidr.split('/')
  if (!address) return
  const family = isIP(address)
  if (family === 0) return
  const prefix = prefixValue === undefined ? (family === 4 ? 32 : 128) : Number(prefixValue)
  list.addSubnet(address, prefix, family === 4 ? 'ipv4' : 'ipv6')
}

function normalizeAddress(address: string): string {
  const withoutZone = address.trim().split('%')[0] ?? address
  if (withoutZone.toLowerCase().startsWith('::ffff:')) {
    const ipv4 = withoutZone.slice('::ffff:'.length)
    if (isIP(ipv4) === 4) return ipv4
  }
  return withoutZone
}

/**
 * Converts the validated setting into Fastify's trustProxy option. A function
 * is used so only peers that match the configured loopback/private/explicit
 * ranges can contribute X-Forwarded-For hops.
 */
export function createTrustProxy(value: TrustProxyValue): FastifyServerOptions['trustProxy'] {
  if (value === false) return false

  const list = new BlockList()
  if (typeof value === 'string') {
    for (const cidr of PRESET_CIDRS[value]) addCidr(list, cidr)
  } else {
    for (const cidr of value) addCidr(list, cidr)
  }

  return (address: string) => {
    const normalized = normalizeAddress(address)
    const family = isIP(normalized)
    if (family === 4) return list.check(normalized, 'ipv4')
    if (family === 6) return list.check(normalized, 'ipv6')
    return false
  }
}
