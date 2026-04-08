import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission } from "@/lib/permissions"
import { areProjectDatesLocked } from "@/lib/project-validation"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requirePermission("projects", "view")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    const { id } = await params

    const whereClause: any = { id, deletedAt: null }

    // If client role, ensure they can only access their own projects
    if (session.user.isClientRole) {
      whereClause.clientId = session.user.clientId
    }

    const project = await prisma.project.findFirst({
      where: whereClause,
      include: {
        client: {
          include: {
            contacts: true,
          },
        },
        responsible: {
          select: { id: true, name: true, email: true }
        }
      },
    })

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 })
    }

    return NextResponse.json(project)
  } catch (error) {
    console.error("Error fetching project:", error)
    return NextResponse.json(
      { error: "Failed to fetch project" },
      { status: 500 }
    )
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requirePermission("projects", "edit")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }

    const { id } = await params
    const body = await request.json()
    const { clientId, name, description, startDate, endDate, realFinishDate, status, type, responsibleId } = body

    // Get current project to check lock status
    const currentProject = await prisma.project.findUnique({
      where: { id },
      select: { type: true, status: true }
    })

    if (!currentProject) {
      return NextResponse.json({ error: "Proyecto no encontrado" }, { status: 404 })
    }

    // Check if trying to modify dates
    const isModifyingDates =
      startDate !== undefined ||
      endDate !== undefined ||
      realFinishDate !== undefined

    if (isModifyingDates && areProjectDatesLocked(currentProject)) {
      return NextResponse.json(
        {
          error: "No se pueden modificar las fechas: El proyecto está publicado y bloqueado",
          projectType: currentProject.type,
          projectStatus: currentProject.status
        },
        { status: 403 }
      )
    }

    const project = await prisma.project.update({
      where: { id },
      data: {
        clientId,
        name,
        description: description || null,
        ...(startDate !== undefined && { startDate: startDate ? new Date(startDate) : null }),
        ...(endDate !== undefined && { endDate: endDate ? new Date(endDate) : null }),
        ...(realFinishDate !== undefined && { realFinishDate: realFinishDate ? new Date(realFinishDate) : null }),
        ...(status !== undefined && { status }),
        ...(type !== undefined && { type }),
        ...(responsibleId !== undefined && { responsibleId }),
      },
      include: {
        client: true,
        responsible: {
          select: { id: true, name: true, email: true }
        }
      },
    })

    return NextResponse.json(project)
  } catch (error) {
    console.error("Error updating project:", error)
    return NextResponse.json(
      { error: "Failed to update project" },
      { status: 500 }
    )
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requirePermission("projects", "delete")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }

    const { id } = await params

    // Soft delete - set deletedAt timestamp
    await prisma.project.update({
      where: { id },
      data: { deletedAt: new Date() },
    })

    return NextResponse.json({ message: "Project deleted successfully" })
  } catch (error) {
    console.error("Error deleting project:", error)
    return NextResponse.json(
      { error: "Failed to delete project" },
      { status: 500 }
    )
  }
}
