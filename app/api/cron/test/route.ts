import { NextRequest, NextResponse } from "next/server"

/**
 * Test Cron Job Endpoint
 *
 * Purpose: Verify that Vercel cron jobs are configured correctly
 * Schedule: Every 5 minutes (for testing only - disable after initial deployment)
 * Endpoint: GET /api/cron/test
 *
 * This endpoint:
 * - Verifies CRON_SECRET authentication
 * - Logs execution timestamp
 * - Returns diagnostic information about the environment
 * - Helps confirm timezone configuration
 *
 * Security: Requires CRON_SECRET in Authorization header
 */
export async function GET(request: NextRequest) {
  try {
    // ========================================================================
    // SECURITY: Verify CRON_SECRET
    // ========================================================================
    const authHeader = request.headers.get("authorization")
    const token = authHeader?.replace("Bearer ", "")

    if (token !== process.env.CRON_SECRET) {
      console.error(
        JSON.stringify({
          level: "error",
          cronType: "test",
          timestamp: new Date().toISOString(),
          message: "Unauthorized cron access attempt",
          ip: request.headers.get("x-forwarded-for") || "unknown",
        })
      )

      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // ========================================================================
    // GET DIAGNOSTIC INFORMATION
    // ========================================================================
    const timestamp = new Date().toISOString()
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
    const localTime = new Date().toLocaleString("es-MX", {
      timeZone: process.env.TIMEZONE || "America/Mexico_City",
    })

    // Check environment variables (without exposing values)
    const envCheck = {
      nodeEnv: process.env.NODE_ENV,
      hasResendKey: !!process.env.RESEND_API_KEY,
      hasCronSecret: !!process.env.CRON_SECRET,
      hasDatabaseUrl: !!process.env.DATABASE_URL,
      hasAuthUrl: !!process.env.AUTH_URL || !!process.env.NEXTAUTH_URL,
      timezone: process.env.TIMEZONE || "not set",
    }

    // ========================================================================
    // LOG EXECUTION
    // ========================================================================
    console.log(
      JSON.stringify({
        level: "info",
        cronType: "test",
        timestamp,
        timezone,
        localTime,
        message: "Test cron executed successfully",
        env: envCheck,
      })
    )

    // ========================================================================
    // RETURN SUCCESS
    // ========================================================================
    return NextResponse.json({
      success: true,
      message: "Test cron executed successfully",
      timestamp,
      timezone,
      localTime,
      env: envCheck,
    })
  } catch (error) {
    // ========================================================================
    // ERROR HANDLING
    // ========================================================================
    console.error(
      JSON.stringify({
        level: "error",
        cronType: "test",
        timestamp: new Date().toISOString(),
        error: error instanceof Error ? error.message : "Unknown error",
        stack: error instanceof Error ? error.stack : undefined,
      })
    )

    // Return 200 to prevent Vercel from retrying
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Internal error occurred",
      },
      { status: 200 }
    )
  }
}
