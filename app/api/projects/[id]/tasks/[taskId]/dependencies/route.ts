import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission } from "@/lib/permissions"
import { wouldCreateCycle, validateDependencyTasks } from "@/lib/dependency-utils"

/**
 * GET /api/projects/[id]/tasks/[taskId]/dependencies
 *
 * Returns all dependencies for a specific task
 * Includes both predecessors (tasks this depends on) and successors (tasks depending on this)
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; taskId: string }> }
) {
  try {
    const authResult = await requirePermission("tasks", "view")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }

    const { taskId } = await params

    const dependencies = await prisma.taskDependency.findMany({
      where: {
        OR: [{ predecessorId: taskId }, { dependentId: taskId }],
      },
      include: {
        predecessor: {
          select: {
            id: true,
            name: true,
            wbsCode: true,
            startDate: true,
            endDate: true,
          },
        },
        dependent: {
          select: {
            id: true,
            name: true,
            wbsCode: true,
            startDate: true,
            endDate: true,
          },
        },
      },
    })

    return NextResponse.json({ dependencies })
  } catch (error) {
    console.error("Error fetching dependencies:", error)
    return NextResponse.json({ error: "Failed to fetch dependencies" }, { status: 500 })
  }
}

/**
 * POST /api/projects/[id]/tasks/[taskId]/dependencies
 *
 * Creates a new task dependency
 * Validates:
 * - Both tasks exist and belong to same project
 * - No circular dependencies
 * - Dependency doesn't already exist
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; taskId: string }> }
) {
  try {
    const authResult = await requirePermission("tasks", "manage_dependencies")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }

    const { taskId } = await params
    const body = await request.json()
    const { predecessorId, dependencyType, lagDays } = body

    // Use taskId from params as dependentId
    const dependentId = taskId

    // Validate inputs
    if (!predecessorId) {
      return NextResponse.json({ error: "Predecessor ID is required" }, { status: 400 })
    }

    if (predecessorId === dependentId) {
      return NextResponse.json({ error: "A task cannot depend on itself" }, { status: 400 })
    }

    // Validate that both tasks exist and belong to same project
    const validation = await validateDependencyTasks(predecessorId, dependentId)
    if (!validation.valid) {
      return NextResponse.json({ error: validation.error }, { status: 400 })
    }

    // Check for circular dependencies
    const wouldCycle = await wouldCreateCycle(predecessorId, dependentId)
    if (wouldCycle) {
      return NextResponse.json(
        {
          error:
            "Adding this dependency would create a circular loop. Tasks cannot depend on each other in a cycle.",
        },
        { status: 400 }
      )
    }

    // Create the dependency
    const dependency = await prisma.taskDependency.create({
      data: {
        predecessorId,
        dependentId,
        dependencyType: dependencyType || "FINISH_TO_START",
        lagDays: lagDays || 0,
      },
      include: {
        predecessor: {
          select: {
            id: true,
            name: true,
            wbsCode: true,
          },
        },
        dependent: {
          select: {
            id: true,
            name: true,
            wbsCode: true,
          },
        },
      },
    })

    return NextResponse.json(dependency, { status: 201 })
  } catch (error) {
    console.error("Error creating dependency:", error)
    return NextResponse.json({ error: "Failed to create dependency" }, { status: 500 })
  }
}

/**
 * DELETE /api/projects/[id]/tasks/[taskId]/dependencies/[dependencyId]
 *
 * Removes a task dependency
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; taskId: string }> }
) {
  try {
    const authResult = await requirePermission("tasks", "manage_dependencies")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }

    // Get dependencyId from URL search params
    const { searchParams } = new URL(request.url)
    const dependencyId = searchParams.get("dependencyId")

    if (!dependencyId) {
      return NextResponse.json({ error: "Dependency ID is required" }, { status: 400 })
    }

    // Verify dependency exists
    const dependency = await prisma.taskDependency.findUnique({
      where: { id: dependencyId },
    })

    if (!dependency) {
      return NextResponse.json({ error: "Dependency not found" }, { status: 404 })
    }

    // Delete the dependency
    await prisma.taskDependency.delete({
      where: { id: dependencyId },
    })

    return NextResponse.json({ message: "Dependency deleted successfully" })
  } catch (error) {
    console.error("Error deleting dependency:", error)
    return NextResponse.json({ error: "Failed to delete dependency" }, { status: 500 })
  }
}
