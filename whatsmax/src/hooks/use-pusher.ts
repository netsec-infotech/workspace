"use client"

import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import Pusher, { type Channel, type PresenceChannel } from "pusher-js"

/**
 * Browser realtime client.
 *
 * Configuration comes from the SERVER at runtime — the admin-saved Pusher
 * settings (`pusher_app_key`, `pusher_app_cluster`, `pusher_enabled`) resolved
 * by `getRealtimeClientConfig()` in `@/lib/pusher` and handed down by an RSC
 * page through `configureRealtime()`. This is the port of Laravel sharing
 * `pusher {key, cluster, enabled}` via HandleInertiaRequests → echo.js. The
 * build-time `NEXT_PUBLIC_PUSHER_*` vars are only a fallback for pages that
 * never received a server config.
 */

export interface RealtimeClientConfig {
  enabled: boolean
  key: string | null
  cluster: string
}

let serverConfig: RealtimeClientConfig | null = null
let sharedClient: Pusher | null = null
let sharedClientSignature = ""
const listeners = new Set<() => void>()

function effectiveConfig(): RealtimeClientConfig {
  if (serverConfig) return serverConfig
  const key = process.env.NEXT_PUBLIC_PUSHER_KEY || null
  return {
    enabled: Boolean(key),
    key,
    cluster: process.env.NEXT_PUBLIC_PUSHER_CLUSTER || "mt1",
  }
}

function signatureOf(config: RealtimeClientConfig): string {
  return config.enabled && config.key ? `${config.key}@${config.cluster}` : ""
}

/** Apply the server-provided config; reconnects when the key/cluster changed. */
export function configureRealtime(config: RealtimeClientConfig | null | undefined): void {
  if (!config) return
  const before = signatureOf(effectiveConfig())
  serverConfig = config
  const after = signatureOf(config)
  if (before === after) return
  if (sharedClient && sharedClientSignature !== after) {
    sharedClient.disconnect()
    sharedClient = null
    sharedClientSignature = ""
  }
  for (const listener of listeners) listener()
}

function subscribeConfig(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function getClient(): Pusher | null {
  const config = effectiveConfig()
  const signature = signatureOf(config)
  if (!signature || !config.key) return null
  if (!sharedClient || sharedClientSignature !== signature) {
    sharedClient?.disconnect()
    sharedClient = new Pusher(config.key, {
      cluster: config.cluster,
      authEndpoint: "/api/broadcasting/auth",
      forceTLS: true,
    })
    sharedClientSignature = signature
  }
  return sharedClient
}

/** Config signature as React state — changes when `configureRealtime` swaps it. */
function useRealtimeSignature(): string {
  return useSyncExternalStore(
    subscribeConfig,
    () => signatureOf(effectiveConfig()),
    () => ""
  )
}

/** False when realtime is off / unconfigured — callers fall back to polling. */
export function useRealtimeEnabled(): boolean {
  return useRealtimeSignature() !== ""
}

type Handlers = Record<string, (data: unknown) => void>

/**
 * Subscribe to a Pusher channel and bind event handlers for the lifetime of the
 * component. No-ops gracefully when Pusher isn't configured.
 */
export function usePusherChannel(channelName: string | null, handlers: Handlers) {
  const handlersRef = useRef(handlers)
  useEffect(() => {
    handlersRef.current = handlers
  })
  const signature = useRealtimeSignature()

  useEffect(() => {
    if (!channelName || !signature) return
    const client = getClient()
    if (!client) return

    const channel: Channel = client.subscribe(channelName)
    const bound = Object.keys(handlersRef.current)
    const fns: Record<string, (data: unknown) => void> = {}
    for (const event of bound) {
      const fn = (data: unknown) => handlersRef.current[event]?.(data)
      fns[event] = fn
      channel.bind(event, fn)
    }
    return () => {
      for (const event of bound) channel.unbind(event, fns[event])
      client.unsubscribe(channelName)
    }
  }, [channelName, signature])
}

export interface PresenceMember {
  id: number
  name: string
  avatar?: string | null
}

/**
 * Join a presence channel and track who is on it — Echo's
 * `.here() / .joining() / .leaving()` (Show.jsx presence-conversation).
 */
export function usePresenceChannel(channelName: string | null): PresenceMember[] {
  const [members, setMembers] = useState<PresenceMember[]>([])
  const signature = useRealtimeSignature()

  useEffect(() => {
    if (!channelName || !signature) return
    const client = getClient()
    if (!client) return

    const channel = client.subscribe(channelName) as PresenceChannel
    const toMember = (m: { id: string; info?: Partial<PresenceMember> }): PresenceMember => ({
      id: Number(m.info?.id ?? m.id),
      name: String(m.info?.name ?? ""),
      avatar: m.info?.avatar ?? null,
    })
    const sync = () => {
      const next: PresenceMember[] = []
      channel.members.each((m: { id: string; info?: Partial<PresenceMember> }) =>
        next.push(toMember(m))
      )
      setMembers(next)
    }

    channel.bind("pusher:subscription_succeeded", sync)
    channel.bind("pusher:member_added", sync)
    channel.bind("pusher:member_removed", sync)
    return () => {
      channel.unbind("pusher:subscription_succeeded", sync)
      channel.unbind("pusher:member_added", sync)
      channel.unbind("pusher:member_removed", sync)
      client.unsubscribe(channelName)
      setMembers([])
    }
  }, [channelName, signature])

  return members
}
