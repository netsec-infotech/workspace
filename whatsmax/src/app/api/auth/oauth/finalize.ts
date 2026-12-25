import bcrypt from "bcryptjs"
import { prisma } from "@/lib/db"
import { randomToken } from "@/lib/crypto"
import { emitDomainEvent } from "@/lib/bus"
import { sendWelcome } from "@/lib/notifications"

/**
 * Resolve (or provision) a user for a social/federated login, then mint a
 * one-time MagicLink token the browser can exchange for a NextAuth session via
 * the existing `web` credentials provider (token path). This is the port of the
 * `Auth::login()` step in SocialLoginController / FirebaseLoginController — the
 * dual-guard JWT model can't call Auth::login() server-side, so we bridge
 * through the already-supported magic-link flow.
 */

export interface SocialProfile {
  provider: string
  providerId: string
  email: string
  name: string | null
  avatar: string | null
  accessToken?: string | null
  refreshToken?: string | null
}

export class RegistrationDisabledError extends Error {}

async function registrationAllowed(): Promise<boolean> {
  const row = await prisma.systemSetting.findUnique({ where: { key: "allow_registration" } })
  return row?.value !== "false"
}

/** Provision/link the account and return a short-lived magic-link token. */
export async function finalizeSocialLogin(profile: SocialProfile): Promise<string> {
  const email = profile.email.toLowerCase().trim()

  const existingAccount = await prisma.socialAccount.findUnique({
    where: { provider_provider_id: { provider: profile.provider, provider_id: profile.providerId } },
    include: { user: true },
  })

  let userId: number

  if (existingAccount) {
    userId = existingAccount.user_id
    await prisma.socialAccount.update({
      where: { id: existingAccount.id },
      data: {
        access_token: profile.accessToken ?? existingAccount.access_token,
        refresh_token: profile.refreshToken ?? existingAccount.refresh_token,
        avatar_url: profile.avatar ?? existingAccount.avatar_url,
      },
    })
  } else {
    let user = await prisma.user.findUnique({ where: { email } })

    if (!user) {
      if (!(await registrationAllowed())) {
        throw new RegistrationDisabledError("No account found. Please register first.")
      }
      const name = profile.name || email
      const hash = await bcrypt.hash(randomToken(24), 10)
      user = await prisma.$transaction(async (tx) => {
        const client = await tx.client.create({
          data: {
            name,
            email,
            status: "active",
            base_currency: "USD",
            currency_symbol: "$",
            currency_position: "before",
          },
        })
        const created = await tx.user.create({
          data: {
            name,
            email,
            password: hash,
            role: "client",
            client_role: "administrator",
            status: "active",
            email_verified_at: new Date(),
            client_id: client.id,
          },
        })
        const ws = await tx.workspace.create({
          data: {
            name: `${name}'s Workspace`,
            owner_id: created.id,
            client_id: client.id,
            default_locale: "en",
          },
        })
        await tx.user.update({ where: { id: created.id }, data: { workspace_id: ws.id } })
        await tx.workspaceUser.create({
          data: { workspace_id: ws.id, user_id: created.id, role: "owner" },
        })
        return created
      })
      await emitDomainEvent("user.registered", {
        userId: user.id,
        email: user.email,
        via: profile.provider,
      })
      // SendWelcomeNotification (Registered listener).
      await sendWelcome(user.id)
    }

    userId = user.id
    await prisma.socialAccount.create({
      data: {
        user_id: user.id,
        provider: profile.provider,
        provider_id: profile.providerId,
        email,
        avatar_url: profile.avatar,
        access_token: profile.accessToken ?? null,
        refresh_token: profile.refreshToken ?? null,
      },
    })
  }

  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } })
  if (user.status !== "active") {
    throw new RegistrationDisabledError("This account is not active.")
  }

  const token = randomToken(24)
  await prisma.magicLink.create({
    data: {
      email: user.email,
      token,
      purpose: "oauth",
      expires_at: new Date(Date.now() + 5 * 60 * 1000), // 5 minutes
    },
  })
  return token
}
