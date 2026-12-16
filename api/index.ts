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
  query?: Record<string, string | string[] | undefined>
  headers?: Record<string, string | string[] | undefined>
  body?: unknown
}

type VercelLikeResponse = {
  on?(event: string, listener: () => void): void
  once?(event: string, listener: () => void): void
  statusCode: number
  setHeader?(name: string, value: string | string[]): void
  end?(body?: string | Buffer): void
}

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse): Promise<void> {
  const app = await getApp()

  const rewritten = req.query?.path
  const requested = Array.isArray(rewritten) ? rewritten[0] : rewritten
  const rawUrl = requested ?? req.url ?? '/'
  req.url = rawUrl.startsWith('/api/')
    ? rawUrl
    : `/api${rawUrl.startsWith('/') ? rawUrl : `/${rawUrl}`}`

  await new Promise<void>((resolve, reject) => {
    let settled = false
    const done = (error?: unknown) => {
      if (settled) return
      settled = true
      if (error) reject(error)
      else resolve()
    }

    res.once?.('finish', () => done())
    res.once?.('close', () => done())
    res.on?.('error', (error: unknown) => done(error))

    try {
      app.server.emit('request', req, res)
    } catch (error) {
      done(error)
    }
  })
}
