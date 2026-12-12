import type { RequestHandler } from 'express'
import type { PrismaClient, Role } from '@prisma/client'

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

export function authenticate(_database: PrismaClient): RequestHandler {
  return (_request, response) => { response.sendStatus(501) }
}

export const requireAdmin: RequestHandler = (_request, response) => { response.sendStatus(501) }
