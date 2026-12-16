import type { IncomingMessage, ServerResponse } from 'node:http'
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

    // Vercel may set NODE_ENV=production; Fastify is already configured.
    const ready = app.ready()
    globalForApp.__eyadatyApp = { app, ready }
  }

  const cached = globalForApp.__eyadatyApp
  await cached.ready
  return cached.app
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const app = await getApp()
  // Fastify listens on an internal server; emitting the request lets it handle
  // routing/middleware without binding a port (required for Vercel functions).
  app.server.emit('request', req, res)
}
