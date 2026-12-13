import { useEffect, useReducer } from 'react'

// Recheck availability at the next start time, even if the page stays idle.
export function useEventClock(startTimes: string[], fixedTime?: Date) {
  const [tick, refresh] = useReducer(count => count + 1, 0)
  const now = fixedTime ?? new Date()
  let next = Infinity
  for (const time of startTimes) {
    const start = Date.parse(time)
    if (start > now.getTime() && start < next) next = start
  }

  useEffect(() => {
    if (fixedTime || !Number.isFinite(next)) return
    // Browsers limit a single timeout to about 25 days.
    const delay = Math.min(next - Date.now(), 2_147_483_647)
    const timer = window.setTimeout(refresh, delay)
    return () => window.clearTimeout(timer)
  }, [fixedTime, next, tick])

  return now
}
