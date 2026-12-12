import express, { type Express } from 'express'

export function createApp(registerRoutes?: (application: Express) => void): Express {
  const application = express()
  application.get('/api/health', (_request, response) => {
    response.json({ status: 'ok' })
  })
  registerRoutes?.(application)
  return application
}

export const app = createApp()
