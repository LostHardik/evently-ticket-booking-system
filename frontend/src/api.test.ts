import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiRequest, ApiError } from './api'

afterEach(() => vi.unstubAllGlobals())

describe('API client', () => {
  it('sends JSON with a bearer token and reads a JSON response', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ value: 2 }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetcher)
    await expect(apiRequest<{ value: number }>('/api/example', { method: 'POST', body: { value: 1 }, token: 'abc' })).resolves.toEqual({ value: 2 })
    expect(fetcher).toHaveBeenCalledWith(expect.stringContaining('/api/example'), expect.objectContaining({ method: 'POST', body: '{"value":1}', headers: expect.objectContaining({ Authorization: 'Bearer abc', 'Content-Type': 'application/json' }) }))
  })

  it('accepts an empty 204 response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })))
    await expect(apiRequest<void>('/api/example', { method: 'DELETE' })).resolves.toBeUndefined()
  })

  it('exposes backend errors and clears expired authentication', async () => {
    const expired = vi.fn()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { code: 'INVALID_TOKEN', message: 'Session expired.' } }), { status: 401 })))
    await expect(apiRequest('/api/example', { token: 'old', onUnauthorized: expired })).rejects.toMatchObject({ status: 401, code: 'INVALID_TOKEN', message: 'Session expired.' })
    expect(expired).toHaveBeenCalledOnce()
  })

  it('reports network failures clearly', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    await expect(apiRequest('/api/example')).rejects.toBeInstanceOf(ApiError)
    await expect(apiRequest('/api/example')).rejects.toThrow(/connect/i)
  })
})
