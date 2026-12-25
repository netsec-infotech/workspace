import zlib from "zlib"

/**
 * A tiny PNG writer, used only by the demo media seeder.
 *
 * The media library is unusable as a demo when every thumbnail is a broken
 * image, and the repo has no image encoder (and should not gain a dependency
 * for fixtures). So the seeder generates real 8-bit RGB PNGs — soft spa-toned
 * gradients — which render everywhere, weigh a few KB and give `size_bytes` an
 * honest value to report against the storage quota.
 */

const CRC_TABLE = (() => {
  const table = new Int32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c
  }
  return table
})()

function crc32(buf: Buffer): number {
  let c = 0xffffffff
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)
  const typed = Buffer.concat([Buffer.from(type, "ascii"), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(typed), 0)
  return Buffer.concat([length, typed, crc])
}

export type Rgb = [number, number, number]

/**
 * A vertical gradient from `top` to `bottom` with a soft diagonal highlight —
 * enough variation that a grid of them reads as a set of distinct images.
 */
export function gradientPng(
  width: number,
  height: number,
  top: Rgb,
  bottom: Rgb,
  highlight = 0.12
): Buffer {
  const raw = Buffer.alloc(height * (width * 3 + 1))
  let p = 0
  for (let y = 0; y < height; y++) {
    raw[p++] = 0 // filter: none
    const t = y / (height - 1)
    for (let x = 0; x < width; x++) {
      const diagonal = Math.sin(((x / width + t) * Math.PI) / 2)
      const lift = 1 + highlight * diagonal
      for (let c = 0; c < 3; c++) {
        const value = (top[c] + (bottom[c] - top[c]) * t) * lift
        raw[p++] = Math.max(0, Math.min(255, Math.round(value)))
      }
    }
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 2 // colour type: truecolour
  ihdr[10] = 0
  ihdr[11] = 0
  ihdr[12] = 0

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ])
}
