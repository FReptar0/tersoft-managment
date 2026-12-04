import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"
import { createApiTokenSchema } from "@/lib/validations"
import {
  generateApiToken,
  apiTokenPublicSelect,
  MAX_ACTIVE_TOKENS_PER_USER,
} from "@/lib/api-tokens"

// Token management deliberately uses the browser session only (`auth()`),
// not `requirePermission`: a bearer token cannot mint, list or revoke tokens,
// so a leaked token cannot extend its own lifetime.

/**
 * GET /api/profile/api-tokens
 * Lists the authenticated user's API tokens (never the token itself).
 */
export async function GET() {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const tokens = await prisma.apiToken.findMany({
      where: { userId: session.user.id },
      select: apiTokenPublicSelect,
      orderBy: { createdAt: "desc" },
    })

    return NextResponse.json(tokens)
  } catch (error) {
    console.error("Error listing API tokens:", error)
    return NextResponse.json({ error: "Failed to list API tokens" }, { status: 500 })
  }
}

/**
 * POST /api/profile/api-tokens
 * Creates a token for the authenticated user. The plaintext token is returned
 * only in this response; it is stored hashed (sha256).
 */
export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json().catch(() => null)
    const validation = createApiTokenSchema.safeParse(body)
    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.issues },
        { status: 400 }
      )
    }
    const { name, expiresInDays } = validation.data

    const now = new Date()
    const activeCount = await prisma.apiToken.count({
      where: {
        userId: session.user.id,
        revokedAt: null,
        OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
      },
    })
    if (activeCount >= MAX_ACTIVE_TOKENS_PER_USER) {
      return NextResponse.json(
        { error: `Máximo ${MAX_ACTIVE_TOKENS_PER_USER} tokens activos. Revoca alguno antes de crear otro.` },
        { status: 409 }
      )
    }

    const { token, tokenHash, prefix } = generateApiToken()
    const apiToken = await prisma.apiToken.create({
      data: {
        userId: session.user.id,
        name,
        tokenHash,
        prefix,
        expiresAt: expiresInDays
          ? new Date(now.getTime() + expiresInDays * 24 * 60 * 60 * 1000)
          : null,
      },
      select: apiTokenPublicSelect,
    })

    return NextResponse.json({ token, apiToken }, { status: 201 })
  } catch (error) {
    console.error("Error creating API token:", error)
    return NextResponse.json({ error: "Failed to create API token" }, { status: 500 })
  }
}
