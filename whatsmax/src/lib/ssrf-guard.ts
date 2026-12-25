import dns from "dns/promises"
import net from "net"

/**
 * Outbound-URL guard for anything a *tenant* can point at us.
 *
 * Automation "call webhook" steps, outgoing webhook endpoints and knowledge-base
 * URL imports all fetch an address a customer typed in. Without a check, a
 * customer on your platform can aim one at `http://127.0.0.1:6379`,
 * `http://10.0.0.5/admin` or the cloud metadata service at 169.254.169.254 and
 * use your server as a proxy into your own network.
 *
 * The rules (shared with the e-commerce store guard, which this file generalises):
 * - only http(s);
 * - the host must resolve, and *every* A/AAAA record must be a public address;
 * - literal IPs are checked directly.
 *
 * DNS is re-checked per call rather than cached, and callers should send
 * `redirect: "manual"` (or re-validate after a redirect) where a redirect could
 * move the request to a private address.
 */

export class BlockedUrlError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "BlockedUrlError"
  }
}

/** Reject private / loopback / link-local / reserved ranges. */
export function isPublicIp(ip: string): boolean {
  const version = net.isIP(ip)
  if (version === 4) return isPublicIpv4(ip)
  if (version === 6) return isPublicIpv6(ip)
  return false
}

function isPublicIpv4(ip: string): boolean {
  const parts = ip.split(".").map((n) => Number(n))
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false
  const [a, b] = parts

  if (a === 0) return false // "this" network / reserved
  if (a === 10) return false // private
  if (a === 127) return false // loopback
  if (a === 100 && b >= 64 && b <= 127) return false // CGNAT 100.64/10
  if (a === 169 && b === 254) return false // link-local + cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return false // private
  if (a === 192 && b === 0) return false // 192.0.0.0/24 & 192.0.2.0/24 reserved
  if (a === 192 && b === 168) return false // private
  if (a === 198 && (b === 18 || b === 19)) return false // benchmarking
  if (a === 198 && b === 51) return false // TEST-NET-2
  if (a === 203 && b === 0) return false // TEST-NET-3
  if (a >= 224) return false // multicast + reserved
  return true
}

function isPublicIpv6(ip: string): boolean {
  const lower = ip.toLowerCase()
  if (lower === "::1") return false // loopback
  if (lower === "::") return false // unspecified
  if (lower.startsWith("fe80")) return false // link-local
  if (lower.startsWith("fc") || lower.startsWith("fd")) return false // unique local
  if (lower.startsWith("ff")) return false // multicast
  // IPv4-mapped (::ffff:10.0.0.1) inherits the IPv4 verdict.
  const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
  if (mapped) return isPublicIpv4(mapped[1])
  return true
}

/** Every address a host resolves to (literal IPs answer for themselves). */
export async function resolveHost(host: string): Promise<string[]> {
  if (net.isIP(host)) return [host]

  const ips: string[] = []
  try {
    ips.push(...(await dns.resolve4(host)))
  } catch {
    /* no A records */
  }
  try {
    ips.push(...(await dns.resolve6(host)))
  } catch {
    /* no AAAA records */
  }
  if (ips.length === 0) {
    try {
      const looked = await dns.lookup(host, { all: true })
      ips.push(...looked.map((r) => r.address))
    } catch {
      /* unresolved */
    }
  }
  return ips
}

/**
 * Why this URL may not be fetched, or null when it is safe.
 * Kept string-returning so callers can log or surface the reason.
 */
export async function describeBlockedUrl(url: string): Promise<string | null> {
  if (!/^https?:\/\//i.test(url)) {
    return "URL must start with http:// or https://."
  }

  let host: string
  try {
    host = new URL(url).hostname
  } catch {
    return "URL is not valid."
  }
  if (!host) return "URL is not valid."

  const ips = await resolveHost(host)
  if (ips.length === 0) return "URL host could not be resolved."

  for (const ip of ips) {
    if (!isPublicIp(ip)) {
      return "URL must point to a public host (private and internal addresses are blocked)."
    }
  }
  return null
}

/** True when the URL is an http(s) address that resolves only to public IPs. */
export async function isPublicHttpUrl(url: string): Promise<boolean> {
  return (await describeBlockedUrl(url)) === null
}

/** Throws {@link BlockedUrlError} when the URL may not be fetched. */
export async function assertPublicUrl(url: string): Promise<void> {
  const reason = await describeBlockedUrl(url)
  if (reason) throw new BlockedUrlError(reason)
}
