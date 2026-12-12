export class ApiError extends Error {
  constructor(message: string, public status = 0, public code = 'NETWORK_ERROR') {
    super(message)
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
  token?: string
  signal?: AbortSignal
  onUnauthorized?: () => void
}

const baseUrl = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:5000').replace(/\/$/, '')

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: options.method ?? 'GET',
      headers: {
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      signal: options.signal,
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error
    throw new ApiError('Could not connect to the server. Please try again.')
  }
  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => null) as { error?: { code?: string, message?: string } } | null
  if (!response.ok) {
    if (response.status === 401 && options.token) options.onUnauthorized?.()
    throw new ApiError(data?.error?.message ?? `Request failed (${response.status}).`, response.status, data?.error?.code)
  }
  return data as T
}
