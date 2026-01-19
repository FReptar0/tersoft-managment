import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAuth } from "@/lib/auth-utils"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // Block CLIENT users from accessing client details
    const authResult = await requireAuth(["SUPERADMIN", "ADMIN", "SUPERVISOR", "CONSULTANT"])
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }

    const { id } = await params

    const client = await prisma.client.findUnique({
      where: { id },
      include: {
        contacts: {
          where: { deletedAt: null },
        },
        projects: true,
      },
    })

    if (!client) {
      return NextResponse.json({ error: "Client not found" }, { status: 404 })
    }

    return NextResponse.json(client)
  } catch (error) {
    console.error("Error fetching client:", error)
    return NextResponse.json(
      { error: "Failed to fetch client" },
      { status: 500 }
    )
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // Only internal users can modify/delete clients
    const authResult = await requireAuth(["SUPERADMIN", "ADMIN", "SUPERVISOR"])
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }

    const { id } = await params
    const body = await request.json()
    const { name, type, email, phone } = body

    // Update client
    const client = await prisma.client.update({
      where: { id },
      data: {
        name,
        type,
      },
      include: {
        contacts: {
          where: { deletedAt: null },
        },
      },
    })

    // For INDIVIDUAL clients, update their primary contact
    if (type === "INDIVIDUAL" && client.contacts.length > 0) {
      await prisma.clientContact.update({
        where: { id: client.contacts[0].id },
        data: {
          name,
          email: email || null,
          phone: phone || null,
        },
      })
    }

    // Fetch updated client with contacts
    const updatedClient = await prisma.client.findUnique({
      where: { id },
      include: {
        contacts: {
          where: { deletedAt: null },
        },
      },
    })

    return NextResponse.json(updatedClient)
  } catch (error) {
    console.error("Error updating client:", error)
    return NextResponse.json(
      { error: "Failed to update client" },
      { status: 500 }
    )
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // Only internal users can modify/delete clients
    const authResult = await requireAuth(["SUPERADMIN", "ADMIN", "SUPERVISOR"])
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }

    const { id } = await params

    // Soft delete - set deletedAt timestamp
    await prisma.client.update({
      where: { id },
      data: { deletedAt: new Date() },
    })

    return NextResponse.json({ message: "Client deleted successfully" })
  } catch (error) {
    console.error("Error deleting client:", error)
    return NextResponse.json(
      { error: "Failed to delete client" },
      { status: 500 }
    )
  }
}
