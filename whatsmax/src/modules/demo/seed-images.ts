import { promises as fs } from "fs"
import path from "path"
import { gradientPng, type Rgb } from "./png"

/**
 * Demo artwork that is referenced by URL rather than by a Media row: social
 * post attachments, connected-account avatars and ecommerce product shots.
 *
 * These used to point at a `cdn.spagreen.net` host that does not exist, so
 * every demo thumbnail rendered as a broken image. The files are generated
 * here instead — real PNGs on the public disk, served straight from
 * `/uploads/demo/<workspace>/`, so nothing in the demo depends on the network.
 *
 * Filenames are deterministic (no UUIDs) so re-running the seeder overwrites
 * the same files instead of leaving orphans behind.
 */

export interface DemoImageSpec {
  key: string
  top: Rgb
  bottom: Rgb
  width: number
  height: number
}

export async function writeDemoImages(
  workspaceId: number,
  specs: DemoImageSpec[]
): Promise<Record<string, string>> {
  const relativeDir = path.posix.join("uploads", "demo", String(workspaceId))
  const absoluteDir = path.join(process.cwd(), "public", ...relativeDir.split("/"))
  await fs.mkdir(absoluteDir, { recursive: true })

  const urls: Record<string, string> = {}
  for (const spec of specs) {
    const filename = `${spec.key}.png`
    const buffer = gradientPng(spec.width, spec.height, spec.top, spec.bottom)
    await fs.writeFile(path.join(absoluteDir, filename), buffer)
    urls[spec.key] = `/${path.posix.join(relativeDir, filename)}`
  }
  return urls
}

export function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")
}
