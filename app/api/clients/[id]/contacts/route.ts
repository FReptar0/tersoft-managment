import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"

// GET /api/clients/[id]/contacts - Get all contacts for a client
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { id: clientId } = await params

    // Verify client exists
    const client = await prisma.client.findUnique({
      where: { id: clientId, deletedAt: null },
    })

    if (!client) {
      return NextResponse.json({ error: "Client not found" }, { status: 404 })
    }

    // Fetch contacts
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
      },
      orderBy: [
        { isPrimary: "desc" },
        { name: "asc" },
      ],
    })

    return NextResponse.json({ contacts })
  } catch (error) {
    console.error("Error fetching client contacts:", error)
    return NextResponse.json(
      { error: "Failed to fetch contacts" },
      { status: 500 }
    )
  }
}
