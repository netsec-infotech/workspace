import type { Prisma, PrismaClient } from "@prisma/client"
import { encrypt } from "../../lib/crypto"
import type { Rgb } from "./png"
import { slug, writeDemoImages, type DemoImageSpec } from "./seed-images"
import { activityAt, dayAt, dayStart, fakeId, fakeToken, recentDayOffset, type Rand } from "./support"

/**
 * Social publishing: six connected profiles and 38 posts spread across draft,
 * scheduled, published and failed — including the per-account fan-out rows, so
 * a post that succeeded on Instagram and failed on LinkedIn shows exactly that.
 *
 * `publish_results` is derived from the SocialMediaPostAccount rows rather than
 * written independently: the summary on the post and the per-account detail can
 * never disagree.
 */

const ACCOUNTS = [
  {
    network: "facebook" as const,
    account_id: "102938475610293",
    name: "SpaGreen Wellness",
    followers: 12480,
    scopes: ["pages_manage_posts", "pages_read_engagement", "pages_show_list"],
  },
  {
    network: "instagram" as const,
    account_id: "17841405309211844",
    name: "@spagreenwellness",
    followers: 18422,
    scopes: ["instagram_basic", "instagram_content_publish", "pages_show_list"],
  },
  {
    network: "linkedin" as const,
    account_id: "urn:li:organization:84720193",
    name: "SpaGreen Wellness",
    followers: 3104,
    scopes: ["w_organization_social", "r_organization_social"],
  },
  {
    network: "twitter" as const,
    account_id: "1584930271849302016",
    name: "@spagreenspa",
    followers: 5877,
    scopes: ["tweet.read", "tweet.write", "users.read", "offline.access"],
  },
  {
    network: "youtube" as const,
    account_id: "UCsPaGr33nW3lln3ss01",
    name: "SpaGreen Wellness",
    followers: 2140,
    scopes: ["https://www.googleapis.com/auth/youtube.upload"],
  },
  {
    network: "tiktok" as const,
    account_id: "7192048571029384756",
    name: "@spagreen",
    followers: 26903,
    scopes: ["video.publish", "user.info.basic"],
  },
]

interface PostSpec {
  title: string
  body: string
  networks: string[]
  media: number
  aiPrompt?: string
}

const POSTS: PostSpec[] = [
  {
    title: "Autumn Reset launch",
    body: "Autumn Reset is here 🍂 20% off every 60-minute treatment booked before 30 September. Deep Tissue, Hot Stone, Signature Glow — your pick.\n\nBook: spagreen.net/book\n\n#spagreen #sanfrancisco #wellness",
    networks: ["facebook", "instagram"],
    media: 1,
  },
  {
    title: "Meet Priya",
    body: "Meet Priya, who has been putting people back together for nine years. Her Deep Tissue hour is the one our team books for themselves.\n\n#meettheteam #massagetherapy",
    networks: ["instagram", "facebook", "linkedin"],
    media: 1,
  },
  {
    title: "Hot stone explainer",
    body: "Why heated basalt? The stones hold warmth long enough to let muscle release before the therapist ever presses hard. 75 minutes, $140.",
    networks: ["instagram", "tiktok"],
    media: 2,
  },
  {
    title: "Gift cards live",
    body: "An hour of quiet is a better present than another candle. Digital gift cards from $50, delivered instantly, never expire 🎁",
    networks: ["facebook", "instagram", "twitter"],
    media: 1,
  },
  {
    title: "Corporate wellness case study",
    body: "We ran a wellness afternoon for a 40-person team last month: chair massage, breathwork, and no one checked Slack for two hours. Corporate packages now open for Q4.",
    networks: ["linkedin"],
    media: 0,
  },
  {
    title: "Skin prep before a facial",
    body: "Three things to skip 48 hours before a facial: retinol, strong acids and a new SPF you have never used. Your therapist will thank you.",
    networks: ["instagram", "tiktok", "facebook"],
    media: 1,
    aiPrompt: "Write a short friendly Instagram caption with 3 skincare prep tips before a facial appointment, warm tone, no emojis at the start.",
  },
  {
    title: "Sunday hours",
    body: "Sundays are now 10am–4pm. The quietest hours in the building, if that's what you're after.",
    networks: ["facebook", "twitter"],
    media: 0,
  },
  {
    title: "Bridal open evening",
    body: "Bridal open evening — 14 November, 6pm. Bubbles, mini-facials, and 20% off any package booked on the night. Bring the person who will tell you the truth about the dress.",
    networks: ["instagram", "facebook"],
    media: 2,
  },
  {
    title: "Behind the treatment room",
    body: "60 seconds inside the Hot Stone room, from stone heater to the last sweep down the spine.",
    networks: ["youtube", "tiktok"],
    media: 1,
  },
  {
    title: "Magnesium soak",
    body: "Our Magnesium Bath Soak is the single thing guests buy twice. 500g, $34, and it does not smell like a pharmacy.",
    networks: ["instagram", "facebook"],
    media: 1,
    aiPrompt: "Write a punchy product caption for a magnesium bath soak, under 40 words, dry humour.",
  },
]

/**
 * Artwork for the attachments, one gradient pair per image a post carries.
 * Generated to the public disk at seed time so the cards, the calendar and the
 * per-network previews all show a real picture.
 */
const POST_ART: Record<string, [Rgb, Rgb][]> = {
  "Autumn Reset launch": [[[248, 229, 205], [186, 110, 58]]],
  "Meet Priya": [[[226, 238, 236], [92, 138, 132]]],
  "Hot stone explainer": [
    [[239, 226, 209], [138, 106, 78]],
    [[244, 236, 226], [110, 92, 74]],
  ],
  "Gift cards live": [[[235, 245, 240], [46, 120, 98]]],
  "Skin prep before a facial": [[[252, 239, 226], [214, 150, 108]]],
  "Bridal open evening": [
    [[250, 233, 240], [176, 92, 132]],
    [[245, 238, 248], [138, 104, 176]],
  ],
  "Behind the treatment room": [[[226, 232, 224], [122, 146, 128]]],
  "Magnesium soak": [[[234, 228, 246], [122, 104, 168]]],
}

const FALLBACK_ART: [Rgb, Rgb] = [[232, 236, 240], [104, 126, 148]]

/** Profile pictures, in each network's own colours. */
const AVATAR_ART: Record<string, [Rgb, Rgb]> = {
  facebook: [[122, 170, 248], [24, 119, 242]],
  instagram: [[246, 156, 108], [193, 53, 132]],
  linkedin: [[118, 172, 226], [10, 102, 194]],
  twitter: [[110, 116, 124], [22, 24, 28]],
  youtube: [[248, 128, 128], [204, 0, 0]],
  tiktok: [[104, 236, 232], [32, 32, 40]],
}

const PUBLISH_ERRORS: Record<string, string> = {
  linkedin: "(403) Not enough permissions to access: POST /ugcPosts — the organisation token is missing w_organization_social.",
  twitter: "(429) Too Many Requests — the app has hit its monthly post cap.",
  instagram: "(9007) The media could not be processed: aspect ratio must be between 4:5 and 1.91:1.",
  tiktok: "(access_token_invalid) The access token has expired. Reconnect the account.",
  facebook: "(190) Error validating access token: the session has been invalidated because the user changed their password.",
  youtube: "(quotaExceeded) The request cannot be completed because you have exceeded your quota.",
}

function postImageKey(title: string, index: number): string {
  return `social-${slug(title)}-${index + 1}`
}

export async function seedSocial(
  prisma: PrismaClient,
  workspaceId: number,
  rand: Rand
): Promise<void> {
  const imageSpecs: DemoImageSpec[] = []
  for (const spec of POSTS) {
    const art = POST_ART[spec.title] ?? []
    for (let m = 0; m < spec.media; m++) {
      const [top, bottom] = art[m] ?? art[0] ?? FALLBACK_ART
      imageSpecs.push({ key: postImageKey(spec.title, m), top, bottom, width: 1200, height: 628 })
    }
  }
  for (const spec of ACCOUNTS) {
    const [top, bottom] = AVATAR_ART[spec.network] ?? FALLBACK_ART
    imageSpecs.push({ key: `avatar-${spec.network}`, top, bottom, width: 256, height: 256 })
  }
  const images = await writeDemoImages(workspaceId, imageSpecs)

  const accountIds: Record<string, number> = {}
  for (const spec of ACCOUNTS) {
    const row = await prisma.socialMediaAccount.upsert({
      where: {
        workspace_id_network_account_id: {
          workspace_id: workspaceId,
          network: spec.network,
          account_id: spec.account_id,
        },
      },
      create: {
        workspace_id: workspaceId,
        network: spec.network,
        account_id: spec.account_id,
        name: spec.name,
        picture_url: images[`avatar-${spec.network}`],
        access_token: encrypt(`${spec.network}_${fakeToken(rand, 44)}`),
        refresh_token: spec.network === "twitter" ? encrypt(fakeToken(rand, 44)) : null,
        token_expires_at:
          spec.network === "facebook" || spec.network === "instagram"
            ? dayAt(-52, 12, 0)
            : dayAt(-18, 9, 0),
        scopes: spec.scopes as unknown as Prisma.InputJsonValue,
        meta: { followers: spec.followers, connected_via: "oauth" } as Prisma.InputJsonValue,
        // The TikTok token in this demo has expired — the accounts page should
        // have something to warn about.
        active: spec.network !== "tiktok",
        created_at: dayStart(110),
      },
      update: { picture_url: images[`avatar-${spec.network}`] },
      select: { id: true },
    })
    accountIds[spec.network] = row.id
  }

  if ((await prisma.socialMediaPost.count({ where: { workspace_id: workspaceId } })) > 0) {
    // The artwork lives on the public disk, which is not checked in — a
    // workspace seeded earlier (or restored from a database dump) still points
    // at whatever the seeder wrote last, so repoint it at the files just made.
    for (const spec of POSTS) {
      if (spec.media === 0) continue
      const urls = Array.from({ length: spec.media }, (_, m) => images[postImageKey(spec.title, m)])
      await prisma.socialMediaPost.updateMany({
        where: { workspace_id: workspaceId, title: spec.title },
        data: { media_urls: urls as unknown as Prisma.InputJsonValue },
      })
    }
    return
  }

  // 38 posts: the ten written above, repeated across the window with different
  // statuses, which is how a real calendar looks.
  for (let i = 0; i < 38; i++) {
    const spec = POSTS[i % POSTS.length]
    const future = i % 9 === 3
    const status = future
      ? "scheduled"
      : rand.weighted([
          ["published", 74],
          ["failed", 10],
          ["draft", 12],
          ["publishing", 4],
        ] as const)

    const daysAgo = recentDayOffset(rand, 96)
    const scheduledAt = future ? dayAt(-rand.int(1, 21), rand.int(9, 18), 0) : activityAt(rand, daysAgo)
    const targets = spec.networks.filter((n) => accountIds[n])
    const targetIds = targets.map((n) => accountIds[n])

    const post = await prisma.socialMediaPost.create({
      data: {
        workspace_id: workspaceId,
        title: spec.title,
        body: spec.body,
        media_urls: Array.from({ length: spec.media }, (_, m) =>
          images[postImageKey(spec.title, m)]
        ) as unknown as Prisma.InputJsonValue,
        target_accounts: targetIds as unknown as Prisma.InputJsonValue,
        status: status as never,
        scheduled_at: status === "draft" ? null : scheduledAt,
        timezone: "America/Los_Angeles",
        published_at: status === "published" ? scheduledAt : null,
        ai_generated: Boolean(spec.aiPrompt),
        ai_prompt: spec.aiPrompt ?? null,
        created_at: new Date(scheduledAt.getTime() - rand.int(1, 72) * 3600_000),
      },
      select: { id: true },
    })

    if (status === "draft" || status === "scheduled") continue

    // Per-account results, then the summary derived from them.
    const results: Record<string, { status: string; post_id?: string | null; error?: string | null }> = {}
    let anyPublished = false
    for (const network of targets) {
      const failed = status === "failed" ? rand.bool(0.6) : rand.bool(0.05)
      const pending = status === "publishing" && rand.bool(0.5)
      const accountStatus = pending ? "pending" : failed ? "failed" : "published"
      const platformPostId = accountStatus === "published" ? `${network}_${fakeId(rand, 18)}` : null
      if (accountStatus === "published") anyPublished = true

      await prisma.socialMediaPostAccount.create({
        data: {
          post_id: post.id,
          social_account_id: accountIds[network],
          status: accountStatus as never,
          platform_post_id: platformPostId,
          error: accountStatus === "failed" ? PUBLISH_ERRORS[network] : null,
          published_at: accountStatus === "published" ? scheduledAt : null,
          created_at: scheduledAt,
        },
      })
      results[network] = {
        status: accountStatus,
        post_id: platformPostId,
        error: accountStatus === "failed" ? PUBLISH_ERRORS[network] : null,
      }
    }

    const firstPublished = Object.entries(results).find(([, r]) => r.status === "published")
    await prisma.socialMediaPost.update({
      where: { id: post.id },
      data: {
        publish_results: results as unknown as Prisma.InputJsonValue,
        // A post that failed everywhere is `failed`; one that landed anywhere
        // counts as published, which is how the publisher records it.
        status: status === "publishing" ? "publishing" : anyPublished ? "published" : "failed",
        published_at: anyPublished ? scheduledAt : null,
        provider_post_id: firstPublished?.[1].post_id ?? null,
        post_url: firstPublished
          ? `https://www.${firstPublished[0]}.com/spagreen/posts/${firstPublished[1].post_id}`
          : null,
      },
    })
  }
}
