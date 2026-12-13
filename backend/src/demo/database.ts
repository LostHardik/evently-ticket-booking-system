export function demoUrl() {
  const url = new URL(process.env.DATABASE_URL!)
  if (url.searchParams.getAll('schema').includes('evently_demo')) {
    throw new Error('DATABASE_URL must point to the regular application schema.')
  }
  url.searchParams.set('schema', 'evently_demo')
  return url.href
}
