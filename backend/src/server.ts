import { existsSync } from 'node:fs'
import { app } from './app.js'
import { tokenConfiguration } from './auth/token.js'

if (existsSync('.env')) process.loadEnvFile('.env')
tokenConfiguration()

const port = Number(process.env.PORT ?? 5000)
app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`)
})
