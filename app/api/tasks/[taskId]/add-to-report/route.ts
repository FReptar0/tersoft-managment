import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAuth } from "@/lib/auth-utils"
import { z } from "zod"

const addToReportSchema = z.object({
  hours: z.number().min(0.1, "Hours must be at least 0.1").max(24, "Hours cannot exceed 24"),
  markComplete: z.boolean().optional().default(false),
  contactName: z.string().optional(),
})

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ taskId: string }> }
) {
  try {
    // 1. Authentication & Authorization
    const authResult = await requireAuth(["CONSULTANT", "ADMIN", "SUPERVISOR", "SUPERADMIN"])
    if (!authResult.authorized || !authResult.session) {
      return NextResponse.json({ error: authResult.error || "Unauthorized" }, { status: authResult.status || 401 })
    }
    const { session } = authResult
    const { taskId } = await params
    const body = await request.json()

    console.log("[add-to-report] Step 1: Auth successful, userId:", session.user.id)

    // 2. Validate input
    const validation = addToReportSchema.safeParse(body)
    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.issues },
        { status: 400 }
      )
    }
    const { hours, markComplete, contactName } = validation.data
    console.log("[add-to-report] Step 2: Validation successful, hours:", hours, "markComplete:", markComplete)

    // 3. Fetch task with full relations
    console.log("[add-to-report] Step 3: Fetching task with id:", taskId)
    const task = await prisma.task.findUnique({
      where: { id: taskId, deletedAt: null },
      include: {
        project: {
          include: {
            client: true,
          },
        },
        requestedBy: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    })

    if (!task) {
      console.log("[add-to-report] Task not found")
      return NextResponse.json({ error: "Task not found" }, { status: 404 })
    }
    console.log("[add-to-report] Task found:", task.name, "projectId:", task.projectId, "clientId:", task.project.clientId)

    // 4. Determine current month/year
    const now = new Date()
    const currentMonth = now.getMonth() + 1 // 1-12
    const currentYear = now.getFullYear()
    console.log("[add-to-report] Step 4: Current month/year:", currentMonth, "/", currentYear)

    // 5. Find or create MonthlyReport
    const reportData = {
      consultantId: session.user.id,
      clientId: task.project.clientId,
      projectId: task.projectId,
      month: currentMonth,
      year: currentYear,
    }
    console.log("[add-to-report] Step 5: Looking for report with data:", reportData)

    // First, check if a report exists (including soft-deleted ones)
    let report = await prisma.monthlyReport.findFirst({
      where: {
        consultantId: session.user.id,
        clientId: task.project.clientId,
        projectId: task.projectId,
        month: currentMonth,
        year: currentYear,
      },
    })

    if (!report) {
      console.log("[add-to-report] Report not found, creating new report")
      // Auto-create report
      const monthNames = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
      const period = `${monthNames[currentMonth - 1]}-${currentYear.toString().slice(-2)}`

      report = await prisma.monthlyReport.create({
        data: {
          ...reportData,
          period,
          status: "DRAFT",
          autoCreated: true,
          supportTypes: [],
          totalHours: 0,
        },
        include: {
          client: true,
          project: true,
        },
      })
      console.log("[add-to-report] Report created with id:", report.id)
    } else if (report.deletedAt !== null) {
      console.log("[add-to-report] Found soft-deleted report, restoring it with id:", report.id)
      // Restore the soft-deleted report
      report = await prisma.monthlyReport.update({
        where: { id: report.id },
        data: {
          deletedAt: null,
          status: "DRAFT",
          autoCreated: true,
        },
        include: {
          client: true,
          project: true,
        },
      })
      console.log("[add-to-report] Report restored")
    } else {
      console.log("[add-to-report] Existing active report found with id:", report.id)
    }

    // 6. Determine activity fields
    const activityContactName = contactName || task.requestedBy?.name || "N/A"
    const activityDay = task.completedAt ? new Date(task.completedAt).getDate() : null
    const activityStatus = markComplete || task.status === "DONE" ? "COMPLETADO" : "EN_PROCESO"
    console.log("[add-to-report] Step 6: Activity fields - contactName:", activityContactName, "day:", activityDay, "status:", activityStatus)

    // 7. Create Activity
    console.log("[add-to-report] Step 7: Creating activity")
    const activity = await prisma.activity.create({
      data: {
        monthlyReportId: report.id,
        taskId: task.id,
        description: task.name,
        contactName: activityContactName,
        hours,
        day: activityDay,
        status: activityStatus,
      },
    })
    console.log("[add-to-report] Activity created with id:", activity.id)

    // 8. Update task if markComplete is true
    let taskUpdated = false
    if (markComplete && task.status !== "DONE") {
      console.log("[add-to-report] Step 8: Marking task as complete")
      await prisma.task.update({
        where: { id: taskId },
        data: {
          status: "DONE",
          progress: 100,
          completedAt: new Date(),
        },
      })
      taskUpdated = true
      console.log("[add-to-report] Task marked as DONE")
    } else {
      console.log("[add-to-report] Step 8: Skipping task update (markComplete:", markComplete, "status:", task.status, ")")
    }

    // 9. Recalculate report totalHours
    console.log("[add-to-report] Step 9: Recalculating report totalHours")
    const totalHours = await prisma.activity.aggregate({
      where: {
        monthlyReportId: report.id,
        deletedAt: null,
      },
      _sum: {
        hours: true,
      },
    })

    await prisma.monthlyReport.update({
      where: { id: report.id },
      data: {
        totalHours: totalHours._sum.hours || 0,
      },
    })
    console.log("[add-to-report] Total hours updated to:", totalHours._sum.hours || 0)

    // 10. Fetch updated report for response
    console.log("[add-to-report] Step 10: Fetching updated report")
    const updatedReport = await prisma.monthlyReport.findUnique({
      where: { id: report.id },
      include: {
        client: true,
        project: true,
      },
    })

    console.log("[add-to-report] Success! Returning response")
    return NextResponse.json({
      activity,
      report: updatedReport,
      taskUpdated,
    }, { status: 201 })

  } catch (error) {
    console.error("[add-to-report] ERROR:", error)
    console.error("[add-to-report] Error stack:", error instanceof Error ? error.stack : "N/A")
    return NextResponse.json(
      {
        error: "Failed to add task to report",
        details: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined
      },
      { status: 500 }
    )
  }
}
