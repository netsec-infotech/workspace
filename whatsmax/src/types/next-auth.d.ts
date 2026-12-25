import type { DefaultSession } from "next-auth"

declare module "next-auth" {
  interface Session {
    user: {
      guard: "web" | "admin"
      uid: number
      workspaceId: number | null
      clientId: number | null
      role: string | null
      /** Session id (jti) — checked against the revocation list in session.ts. */
      sid: string | null
      /** Epoch ms of the sign-in that minted this JWT (0 for legacy tokens). */
      loginAt: number
    } & DefaultSession["user"]
  }

  interface User {
    guard?: "web" | "admin"
    uid?: number
    workspaceId?: number | null
    clientId?: number | null
    role?: string | null
    sid?: string | null
    remember?: boolean
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    guard: "web" | "admin"
    uid: number
    workspaceId: number | null
    clientId: number | null
    role: string | null
    sid?: string | null
    loginAt?: number
    remember?: boolean
  }
}
