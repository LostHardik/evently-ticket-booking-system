import { execFileSync } from 'node:child_process'

const demo = process.env.DEMO_ENABLED === 'true'
const production = process.env.VERCEL_ENV === 'production'
if (production && (!process.env.DATABASE_URL || !process.env.JWT_SECRET)) {
  throw new Error('Production requires DATABASE_URL and JWT_SECRET.')
}

function run(script, env = {}) {
  execFileSync('npm', ['run', script, '-w', 'backend'], {
    env: { ...process.env, ...env }, stdio: 'inherit',
  })
}

run('db:generate')
run('build')
execFileSync('npm', ['run', 'build', '-w', 'frontend'], {
  env: { ...process.env, VITE_API_BASE_URL: '/', VITE_ENABLE_DEMO: String(demo) },
  stdio: 'inherit',
})

// Use a direct connection for migration locks. Never migrate production from a preview.
if (production) {
  const DATABASE_URL = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL
  run('db:migrate:deploy', { DATABASE_URL })
  if (demo) {
    // Neon needs an explicit search path for the seed transaction's current_schema() check.
    const direct = new URL(DATABASE_URL)
    direct.searchParams.set('options', '-c search_path=evently_demo')
    run('demo:setup', { DATABASE_URL: direct.href })
  }
}
