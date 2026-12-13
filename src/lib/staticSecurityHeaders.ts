import { buildFrontendCsp, type FrontendCspOptions } from './frontendCsp'

export type StaticHeader = {
  name: string
  value: string
}

export const FRONTEND_HSTS = 'max-age=63072000; includeSubDomains'

/**
 * HTTP response headers for the hosted frontend document. These are served by
 * the static host/CDN, not by a <meta> tag, so frame-ancestors and HSTS are
 * actually enforced. Keep the CSP identical to the generated meta CSP so local
 * preview and production behave the same.
 */
export function buildFrontendSecurityHeaders(options: FrontendCspOptions = {}): StaticHeader[] {
  return [
    { name: 'Content-Security-Policy', value: buildFrontendCsp(options) },
    { name: 'Strict-Transport-Security', value: FRONTEND_HSTS },
    { name: 'X-Frame-Options', value: 'DENY' },
    { name: 'X-Content-Type-Options', value: 'nosniff' },
    { name: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { name: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  ]
}
