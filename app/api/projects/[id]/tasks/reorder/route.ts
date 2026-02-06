import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission } from "@/lib/permissions"

// PUT /api/projects/[id]/tasks/reorder - Bulk update task order
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requirePermission("tasks", "reorder")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }

    const { id: projectId } = await params
    const body = await request.json()
    const { updates } = body

    if (!updates || !Array.isArray(updates)) {
      return NextResponse.json(
        { error: "Updates array is required" },
        { status: 400 }
      )
    }

    // Verify project exists
    const project = await prisma.project.findUnique({
      where: { id: projectId, deletedAt: null },
    })

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 })
    }

    // Verify all tasks belong to this project
    const taskIds = updates.map((u: { id: string }) => u.id)
    const tasks = await prisma.task.findMany({
      where: {
        id: { in: taskIds },
        projectId,
        deletedAt: null,
      },
    })

    if (tasks.length !== taskIds.length) {
      return NextResponse.json(
        { error: "Some tasks not found or don't belong to this project" },
        { status: 404 }
      )
    }

    // Update task orders and WBS codes in a transaction
    await prisma.$transaction(
      updates.map((update: { id: string; order: number; wbsCode?: string }) =>
        prisma.task.update({
          where: { id: update.id },
          data: {
            order: update.order,
            ...(update.wbsCode && { wbsCode: update.wbsCode }),
          },
        })
      )
    )

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error reordering tasks:", error)
    return NextResponse.json(
      { error: "Failed to reorder tasks" },
      { status: 500 }
    )
  }
}
