import express from 'express'
import cors from 'cors'
import { existsSync } from 'node:fs'

if (existsSync('.env')) process.loadEnvFile()

const app = express()
app.use(cors({ origin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173' }))
app.use(express.json())

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }))

const port = Number(process.env.PORT ?? 4000)
app.listen(port, () => console.log(`API listening on http://localhost:${port}`))
