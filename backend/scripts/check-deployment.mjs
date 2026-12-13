import assert from 'node:assert/strict'
import { test } from 'node:test'

const url = process.argv[2]
if (!url) throw new Error('Pass the Evently website URL as the first argument.')

function get(path, token) {
  return fetch(new URL(path, url), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    signal: AbortSignal.timeout(30000),
  })
}

test('a direct login visit loads the app without a local API address', async () => {
  const page = await get('/login')
  assert.equal(page.status, 200)
  const html = await page.text()
  assert.match(html, /<title>Evently/)
  const script = html.match(/<script[^>]+src="([^"]+\.js)"/)?.[1]
  assert.ok(script, 'Expected the compiled frontend entry point')
  const bundle = await get(script)
  assert.equal(bundle.status, 200)
  assert.match(bundle.headers.get('content-type'), /javascript/)
  assert.ok(!/https?:\/\/(localhost|127\.0\.0\.1):\d+/.test(await bundle.text()), 'Frontend targets localhost')
})

test('API routes reach Express and protect the event list', async () => {
  const health = await get('/api/health')
  assert.equal(health.status, 200)
  assert.deepEqual(await health.json(), { status: 'ok' })
  assert.equal((await get('/api/events')).status, 401)
})

test('demo sign-in reads PostgreSQL and stays isolated from regular events', async () => {
  const login = await fetch(new URL('/demo/api/auth/login', url), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'USER' }),
    signal: AbortSignal.timeout(30000),
  })
  assert.equal(login.status, 200)
  const { accessToken, user } = await login.json()
  assert.equal(user.role, 'USER')
  assert.ok(accessToken)
  const events = await get('/demo/api/events', accessToken)
  assert.equal(events.status, 200)
  assert.ok(Array.isArray((await events.json()).events))
  assert.equal((await get('/api/events', accessToken)).status, 401)
})
