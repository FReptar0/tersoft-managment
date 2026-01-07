import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"

// GET /api/projects/[id]/stats - Get project statistics
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { id: projectId } = await params

    // Verify project exists
    const project = await prisma.project.findUnique({
      where: { id: projectId, deletedAt: null },
      include: {
        client: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    })

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 })
    }

    // Fetch all tasks for this project
    const tasks = await prisma.task.findMany({
      where: {
        projectId,
        deletedAt: null,
      },
      include: {
        assignee: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    })

    // Calculate basic statistics
    const totalTasks = tasks.length
    const completedTasks = tasks.filter((t) => t.status === "DONE").length
    const completionPercentage =
      totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0

    // Calculate average progress
    const averageProgress =
      totalTasks > 0
        ? Math.round(
            tasks.reduce((sum, task) => sum + task.progress, 0) / totalTasks
          )
        : 0

    // Task breakdown by status
    const statusBreakdown = {
      TODO: tasks.filter((t) => t.status === "TODO").length,
      IN_PROGRESS: tasks.filter((t) => t.status === "IN_PROGRESS").length,
      BLOCKED: tasks.filter((t) => t.status === "BLOCKED").length,
      REVIEW: tasks.filter((t) => t.status === "REVIEW").length,
      DONE: tasks.filter((t) => t.status === "DONE").length,
      CANCELLED: tasks.filter((t) => t.status === "CANCELLED").length,
    }

    // Task breakdown by priority
    const priorityBreakdown = {
      LOW: tasks.filter((t) => t.priority === "LOW").length,
      MEDIUM: tasks.filter((t) => t.priority === "MEDIUM").length,
      HIGH: tasks.filter((t) => t.priority === "HIGH").length,
      URGENT: tasks.filter((t) => t.priority === "URGENT").length,
    }

    // Calculate timeline status
    let timelineStatus: "on_track" | "delayed" | "ahead" | "no_timeline" =
      "no_timeline"
    let timelineDetails: any = null

    if (project.startDate && project.endDate) {
      const now = new Date()
      const projectStart = new Date(project.startDate)
      const projectEnd = new Date(project.endDate)
      const totalDuration = projectEnd.getTime() - projectStart.getTime()
      const elapsed = now.getTime() - projectStart.getTime()
      const expectedProgress =
        totalDuration > 0 ? (elapsed / totalDuration) * 100 : 0

      const progressDifference = averageProgress - expectedProgress

      if (progressDifference >= 10) {
        timelineStatus = "ahead"
      } else if (progressDifference <= -10) {
        timelineStatus = "delayed"
      } else {
        timelineStatus = "on_track"
      }

      timelineDetails = {
        projectStart: project.startDate,
        projectEnd: project.endDate,
        expectedProgress: Math.round(expectedProgress),
        actualProgress: averageProgress,
        progressDifference: Math.round(progressDifference),
      }
    }

    // Team workload (tasks per assignee)
    const teamWorkload: {
      userId: string
      userName: string
      totalTasks: number
      completedTasks: number
      inProgressTasks: number
      blockedTasks: number
    }[] = []

    const assigneeMap = new Map<
      string,
      {
        id: string
        name: string
        totalTasks: number
        completedTasks: number
        inProgressTasks: number
        blockedTasks: number
      }
    >()

    tasks.forEach((task) => {
      if (task.assignee) {
        const assigneeId = task.assignee.id
        const assigneeName = task.assignee.name

        if (!assigneeMap.has(assigneeId)) {
          assigneeMap.set(assigneeId, {
            id: assigneeId,
            name: assigneeName,
            totalTasks: 0,
            completedTasks: 0,
            inProgressTasks: 0,
            blockedTasks: 0,
          })
        }

        const stats = assigneeMap.get(assigneeId)!
        stats.totalTasks++

        if (task.status === "DONE") stats.completedTasks++
        if (task.status === "IN_PROGRESS") stats.inProgressTasks++
        if (task.status === "BLOCKED") stats.blockedTasks++
      }
    })

    assigneeMap.forEach((stats) => {
      teamWorkload.push({
        userId: stats.id,
        userName: stats.name,
        totalTasks: stats.totalTasks,
        completedTasks: stats.completedTasks,
        inProgressTasks: stats.inProgressTasks,
        blockedTasks: stats.blockedTasks,
      })
    })

    // Sort by total tasks descending
    teamWorkload.sort((a, b) => b.totalTasks - a.totalTasks)

    // Upcoming deadlines (tasks with Fecha de cierres in the next 7 days)
    const now = new Date()
    const nextWeek = new Date()
    nextWeek.setDate(nextWeek.getDate() + 7)

    const upcomingDeadlines = tasks
      .filter((task) => {
        if (!task.endDate || task.status === "DONE") return false
        const endDate = new Date(task.endDate)
        return endDate >= now && endDate <= nextWeek
      })
      .map((task) => ({
        id: task.id,
        name: task.name,
        wbsCode: task.wbsCode,
        endDate: task.endDate,
        status: task.status,
        priority: task.priority,
        assignee: task.assignee
          ? {
              id: task.assignee.id,
              name: task.assignee.name,
            }
          : null,
      }))
      .sort((a, b) => {
        if (!a.endDate || !b.endDate) return 0
        return new Date(a.endDate).getTime() - new Date(b.endDate).getTime()
      })

    // Overdue tasks
    const overdueTasks = tasks
      .filter((task) => {
        if (!task.endDate || task.status === "DONE") return false
        const endDate = new Date(task.endDate)
        return endDate < now
      })
      .map((task) => ({
        id: task.id,
        name: task.name,
        wbsCode: task.wbsCode,
        endDate: task.endDate,
        status: task.status,
        priority: task.priority,
        assignee: task.assignee
          ? {
              id: task.assignee.id,
              name: task.assignee.name,
            }
          : null,
      }))
      .sort((a, b) => {
        if (!a.endDate || !b.endDate) return 0
        return new Date(a.endDate).getTime() - new Date(b.endDate).getTime()
      })

    // Unassigned tasks
    const unassignedTasks = tasks.filter((t) => !t.assigneeId).length

    // Return comprehensive statistics
    return NextResponse.json({
      project: {
        id: project.id,
        name: project.name,
        client: project.client,
        startDate: project.startDate,
        endDate: project.endDate,
      },
      summary: {
        totalTasks,
        completedTasks,
        inProgressTasks: statusBreakdown.IN_PROGRESS,
        blockedTasks: statusBreakdown.BLOCKED,
        completionPercentage,
        averageProgress,
        unassignedTasks,
      },
      statusBreakdown,
      priorityBreakdown,
      timeline: {
        status: timelineStatus,
        details: timelineDetails,
      },
      teamWorkload,
      upcomingDeadlines,
      overdueTasks,
    })
  } catch (error) {
    console.error("Error fetching project stats:", error)
    return NextResponse.json(
      { error: "Failed to fetch project statistics" },
      { status: 500 }
    )
  }
}
