import { Prisma, type PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import { registrationDetails } from './credentials.js'

export async function createAdministrator(database: PrismaClient, input: unknown) {
  const details = registrationDetails(input)
  if (!details) throw new Error('Invalid administrator credentials.')
  try {
    return await database.user.create({
      data: {
        name: details.name,
        email: details.email,
        passwordHash: await bcrypt.hash(details.password, 12),
        role: 'ADMIN',
      },
      select: { id: true, name: true, email: true, role: true },
    })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new Error('Email is already registered.', { cause: error })
    }
    throw error
  }
}
