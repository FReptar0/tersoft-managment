import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission, getClientFilter } from "@/lib/permissions"

export async function GET(request: NextRequest) {
  try {
    const authResult = await requirePermission("projects", "view")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    // Check for typeIsNull query parameter
    const { searchParams } = new URL(request.url)
    const typeIsNull = searchParams.get('typeIsNull') === 'true'

    const whereClause: any = {
      deletedAt: null,
      client: {
        deletedAt: null,
      },
      ...getClientFilter(session),
    }

    // Add type filter if requested
    if (typeIsNull) {
      whereClause.type = null
    }

    const projects = await prisma.project.findMany({
      where: whereClause,
      include: {
        client: {
          include: {
            contacts: true,
          },
        },
        tasks: {
          where: { deletedAt: null },
          select: {
            id: true,
            status: true,
            progress: true,
          },
        },
        _count: {
          select: {
            monthlyReports: true,
            tasks: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    })

    // Calculate stats for each project
    const projectsWithStats = projects.map((project) => {
      const tasks = project.tasks
      const totalTasks = tasks.length
      const completedTasks = tasks.filter((t) => t.status === "DONE").length
      const completionPercentage =
        totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0

      return {
        ...project,
        stats: {
          totalTasks,
          completedTasks,
          completionPercentage,
        },
      }
    })

    // For typeIsNull requests, return simpler format for migration UI
    if (typeIsNull) {
      const simplifiedProjects = projects.map((project) => ({
        id: project.id,
        name: project.name,
        clientName: project.client.name,
        type: project.type
      }))
      return NextResponse.json({ projects: simplifiedProjects })
    }

    return NextResponse.json(projectsWithStats)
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
    const authResult = await requirePermission("projects", "create")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }

    const body = await request.json()
    const { clientId, name, description, type, startDate, endDate } = body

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
        type: type || null,
        startDate: startDate ? new Date(startDate) : null,
        endDate: endDate ? new Date(endDate) : null,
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
