import type { PrismaClient } from '@prisma/client'

export async function createAdministrator(_database: PrismaClient, _input: unknown) {
  throw new Error('Administrator creation is not implemented.')
}
