import { NextRequest, NextResponse } from "next/server"
import { requireAuth } from "@/lib/auth-utils"
import { prisma } from "@/lib/prisma"
import { validateProjectPublishing } from "@/lib/project-validation"
import { ProjectStatus } from "@prisma/client"

/**
 * POST /api/projects/[id]/publish
 * Publishes a project (moves from DRAFT to ACTIVE)
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    // 1. Auth check
    const authResult = await requireAuth(["SUPERADMIN", "ADMIN", "SUPERVISOR"])
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }

    const { id: projectId } = await params

    // 3. Validate publishing requirements
    const validation = await validateProjectPublishing(projectId)

    if (!validation.canPublish) {
      return NextResponse.json(
        {
          error: "No se puede publicar el proyecto",
          errors: validation.errors,
          warnings: validation.warnings
        },
        { status: 400 }
      )
    }

    // 4. Update project status to ACTIVE
    const project = await prisma.project.update({
      where: { id: projectId },
      data: {
        status: ProjectStatus.ACTIVE
      },
      include: {
        responsible: {
          select: { id: true, name: true, email: true }
        }
      }
    })

    return NextResponse.json({
      success: true,
      message: "Proyecto publicado exitosamente",
      project: {
        id: project.id,
        name: project.name,
        status: project.status,
        type: project.type
      }
    })

  } catch (error) {
    console.error("Error publishing project:", error)
    return NextResponse.json(
      { error: "Error al publicar el proyecto" },
      { status: 500 }
    )
  }
}
