import { NextRequest, NextResponse } from "next/server"

const rateLimit = new Map<string, { count: number; resetAt: number }>()

export function rateLimiter(maxRequests: number, windowMs: number) {
  return async (req: NextRequest) => {
    // Prefer X-Forwarded-For (take first IP if multiple), then X-Real-IP, fallback to 'unknown'
    const xff = req.headers.get("x-forwarded-for")
    const realIp = req.headers.get("x-real-ip")
    const ip = (xff ? xff.split(",")[0].trim() : realIp) || "unknown"
    const now = Date.now()

    const record = rateLimit.get(ip)

    if (!record || record.resetAt < now) {
      rateLimit.set(ip, { count: 1, resetAt: now + windowMs })
      return null
    }

    if (record.count >= maxRequests) {
      return NextResponse.json(
        { error: "Too many requests" },
        { status: 429 }
      )
    }

    record.count++
    return null
  }
}

// Clean up expired entries periodically to prevent memory leaks
setInterval(() => {
  const now = Date.now()
  for (const [key, value] of rateLimit.entries()) {
    if (value.resetAt < now) {
      rateLimit.delete(key)
    }
  }
}, 60000) // Clean up every minute
