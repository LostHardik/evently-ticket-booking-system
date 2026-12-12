import type { Express } from 'express'
import { Prisma, type PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { loginDetails, registrationDetails } from './credentials.js'
import { signAccessToken } from './token.js'

export function registerAuthRoutes(application: Express, database: PrismaClient): void {
  application.post('/api/auth/register', async (request, response, next) => {
    const details = registrationDetails(request.body)
    if (!details) {
      response.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Invalid registration details.' } })
      return
    }

    try {
      const passwordHash = await bcrypt.hash(details.password, 12)
      const user = await database.user.create({
        data: { name: details.name, email: details.email, passwordHash, role: 'USER' },
        select: { id: true, name: true, email: true, role: true },
      })
      response.status(201).json({ user })
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        response.status(409).json({ error: { code: 'EMAIL_EXISTS', message: 'Email is already registered.' } })
        return
      }
      next(error)
    }
  })

  application.post('/api/auth/login', async (request, response, next) => {
    const details = loginDetails(request.body)
    if (!details) {
      response.status(400).json({ error: { code: 'INVALID_INPUT', message: 'Invalid login details.' } })
      return
    }

    try {
      const user = await database.user.findUnique({ where: { email: details.email } })
      if (!user || !await bcrypt.compare(details.password, user.passwordHash)) {
        response.status(401).json({ error: { code: 'INVALID_CREDENTIALS', message: 'Incorrect email or password.' } })
        return
      }
      const accessToken = signAccessToken(user.id)
      response.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role }, accessToken })
    } catch (error) {
      next(error)
    }
  })
}
