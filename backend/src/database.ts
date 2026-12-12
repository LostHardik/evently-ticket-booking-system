import { existsSync } from 'node:fs'
import { PrismaClient } from '@prisma/client'

if (existsSync('.env')) process.loadEnvFile('.env')

export const database = new PrismaClient()
