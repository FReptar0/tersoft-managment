import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"
import { apiTokenPublicSelect } from "@/lib/api-tokens"

/**
 * DELETE /api/profile/api-tokens/[id]
 * Revokes one of the authenticated user's tokens. The row is kept (revokedAt
 * set) so the list still shows when it was revoked. Browser session only.
 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { id } = await params

    const existing = await prisma.apiToken.findFirst({
      where: { id, userId: session.user.id },
      select: { id: true, revokedAt: true },
    })
    if (!existing) {
      return NextResponse.json({ error: "Token not found" }, { status: 404 })
    }

    const apiToken = existing.revokedAt
      ? await prisma.apiToken.findUniqueOrThrow({ where: { id }, select: apiTokenPublicSelect })
      : await prisma.apiToken.update({
          where: { id },
          data: { revokedAt: new Date() },
          select: apiTokenPublicSelect,
        })

    return NextResponse.json(apiToken)
  } catch (error) {
    console.error("Error revoking API token:", error)
    return NextResponse.json({ error: "Failed to revoke API token" }, { status: 500 })
  }
}
