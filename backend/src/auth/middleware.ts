import type { RequestHandler } from 'express'
import type { PrismaClient, Role } from '@prisma/client'
import jwt from 'jsonwebtoken'
import { tokenConfiguration } from './token.js'

export interface AuthenticatedUser {
  id: string
  name: string
  email: string
  role: Role
}

declare module 'express-serve-static-core' {
  interface Request {
    authenticatedUser?: AuthenticatedUser
  }
}

export function authenticate(database: PrismaClient): RequestHandler {
  return async (request, response, next) => {
    const match = /^Bearer ([^\s]+)$/.exec(request.header('Authorization') ?? '')
    if (!match) {
      response.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } })
      return
    }

    let subject: string
    try {
      const { secret } = tokenConfiguration()
      const decoded = jwt.verify(match[1], secret, { algorithms: ['HS256'] })
      if (typeof decoded === 'string' || typeof decoded.sub !== 'string' || !decoded.sub) throw new Error('Invalid token subject')
      if ((decoded.demo === true) !== (request.app.locals.demo === true)) throw new Error('Wrong token scope')
      subject = decoded.sub
    } catch {
      response.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } })
      return
    }

    try {
      const user = await database.user.findUnique({
        where: { id: subject },
        select: { id: true, name: true, email: true, role: true },
      })
      if (!user) {
        response.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } })
        return
      }
      request.authenticatedUser = user
      next()
    } catch (error) {
      next(error)
    }
  }
}

export const requireAdmin: RequestHandler = (request, response, next) => {
  if (!request.authenticatedUser) {
    response.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required.' } })
    return
  }
  if (request.authenticatedUser.role !== 'ADMIN') {
    response.status(403).json({ error: { code: 'FORBIDDEN', message: 'Administrator access required.' } })
    return
  }
  next()
}
