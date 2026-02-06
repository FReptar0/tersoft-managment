import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission } from "@/lib/permissions"
import { calculateCriticalPath, TaskNode } from "@/lib/critical-path"

/**
 * Helper function to calculate days between two dates
 */
function daysBetween(start: Date, end: Date): number {
  return Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))
}

/**
 * GET /api/projects/[id]/critical-path
 *
 * Calculates and returns the critical path for a project
 * The critical path is the longest sequence of dependent tasks that determines
 * the minimum project duration.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requirePermission("tasks", "view")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }

    const { id: projectId } = await params

    // Fetch all tasks with their dependencies
    const tasks = await prisma.task.findMany({
      where: {
        projectId,
        deletedAt: null,
      },
      include: {
        dependencies: {
          include: {
            predecessor: {
              select: {
                id: true,
                startDate: true,
                endDate: true,
              },
            },
          },
        },
        dependents: {
          include: {
            dependent: {
              select: {
                id: true,
                startDate: true,
                endDate: true,
              },
            },
          },
        },
      },
    })

    // Convert to TaskNode format for critical path algorithm
    const taskNodes: TaskNode[] = tasks.map((task) => ({
      id: task.id,
      name: task.name,
      wbsCode: task.wbsCode,
      duration:
        task.startDate && task.endDate ? daysBetween(new Date(task.startDate), new Date(task.endDate)) : 0,
      startDate: task.startDate ? new Date(task.startDate) : null,
      endDate: task.endDate ? new Date(task.endDate) : null,
      predecessors: task.dependencies.map((dep) => ({
        id: dep.predecessorId,
        type: dep.dependencyType,
        lag: dep.lagDays,
      })),
      successors: task.dependents.map((dep) => ({
        id: dep.dependentId,
        type: dep.dependencyType,
        lag: dep.lagDays,
      })),
    }))

    // Calculate critical path
    const result = calculateCriticalPath(taskNodes)

    // Convert Map to plain object for JSON serialization
    const taskMetrics: Record<string, any> = {}
    Object.entries(result.taskMetrics).forEach(([taskId, metrics]) => {
      taskMetrics[taskId] = {
        earlyStart: metrics.earlyStart.toISOString(),
        earlyFinish: metrics.earlyFinish.toISOString(),
        lateStart: metrics.lateStart.toISOString(),
        lateFinish: metrics.lateFinish.toISOString(),
        slack: metrics.slack,
        isCritical: metrics.isCritical,
      }
    })

    return NextResponse.json({
      criticalPath: result.criticalPath,
      taskMetrics,
      projectDuration: result.projectDuration,
      projectStartDate: result.projectStartDate.toISOString(),
      projectEndDate: result.projectEndDate.toISOString(),
    })
  } catch (error) {
    console.error("Error calculating critical path:", error)
    return NextResponse.json({ error: "Failed to calculate critical path" }, { status: 500 })
  }
}
