import express, { type Express } from 'express'
import cors from 'cors'
import { PrismaClient } from '@prisma/client'
import { createDemoApp } from './demo/app.js'
import { demoUrl } from './demo/database.js'
import { database } from './database.js'
import { registerAuthRoutes } from './auth/routes.js'
import { registerEventRoutes } from './events/routes.js'
import { registerBookingRoutes } from './bookings/routes.js'

function allowsOrigin(origin: string | undefined): boolean {
  if (!origin) return true
  const { NODE_ENV, FRONTEND_ORIGIN, DEV_FRONTEND_PORTS } = process.env
  if (NODE_ENV === 'production') return origin === FRONTEND_ORIGIN
  if (origin === (FRONTEND_ORIGIN ?? 'http://localhost:5173')) return true
  if (NODE_ENV !== 'development' || !DEV_FRONTEND_PORTS) return false

  const local = /^http:\/\/(?:localhost|127\.0\.0\.1):(\d+)$/.exec(origin)
  return !!local && DEV_FRONTEND_PORTS.split(',').some(port => port.trim() === local[1])
}

export function createApp(registerRoutes?: (application: Express) => void, authDatabase: PrismaClient = database, demoDatabase?: PrismaClient): Express {
  const application = express()
  application.use(cors({
    origin: (origin, callback) => callback(null, allowsOrigin(origin)),
  }))
  application.use(express.json())
  if (demoDatabase) application.use('/demo', createDemoApp(demoDatabase))

  application.get('/api/health', (_request, response) => {
    response.json({ status: 'ok' })
  })
  registerAuthRoutes(application, authDatabase)
  registerEventRoutes(application, authDatabase)
  registerBookingRoutes(application, authDatabase)
  registerRoutes?.(application)

  application.use((_request, response) => {
    response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } })
  })
  application.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
    if (error instanceof SyntaxError && 'body' in error) {
      response.status(400).json({ error: { code: 'INVALID_JSON', message: 'Malformed JSON request body' } })
      return
    }
    response.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } })
  })
  return application
}

const demoDatabase = process.env.DEMO_ENABLED === 'true' ? new PrismaClient({ datasourceUrl: demoUrl() }) : undefined
export const app = createApp(undefined, database, demoDatabase)
