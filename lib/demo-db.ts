/**
 * Database helper to switch between demo and production schemas
 *
 * Usage:
 * - Set DEMO_MODE=true in .env to use demo data
 * - Set DEMO_MODE=false in .env to use production data
 *
 * Both schemas exist in the same PostgreSQL database
 */

export function getDatabaseUrl(): string {
  const isDemoMode = process.env.DEMO_MODE === "true"
  const baseUrl = process.env.DATABASE_URL

  if (!baseUrl) {
    throw new Error("DATABASE_URL is not defined")
  }

  // Replace schema in connection string
  if (isDemoMode) {
    // Use 'demo' schema for demo mode
    return baseUrl.replace("schema=public", "schema=demo")
  }

  // Use 'public' schema for production mode (default)
  return baseUrl
}

export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === "true"
}

export function getSchemaName(): string {
  return isDemoMode() ? "demo" : "public"
}
