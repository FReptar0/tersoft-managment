import { auth } from "@/lib/auth"
import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { rateLimiter } from "@/lib/rate-limit"

// Rate limiter for login attempts only: 10 attempts per minute
const loginRateLimiter = rateLimiter(10, 60000)

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Only apply rate limiting to login POST requests, not to session checks
  if (pathname === "/api/auth/callback/credentials" || pathname === "/api/auth/signin") {
    const rateLimitResponse = await loginRateLimiter(request)
    if (rateLimitResponse) {
      return rateLimitResponse
    }
  }

  // Don't intercept NextAuth API routes - let them handle themselves
  if (pathname.startsWith("/api/auth")) {
    return NextResponse.next()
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

  // CLIENT role users should only access client-portal routes
  if (session.user.role === "CLIENT") {
    // Allow access to client-portal routes
    if (pathname.startsWith("/dashboard/client-portal")) {
      return NextResponse.next()
    }

    // Allow access to profile
    if (pathname === "/dashboard/profile") {
      return NextResponse.next()
    }

    // Allow API routes (they have their own auth checks)
    if (pathname.startsWith("/api/")) {
      return NextResponse.next()
    }

    // Redirect any other dashboard route to client portal
    if (pathname.startsWith("/dashboard")) {
      return NextResponse.redirect(new URL("/dashboard/client-portal", request.url))
    }
  }

  // For non-CLIENT users, block access to client-portal routes
  if (session.user.role !== "CLIENT") {
    if (pathname.startsWith("/dashboard/client-portal")) {
      return NextResponse.redirect(new URL("/dashboard", request.url))
    }
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/dashboard/:path*", "/change-password", "/clients/:path*", "/projects/:path*", "/reports/:path*", "/users/:path*", "/api/auth/:path*"],
}
