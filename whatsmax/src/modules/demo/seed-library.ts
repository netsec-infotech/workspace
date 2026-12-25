import { promises as fs } from "fs"
import path from "path"
import { randomUUID } from "crypto"
import type { PrismaClient } from "@prisma/client"
import { gradientPng, type Rgb } from "./png"
import { dayStart, type Rand } from "./support"

/**
 * The workspace media library. Files are generated and written to the local
 * public disk, so every row in Media has something behind it: thumbnails
 * render, downloads work and `size_bytes` is the real file size, which is what
 * the storage-quota bar measures against.
 */

const ASSETS: { filename: string; top: Rgb; bottom: Rgb; width: number; height: number }[] = [
  { filename: "treatment-room-sutter.png", top: [226, 232, 224], bottom: [122, 146, 128], width: 960, height: 640 },
  { filename: "hot-stone-setup.png", top: [239, 226, 209], bottom: [138, 106, 78], width: 960, height: 640 },
  { filename: "relaxation-lounge.png", top: [232, 236, 240], bottom: [104, 126, 148], width: 960, height: 640 },
  { filename: "autumn-reset-hero.png", top: [248, 229, 205], bottom: [186, 110, 58], width: 1200, height: 628 },
  { filename: "lavender-body-oil.png", top: [234, 228, 246], bottom: [122, 104, 168], width: 800, height: 800 },
  { filename: "detox-clay-mask.png", top: [240, 233, 222], bottom: [148, 124, 96], width: 800, height: 800 },
  { filename: "signature-glow-serum.png", top: [252, 239, 226], bottom: [214, 150, 108], width: 800, height: 800 },
  { filename: "bridal-open-evening.png", top: [250, 233, 240], bottom: [176, 92, 132], width: 1200, height: 628 },
  { filename: "team-priya.png", top: [226, 238, 236], bottom: [92, 138, 132], width: 800, height: 1000 },
  { filename: "spagreen-logo-dark.png", top: [24, 38, 34], bottom: [15, 118, 110], width: 512, height: 512 },
  { filename: "gift-card-artwork.png", top: [235, 245, 240], bottom: [46, 120, 98], width: 1000, height: 600 },
  { filename: "widget-preview.png", top: [240, 244, 248], bottom: [37, 211, 102], width: 900, height: 600 },
]

const TEXT_ASSETS: { filename: string; mime: string; content: string }[] = [
  {
    filename: "treatment-menu-autumn.csv",
    mime: "text/csv",
    content: [
      "treatment,duration_minutes,price_usd,member_price_usd",
      "Swedish Massage,60,95.00,80.75",
      "Deep Tissue Massage,60,120.00,102.00",
      "Hot Stone Massage,75,140.00,119.00",
      "Signature Glow Facial,60,115.00,97.75",
      "Anti-Ageing Collagen Facial,90,175.00,148.75",
      "Aromatherapy Ritual,90,160.00,136.00",
      "Couples Aromatherapy,90,300.00,255.00",
      "",
    ].join("\n"),
  },
  {
    filename: "contacts-import-september.csv",
    mime: "text/csv",
    content: [
      "first_name,last_name,phone_e164,email,opt_in_whatsapp",
      "Olivia,Bennett,+14155550100,olivia.bennett@example.com,1",
      "Liam,Carter,+14155550101,liam.carter@example.com,1",
      "Emma,Davis,+14155550102,emma.davis@example.com,0",
      "",
    ].join("\n"),
  },
]

export async function seedMediaLibrary(
  prisma: PrismaClient,
  workspaceId: number,
  rand: Rand
): Promise<void> {
  const existing = await prisma.media.count({
    where: { mediable_type: "workspace", mediable_id: workspaceId },
  })
  if (existing > 0) return

  const relativeDir = path.join("uploads", "media", String(workspaceId))
  const absoluteDir = path.join(process.cwd(), "public", relativeDir)
  await fs.mkdir(absoluteDir, { recursive: true })

  for (const [index, asset] of ASSETS.entries()) {
    const key = `${randomUUID()}.png`
    const buffer = gradientPng(asset.width, asset.height, asset.top, asset.bottom)
    await fs.writeFile(path.join(absoluteDir, key), buffer)
    await prisma.media.create({
      data: {
        mediable_type: "workspace",
        mediable_id: workspaceId,
        disk: "public",
        path: path.posix.join("uploads", "media", String(workspaceId), key),
        filename: asset.filename,
        mime_type: "image/png",
        size_bytes: buffer.length,
        collection: "library",
        meta: { width: asset.width, height: asset.height },
        created_at: dayStart(rand.int(3, 100) + index),
      },
    })
  }

  for (const asset of TEXT_ASSETS) {
    const key = `${randomUUID()}.csv`
    const buffer = Buffer.from(asset.content, "utf8")
    await fs.writeFile(path.join(absoluteDir, key), buffer)
    await prisma.media.create({
      data: {
        mediable_type: "workspace",
        mediable_id: workspaceId,
        disk: "public",
        path: path.posix.join("uploads", "media", String(workspaceId), key),
        filename: asset.filename,
        mime_type: asset.mime,
        size_bytes: buffer.length,
        collection: "library",
        created_at: dayStart(rand.int(2, 40)),
      },
    })
  }
}
