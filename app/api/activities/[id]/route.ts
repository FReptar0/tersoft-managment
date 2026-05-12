import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission, getPermissionScope } from "@/lib/permissions"
import { PermissionScope } from "@/lib/permissions"
import { daysInMonth } from "@/lib/utils"

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requirePermission("activities", "delete")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    const { id } = await params

    const activity = await prisma.activity.findUnique({
      where: { id },
      include: {
        monthlyReport: true,
      },
    })

    if (!activity || activity.deletedAt) {
      return NextResponse.json({ error: "Activity not found" }, { status: 404 })
    }

    // OWN scope: can only delete activities in own reports
    const scope = getPermissionScope(session, "activities", "delete")
    if (scope === PermissionScope.OWN && activity.monthlyReport.consultantId !== session.user.id) {
      return NextResponse.json(
        { error: "You don't have permission to delete this activity" },
        { status: 403 }
      )
    }

    const monthlyReportId = activity.monthlyReportId

    // Soft delete - set deletedAt timestamp
    await prisma.activity.update({
      where: { id },
      data: { deletedAt: new Date() },
    })

    // Recalculate total hours for the report (exclude deleted activities)
    const totalHours = await prisma.activity.aggregate({
      where: {
        monthlyReportId,
        deletedAt: null,
      },
      _sum: {
        hours: true,
      },
    })

    await prisma.monthlyReport.update({
      where: { id: monthlyReportId },
      data: {
        totalHours: totalHours._sum.hours || 0,
      },
    })

    return NextResponse.json({ message: "Activity deleted successfully" })
  } catch (error) {
    console.error("Error deleting activity:", error)
    return NextResponse.json(
      { error: "Failed to delete activity" },
      { status: 500 }
    )
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requirePermission("activities", "edit")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    const { id } = await params
    const body = await request.json()
    const { day, description, contactName, startTime, endTime, hours, status } = body

    const scope = getPermissionScope(session, "activities", "edit")

    // Lock the parent report row + validate day fits the report's month + apply
    // the update + recompute totalHours in a single transaction. The lock
    // serializes against PUT /api/reports/[id] period-change so the day-bound
    // check sees a stable (month, year).
    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.activity.findUnique({
        where: { id },
        include: { monthlyReport: true },
      })

      if (!existing || existing.deletedAt) {
        return { kind: "not_found" as const }
      }

      await tx.$executeRaw`SELECT id FROM "monthly_reports" WHERE id = ${existing.monthlyReportId} FOR UPDATE`

      // Re-read the report inside the lock — period may have changed between
      // the initial findUnique and the FOR UPDATE.
      const report = await tx.monthlyReport.findUnique({
        where: { id: existing.monthlyReportId, deletedAt: null },
      })

      if (!report) {
        return { kind: "not_found" as const }
      }

      if (scope === PermissionScope.OWN && report.consultantId !== session.user.id) {
        return { kind: "forbidden" as const }
      }

      if (typeof day === "number" && day !== null) {
        const maxDay = daysInMonth(report.year, report.month)
        if (day > maxDay) {
          return {
            kind: "day_out_of_range" as const,
            reportMonth: report.month,
            reportYear: report.year,
            maxDay,
            providedDay: day,
          }
        }
      }

      const updated = await tx.activity.update({
        where: { id },
        data: {
          day: day || null,
          description,
          contactName,
          startTime: startTime || null,
          endTime: endTime || null,
          hours: parseFloat(hours),
          status: status || "EN_PROCESO",
        },
      })

      const totals = await tx.activity.aggregate({
        where: { monthlyReportId: updated.monthlyReportId, deletedAt: null },
        _sum: { hours: true },
      })

      await tx.monthlyReport.update({
        where: { id: updated.monthlyReportId },
        data: { totalHours: totals._sum.hours || 0 },
      })

      return { kind: "ok" as const, activity: updated }
    })

    if (result.kind === "not_found") {
      return NextResponse.json({ error: "Activity not found" }, { status: 404 })
    }
    if (result.kind === "forbidden") {
      return NextResponse.json(
        { error: "You don't have permission to update this activity" },
        { status: 403 }
      )
    }
    if (result.kind === "day_out_of_range") {
      return NextResponse.json(
        {
          error: "El día no existe en el mes del reporte",
          code: "ACTIVITY_DAY_OUT_OF_RANGE",
          reportMonth: result.reportMonth,
          reportYear: result.reportYear,
          maxDayInReportMonth: result.maxDay,
          providedDay: result.providedDay,
        },
        { status: 422 }
      )
    }

    return NextResponse.json(result.activity)
  } catch (error) {
    console.error("Error updating activity:", error)
    return NextResponse.json(
      { error: "Failed to update activity" },
      { status: 500 }
    )
  }
}
