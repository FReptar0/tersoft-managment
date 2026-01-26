import { NextRequest, NextResponse } from "next/server"
import { requireAuth } from "@/lib/auth-utils"
import { prisma } from "@/lib/prisma"
import { ProjectType } from "@prisma/client"

/**
 * POST /api/projects/bulk-set-type
 * Bulk update project types for migration
 */
export async function POST(request: NextRequest) {
  try {
    const authResult = await requireAuth(["SUPERADMIN", "ADMIN"])
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }

    const { updates } = await request.json()
    // updates: Array<{ projectId: string, type: ProjectType }>

    if (!Array.isArray(updates)) {
      return NextResponse.json({ error: "Formato de actualizaciones inválido" }, { status: 400 })
    }

    // Update each project
    const results = await Promise.allSettled(
      updates.map(({ projectId, type }) =>
        prisma.project.update({
          where: { id: projectId },
          data: { type }
        })
      )
    )

    const succeeded = results.filter((r) => r.status === "fulfilled").length
    const failed = results.filter((r) => r.status === "rejected").length

    return NextResponse.json({
      success: true,
      message: `${succeeded} proyectos actualizados, ${failed} fallaron`,
      succeeded,
      failed
    })

  } catch (error) {
    console.error("Error bulk updating project types:", error)
    return NextResponse.json(
      { error: "Error al actualizar tipos de proyecto" },
      { status: 500 }
    )
  }
}
