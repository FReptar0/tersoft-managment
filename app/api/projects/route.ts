import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAuth, getClientFilter } from "@/lib/auth-utils"

export async function GET() {
  try {
    const authResult = await requireAuth()
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    const projects = await prisma.project.findMany({
      where: {
        deletedAt: null,
        client: {
          deletedAt: null,
        },
        ...getClientFilter(session),
      },
      include: {
        client: {
          include: {
            contacts: true,
          },
        },
        _count: {
          select: {
            monthlyReports: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    })

    return NextResponse.json(projects)
  } catch (error) {
    console.error("Error fetching projects:", error)
    return NextResponse.json(
      { error: "Failed to fetch projects" },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireAuth(["SUPERADMIN", "ADMIN", "SUPERVISOR"])
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }

    const body = await request.json()
    const { clientId, name, description } = body

    if (!clientId || !name) {
      return NextResponse.json(
        { error: "Client ID and name are required" },
        { status: 400 }
      )
    }

    // Validate that company clients have at least one contact
    const client = await prisma.client.findUnique({
      where: { id: clientId },
      include: { contacts: true }
    })

    if (!client) {
      return NextResponse.json(
        { error: "Client not found" },
        { status: 404 }
      )
    }

    if (client.type === "COMPANY" && client.contacts.length === 0) {
      return NextResponse.json(
        { error: "Cannot create project for a company without contacts. Please add at least one contact first." },
        { status: 400 }
      )
    }

    const project = await prisma.project.create({
      data: {
        clientId,
        name,
        description: description || null,
      },
      include: {
        client: true,
      },
    })

    return NextResponse.json(project, { status: 201 })
  } catch (error) {
    console.error("Error creating project:", error)
    return NextResponse.json(
      { error: "Failed to create project" },
      { status: 500 }
    )
  }
}
