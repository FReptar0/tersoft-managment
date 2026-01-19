import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAuth } from "@/lib/auth-utils"
import { createClientSchema } from "@/lib/validations"

export async function GET() {
  try {
    // Block CLIENT users from accessing all clients
    const authResult = await requireAuth(["SUPERADMIN", "ADMIN", "SUPERVISOR", "CONSULTANT"])
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }

    const clients = await prisma.client.findMany({
      where: {
        deletedAt: null,
      },
      include: {
        contacts: {
          where: { deletedAt: null },
        },
        projects: {
          where: {
            deletedAt: null,
          },
        },
        _count: {
          select: {
            projects: true,
            monthlyReports: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    })

    return NextResponse.json(clients)
  } catch (error) {
    console.error("Error fetching clients:", error)
    return NextResponse.json(
      { error: "Failed to fetch clients" },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    // Only internal users can create clients
    const authResult = await requireAuth(["SUPERADMIN", "ADMIN", "SUPERVISOR"])
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }

    const body = await request.json()

    // Validate input with Zod
    const validation = createClientSchema.safeParse(body)
    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.issues },
        { status: 400 }
      )
    }

    const { name, type, email, phone } = validation.data

    // Create client and contact in a transaction
    const client = await prisma.client.create({
      data: {
        name,
        type,
        // For INDIVIDUAL clients, automatically create a contact with the same info
        ...(type === "INDIVIDUAL" && {
          contacts: {
            create: {
              name,
              email: email || null,
              phone: phone || null,
              isPrimary: true,
            },
          },
        }),
      },
      include: {
        contacts: true,
      },
    })

    return NextResponse.json(client, { status: 201 })
  } catch (error) {
    console.error("Error creating client:", error)
    return NextResponse.json(
      { error: "Failed to create client" },
      { status: 500 }
    )
  }
}
