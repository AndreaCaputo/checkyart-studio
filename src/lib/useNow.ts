import { useEffect, useState } from 'react'

/** Current time, refreshed every 20s ("today" for deadlines, service timers). */
export function useNow(intervalMs = 20_000) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}
