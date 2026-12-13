import request from 'supertest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { app, createApp } from './app.js'

describe('GET /api/health', () => {
  it('reports that the API is running without claiming database connectivity', async () => {
    const response = await request(app).get('/api/health')

    expect(response.status).toBe(200)
    expect(response.headers['content-type']).toMatch(/application\/json/)
    expect(response.body).toEqual({ status: 'ok' })
  })
})

describe('API request handling', () => {
  it('returns a JSON 404 for an unknown route', async () => {
    const response = await request(app).get('/api/unknown')

    expect(response.status).toBe(404)
    expect(response.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Route not found' } })
  })

  it('returns a JSON 400 for malformed request JSON', async () => {
    const response = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"broken":')

    expect(response.status).toBe(400)
    expect(response.body).toEqual({ error: { code: 'INVALID_JSON', message: 'Malformed JSON request body' } })
  })

  it('hides internal error details in a JSON 500 response', async () => {
    const testApp = createApp(application => {
      application.get('/test-error', () => { throw new Error('private database password') })
    })
    const response = await request(testApp).get('/test-error')

    expect(response.status).toBe(500)
    expect(response.body).toEqual({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } })
    expect(response.text).not.toContain('private database password')
    expect(response.text).not.toContain('stack')
  })

  afterEach(() => vi.unstubAllEnvs())

  it('allows the default frontend origin when none is configured', async () => {
    vi.stubEnv('FRONTEND_ORIGIN', undefined)
    const response = await request(app).get('/api/health').set('Origin', 'http://localhost:5173')

    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173')
  })

  it('uses the configured frontend origin instead of the default', async () => {
    const origin = 'http://127.0.0.1:5196'
    vi.stubEnv('FRONTEND_ORIGIN', origin)
    const allowed = await request(app).get('/api/health').set('Origin', origin)
    const denied = await request(app).get('/api/health').set('Origin', 'http://localhost:5173')

    expect(allowed.headers['access-control-allow-origin']).toBe(origin)
    expect(denied.headers['access-control-allow-origin']).toBeUndefined()
  })

  it('does not grant CORS access to another origin', async () => {
    vi.stubEnv('FRONTEND_ORIGIN', 'http://localhost:5173')
    const response = await request(app).get('/api/health').set('Origin', 'https://other.example')

    expect(response.headers['access-control-allow-origin']).toBeUndefined()
  })

  describe('local frontend ports', () => {
    it.each(['http://localhost:5174', 'http://127.0.0.1:5175', 'http://localhost:5196'])(
      'allows demo login preflight from %s in development',
      async origin => {
        vi.stubEnv('NODE_ENV', 'development')
        vi.stubEnv('FRONTEND_ORIGIN', 'http://localhost:5173')
        vi.stubEnv('DEV_FRONTEND_PORTS', '5173,5174, 5175,5196')
        const response = await request(app).options('/demo/api/auth/login')
          .set('Origin', origin)
          .set('Access-Control-Request-Method', 'POST')
          .set('Access-Control-Request-Headers', 'content-type')

        expect(response.headers['access-control-allow-origin']).toBe(origin)
        expect(response.status).toBe(204)
      },
    )

    it.each(['http://localhost:5176', 'http://localhost.example:5174', 'http://192.168.1.1:5174'])(
      'rejects unlisted development origin %s',
      async origin => {
        vi.stubEnv('NODE_ENV', 'development')
        vi.stubEnv('FRONTEND_ORIGIN', 'http://localhost:5173')
        vi.stubEnv('DEV_FRONTEND_PORTS', '5173,5174,5175')
        const response = await request(app).get('/api/health').set('Origin', origin)

        expect(response.headers['access-control-allow-origin']).toBeUndefined()
      },
    )

    it('only grants the configured frontend origin in production', async () => {
      vi.stubEnv('NODE_ENV', 'production')
      vi.stubEnv('FRONTEND_ORIGIN', 'https://evently.example')
      vi.stubEnv('DEV_FRONTEND_PORTS', '5173,5174,5175')
      const allowed = await request(app).get('/api/health').set('Origin', 'https://evently.example')
      const denied = await request(app).get('/api/health').set('Origin', 'http://localhost:5174')

      expect(allowed.headers['access-control-allow-origin']).toBe('https://evently.example')
      expect(denied.headers['access-control-allow-origin']).toBeUndefined()
    })

    it('does not default to localhost in production', async () => {
      vi.stubEnv('NODE_ENV', 'production')
      vi.stubEnv('FRONTEND_ORIGIN', undefined)
      const response = await request(app).get('/api/health').set('Origin', 'http://localhost:5173')

      expect(response.headers['access-control-allow-origin']).toBeUndefined()
    })
  })
})
