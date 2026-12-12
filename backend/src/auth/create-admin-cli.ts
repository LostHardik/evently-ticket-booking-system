import { Writable } from 'node:stream'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import { database } from '../database.js'
import { createAdministrator } from './createAdmin.js'

async function hiddenPassword(): Promise<string> {
  const mutedOutput = new Writable({ write(_chunk, _encoding, callback) { callback() } })
  const prompt = createInterface({ input: stdin, output: mutedOutput, terminal: true })
  stdout.write('Password: ')
  try {
    return await prompt.question('')
  } finally {
    prompt.close()
    stdout.write('\n')
  }
}

async function main() {
  if (!stdin.isTTY) throw new Error('Run this command in an interactive terminal.')
  const prompt = createInterface({ input: stdin, output: stdout })
  let name: string
  let email: string
  try {
    name = await prompt.question('Name: ')
    email = await prompt.question('Email: ')
  } finally {
    prompt.close()
  }
  const password = await hiddenPassword()
  const admin = await createAdministrator(database, { name, email, password })
  stdout.write(`Administrator created: ${admin.email}\n`)
}

try {
  await main()
} catch (error) {
  const message = error instanceof Error && /^(Invalid administrator credentials|Email is already registered|Run this command in an interactive terminal)/.test(error.message)
    ? error.message : 'Administrator creation failed.'
  process.stderr.write(`${message}\n`)
  process.exitCode = 1
} finally {
  await database.$disconnect()
}
