import express from 'express'
import type { PrismaClient } from '@prisma/client'
import { signAccessToken } from '../auth/token.js'
import { registerEventRoutes } from '../events/routes.js'
import { registerBookingRoutes } from '../bookings/routes.js'

export function createDemoApp(database: PrismaClient) {
  const demo = express()
  demo.locals.demo = true
  demo.post('/api/auth/login', async (request, response, next) => {
    const role = request.body?.role
    if ((role !== 'USER' && role !== 'ADMIN') || Object.keys(request.body).length !== 1) {
      response.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Choose Demo User or Demo Admin.' } })
      return
    }
    try {
      const user = await database.user.findUnique({
        where: { id: role === 'ADMIN' ? 'demo-admin' : 'demo-user' },
        select: { id: true, name: true, email: true, role: true },
      })
      if (!user || user.role !== role) {
        response.status(503).json({ error: { code: 'DEMO_UNAVAILABLE', message: 'Demo access is unavailable.' } })
        return
      }
      response.json({ user, accessToken: signAccessToken(user.id, true) })
    } catch (error) { next(error) }
  })
  registerEventRoutes(demo, database)
  registerBookingRoutes(demo, database)
  return demo
}
