import { auth } from "@/lib/auth"
import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { rateLimiter } from "@/lib/rate-limit"

// Rate limiter for auth endpoints: 5 attempts per minute
const authRateLimiter = rateLimiter(5, 60000)

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Apply rate limiting to auth API endpoints
  if (pathname.startsWith("/api/auth")) {
    const rateLimitResponse = await authRateLimiter(request)
    if (rateLimitResponse) {
      return rateLimitResponse
    }
  }

  const session = await auth()

  // Allow access to login and change-password pages
  if (pathname === "/login" || pathname === "/change-password") {
    return NextResponse.next()
  }

  // If not authenticated, redirect to login
  if (!session) {
    return NextResponse.redirect(new URL("/login", request.url))
  }

  // If user must change password and is not on the change-password page, redirect them
  if (session.user?.mustChangePassword && pathname !== "/change-password") {
    return NextResponse.redirect(new URL("/change-password", request.url))
  }

  // If user does not need to change password but is on the change-password page, redirect to dashboard
  if (!session.user?.mustChangePassword && pathname === "/change-password") {
    return NextResponse.redirect(new URL("/dashboard", request.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/dashboard/:path*", "/change-password", "/clients/:path*", "/projects/:path*", "/reports/:path*", "/users/:path*", "/api/auth/:path*"],
}
