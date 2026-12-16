import { buildApp } from '../backend/src/app.js'
import { createAuthContext } from '../backend/src/auth/context.js'
import { loadEnv } from '../backend/src/config/env.js'
import { checkDatabaseDependencies, createPools } from '../backend/src/db/client.js'
import type { FastifyInstance } from 'fastify'

type Cached = {
  app: FastifyInstance
  ready: Promise<void>
}

const globalForApp = globalThis as typeof globalThis & { __eyadatyApp?: Cached }

async function getApp(): Promise<FastifyInstance> {
  if (!globalForApp.__eyadatyApp) {
    const env = loadEnv()
    const pools = createPools({
      tenantUrl: env.DATABASE_URL,
      platformUrl: env.PLATFORM_DATABASE_URL,
      migrationUrl: env.MIGRATION_DATABASE_URL,
      max: env.DB_POOL_MAX,
    })

    const app = await buildApp({
      config: env,
      checkDependencies: () => checkDatabaseDependencies(pools),
      authContext: createAuthContext(env, pools),
    })

    const ready = app.ready()
    globalForApp.__eyadatyApp = { app, ready }
  }

  const cached = globalForApp.__eyadatyApp
  await cached.ready
  return cached.app
}

type VercelLikeRequest = {
  method?: string
  url?: string
  headers?: Record<string, string | string[] | undefined>
  body?: unknown
}

type VercelLikeResponse = {
  statusCode: number
  setHeader(name: string, value: string | string[]): void
  end(body?: string | Buffer): void
}

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse): Promise<void> {
  const app = await getApp()

  const headers: Record<string, string | string[]> = {}
  for (const [name, value] of Object.entries(req.headers ?? {})) {
    if (typeof value === 'string' || Array.isArray(value)) headers[name] = value
  }

  const method = (req.method ?? 'GET').toUpperCase()
  const payload =
    method === 'GET' || method === 'HEAD'
      ? undefined
      : typeof req.body === 'string'
        ? req.body
        : JSON.stringify(req.body ?? {})

  const injected = await app.inject({
    method: method as 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'HEAD',
    url: req.url ?? '/',
    headers,
    payload,
  })

  res.statusCode = injected.statusCode
  for (const [name, value] of Object.entries(injected.headers)) {
    if (typeof value === 'string' || Array.isArray(value)) res.setHeader(name, value)
  }
  res.end(injected.rawPayload)
}
