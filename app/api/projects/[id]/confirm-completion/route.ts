import { NextRequest, NextResponse } from "next/server"
import { requirePermission } from "@/lib/permissions"
import { setProjectRealFinishDate } from "@/lib/project-completion"

/**
 * POST /api/projects/[id]/confirm-completion
 * Confirms project completion and sets realFinishDate
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requirePermission("projects", "confirm_completion")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }

    const { id: projectId } = await params
    const { realFinishDate } = await request.json()

    if (!realFinishDate) {
      return NextResponse.json(
        { error: "La fecha real de finalización es requerida" },
        { status: 400 }
      )
    }

    const result = await setProjectRealFinishDate(
      projectId,
      new Date(realFinishDate)
    )

    return NextResponse.json({
      success: true,
      message: "Finalización del proyecto confirmada",
      realFinishDate: result.realFinishDate
    })

  } catch (error) {
    console.error("Error confirming project completion:", error)
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Error al confirmar finalización"
      },
      { status: 500 }
    )
  }
}
