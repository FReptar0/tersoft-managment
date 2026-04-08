import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAuth } from "@/lib/permissions"
import { addDays } from "date-fns"

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireAuth()
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    // Only CLIENT users should use this endpoint
    if (!session.user.isClientRole || !session.user.clientId) {
      return NextResponse.json(
        { error: "This endpoint is for client users only" },
        { status: 403 }
      )
    }

    const clientId = session.user.clientId

    // Get total projects count
    const totalProjects = await prisma.project.count({
      where: { clientId, deletedAt: null },
    })

    // Get active projects count (projects with recent activity or that aren't ended)
    const now = new Date()
    const activeProjects = await prisma.project.count({
      where: {
        clientId,
        deletedAt: null,
        OR: [
          { endDate: null },
          { endDate: { gte: now } }
        ]
      },
    })

    // Get total reports count
    const totalReports = await prisma.monthlyReport.count({
      where: { clientId, deletedAt: null },
    })

    // Get total hours from reports
    const hoursAggregate = await prisma.monthlyReport.aggregate({
      where: { clientId, deletedAt: null },
      _sum: { totalHours: true },
    })

    const totalHours = hoursAggregate._sum.totalHours || 0

    // Get tasks in progress
    const tasksInProgress = await prisma.task.count({
      where: {
        project: { clientId },
        status: "IN_PROGRESS",
        deletedAt: null,
      },
    })

    // Get completed tasks
    const tasksCompleted = await prisma.task.count({
      where: {
        project: { clientId },
        status: "DONE",
        deletedAt: null,
      },
    })

    // Get total tasks
    const totalTasks = await prisma.task.count({
      where: {
        project: { clientId },
        deletedAt: null,
      },
    })

    // Get upcoming deadlines (tasks due in next 7 days)
    const sevenDaysFromNow = addDays(now, 7)

    const upcomingDeadlines = await prisma.task.findMany({
      where: {
        project: { clientId },
        endDate: {
          gte: now,
          lte: sevenDaysFromNow,
        },
        status: { notIn: ["DONE", "CANCELLED"] },
        deletedAt: null,
      },
      include: {
        project: {
          select: { id: true, name: true },
        },
        assignee: {
          select: { id: true, name: true },
        },
      },
      orderBy: { endDate: "asc" },
      take: 5,
    })

    // Calculate days until due for each task
    const upcomingDeadlinesWithDays = upcomingDeadlines.map((task) => {
      const daysUntilDue = task.endDate
        ? Math.ceil(
            (new Date(task.endDate).getTime() - now.getTime()) /
              (1000 * 60 * 60 * 24)
          )
        : 0

      return {
        id: task.id,
        name: task.name,
        wbsCode: task.wbsCode,
        status: task.status,
        priority: task.priority,
        endDate: task.endDate,
        daysUntilDue,
        projectId: task.project.id,
        projectName: task.project.name,
        assignee: task.assignee,
      }
    })

    return NextResponse.json({
      totalProjects,
      activeProjects,
      totalReports,
      totalHours,
      tasksInProgress,
      tasksCompleted,
      totalTasks,
      upcomingDeadlines: upcomingDeadlinesWithDays,
    })
  } catch (error) {
    console.error("Error fetching dashboard stats:", error)
    return NextResponse.json(
      { error: "Failed to fetch dashboard stats" },
      { status: 500 }
    )
  }
}
