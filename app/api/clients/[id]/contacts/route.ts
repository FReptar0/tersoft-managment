import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAuth } from "@/lib/auth-utils"

// GET /api/clients/[id]/contacts - Get all contacts for a client
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireAuth()
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    const { id: clientId } = await params

    // For CLIENT role, verify they can only access their own client's contacts
    if (session?.user?.role === "CLIENT") {
      if (session.user.clientId !== clientId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 })
      }
    }

    // Verify client exists
    const client = await prisma.client.findUnique({
      where: { id: clientId, deletedAt: null },
    })

    if (!client) {
      return NextResponse.json({ error: "Client not found" }, { status: 404 })
    }

    // Fetch contacts with portal access information
    const contacts = await prisma.clientContact.findMany({
      where: {
        clientId,
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        isPrimary: true,
        userId: true,
        accessGrantedAt: true,
        accessRevokedAt: true,
      },
      orderBy: [
        { isPrimary: "desc" },
        { name: "asc" },
      ],
    })

    return NextResponse.json(contacts)
  } catch (error) {
    console.error("Error fetching client contacts:", error)
    return NextResponse.json(
      { error: "Failed to fetch contacts" },
      { status: 500 }
    )
  }
}
