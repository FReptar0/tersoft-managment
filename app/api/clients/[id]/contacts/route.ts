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
      select: {
        id: true,
        name: true,
        type: true,
      }
    })

    if (!client) {
      return NextResponse.json({ error: "Client not found" }, { status: 404 })
    }

    console.log(`[CONTACTS API] Fetching contacts for client: ${client.name} (${client.type}) - ID: ${clientId}`)

    // Fetch contacts from ClientContact table with user information
    const clientContacts = await prisma.clientContact.findMany({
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
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
      },
      orderBy: [
        { isPrimary: "desc" },
        { name: "asc" },
      ],
    })

    // Transform to include both contact info and user info (if user exists)
    // For contacts with portal access, prefer user data
    const allContacts = clientContacts.map(contact => ({
      id: contact.user?.id || contact.id, // Use userId if exists, otherwise contactId
      name: contact.user?.name || contact.name, // Prefer user name
      email: contact.user?.email || contact.email, // Prefer user email
      phone: contact.phone,
      isPrimary: contact.isPrimary,
      userId: contact.userId,
      accessGrantedAt: contact.accessGrantedAt,
      accessRevokedAt: contact.accessRevokedAt,
    })).sort((a, b) => {
      // Primary contacts first
      if (a.isPrimary && !b.isPrimary) return -1
      if (!a.isPrimary && b.isPrimary) return 1
      // Then alphabetically
      return a.name.localeCompare(b.name)
    })

    console.log(`[CONTACTS API] Returning ${allContacts.length} contacts for ${client.name}:`,
      allContacts.map(c => ({ id: c.id, name: c.name, isPrimary: c.isPrimary })))

    return NextResponse.json({ contacts: allContacts })
  } catch (error) {
    console.error("Error fetching client contacts:", error)
    return NextResponse.json(
      { error: "Failed to fetch contacts" },
      { status: 500 }
    )
  }
}
