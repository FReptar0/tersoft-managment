import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"
import { parseCSV, validateWBSStructure, sortTasksHierarchically } from "@/lib/wbs-parser"

// POST /api/projects/[id]/tasks/import - Import tasks from WBS CSV
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Only ADMIN and SUPERVISOR can import tasks
    if (
      session.user.role !== "ADMIN" &&
      session.user.role !== "SUPERVISOR" &&
      session.user.role !== "SUPERADMIN"
    ) {
      return NextResponse.json(
        { error: "Only administrators and supervisors can import tasks" },
        { status: 403 }
      )
    }

    const { id: projectId } = await params

    // Verify project exists
    const project = await prisma.project.findUnique({
      where: { id: projectId, deletedAt: null },
    })

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 })
    }

    const body = await request.json()
    const { csvContent } = body

    if (!csvContent) {
      return NextResponse.json(
        { error: "CSV content is required" },
        { status: 400 }
      )
    }

    // Parse CSV
    const parseResult = await parseCSV(csvContent)

    if (!parseResult.success) {
      return NextResponse.json(
        {
          error: "Failed to parse CSV",
          errors: parseResult.errors,
        },
        { status: 400 }
      )
    }

    // Validate WBS structure
    const structureErrors = validateWBSStructure(parseResult.tasks)
    if (structureErrors.length > 0) {
      return NextResponse.json(
        {
          error: "Invalid WBS structure",
          errors: structureErrors,
        },
        { status: 400 }
      )
    }

    // Sort tasks hierarchically (parents before children)
    const sortedTasks = sortTasksHierarchically(parseResult.tasks)

    // Create tasks in order (using transaction)
    const createdTasks: any[] = []
    const wbsCodeToIdMap = new Map<string, string>()

    await prisma.$transaction(async (tx) => {
      for (const parsedTask of sortedTasks) {
        // Find parent task ID if parent code exists
        let parentTaskId: string | null = null
        if (parsedTask.parentCode) {
          parentTaskId = wbsCodeToIdMap.get(parsedTask.parentCode) || null
        }

        // Create task
        const task = await tx.task.create({
          data: {
            projectId,
            name: parsedTask.name,
            description: parsedTask.description || null,
            wbsCode: parsedTask.wbsCode,
            parentTaskId,
            status: "TODO",
            priority: "MEDIUM",
            progress: 0,
            order: parsedTask.order,
            createdBy: session.user.id,
          },
          include: {
            parentTask: {
              select: {
                id: true,
                name: true,
                wbsCode: true,
              },
            },
          },
        })

        // Map WBS code to task ID for parent lookup
        wbsCodeToIdMap.set(parsedTask.wbsCode, task.id)
        createdTasks.push(task)
      }
    })

    // Count statistics
    const rootTasks = createdTasks.filter((t) => !t.parentTaskId)
    const subtasks = createdTasks.filter((t) => t.parentTaskId)

    return NextResponse.json({
      success: true,
      summary: {
        total: createdTasks.length,
        rootTasks: rootTasks.length,
        subtasks: subtasks.length,
      },
      tasks: createdTasks,
    })
  } catch (error) {
    console.error("Error importing tasks:", error)
    return NextResponse.json(
      { error: "Failed to import tasks" },
      { status: 500 }
    )
  }
}
