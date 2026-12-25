"use client"

import { createContext, useContext } from "react"
import { DEFAULT_TIMEZONE } from "@/lib/format-tz"

/**
 * Exposes the signed-in user's IANA timezone (`users.timezone`) to client
 * components — the counterpart of Laravel's shared Inertia `timezone` prop that
 * every `formatInTz(value, timezone)` call reads.
 *
 *   const tz = useTimezone()
 *   formatInTz(row.created_at, tz)
 */
const TimezoneContext = createContext<string>(DEFAULT_TIMEZONE)

export function TimezoneProvider({
  timezone,
  children,
}: {
  timezone: string | null | undefined
  children: React.ReactNode
}) {
  return (
    <TimezoneContext.Provider value={timezone || DEFAULT_TIMEZONE}>
      {children}
    </TimezoneContext.Provider>
  )
}

export function useTimezone(): string {
  return useContext(TimezoneContext)
}
