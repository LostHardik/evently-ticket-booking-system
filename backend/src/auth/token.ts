import jwt from 'jsonwebtoken'

export function tokenConfiguration() {
  const secret = process.env.JWT_SECRET
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('JWT_SECRET must contain at least 32 bytes.')
  }

  const duration = process.env.JWT_EXPIRES_IN ?? '1h'
  const match = /^(\d+)([smhd])$/.exec(duration)
  if (!match) throw new Error('JWT_EXPIRES_IN must use seconds, minutes, hours, or days (for example, 1h).')
  const multiplier = { s: 1, m: 60, h: 3600, d: 86400 }[match[2] as 's' | 'm' | 'h' | 'd']
  const expiresIn = Number(match[1]) * multiplier
  if (!Number.isSafeInteger(expiresIn) || expiresIn <= 0) throw new Error('JWT_EXPIRES_IN must be positive.')
  return { secret, expiresIn }
}

export function signAccessToken(userId: string, demo = false): string {
  const { secret, expiresIn } = tokenConfiguration()
  return jwt.sign(demo ? { demo: true } : {}, secret, { algorithm: 'HS256', subject: userId, expiresIn })
}
