import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission, getPermissionScope } from "@/lib/permissions"
import { PermissionScope } from "@/lib/permissions"
import { createActivitySchema } from "@/lib/validations"
import { daysInMonth } from "@/lib/utils"

export async function POST(request: NextRequest) {
  try {
    const authResult = await requirePermission("activities", "create")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    const body = await request.json()

    const validation = createActivitySchema.safeParse(body)
    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.issues },
        { status: 400 }
      )
    }

    const { monthlyReportId, day, description, contactName, startTime, endTime, hours, status } = validation.data

    const scope = getPermissionScope(session, "activities", "create")

    // Wrap the report lookup + day validation + activity create + totalHours
    // recompute in a single transaction with a row-level lock on the report.
    // The lock serializes against PUT /api/reports/[id] period-change, closing
    // the race window where a concurrent activity write could land a day that
    // doesn't fit the just-changed month.
    const result = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT id FROM "monthly_reports" WHERE id = ${monthlyReportId} FOR UPDATE`

      const report = await tx.monthlyReport.findUnique({
        where: { id: monthlyReportId, deletedAt: null },
      })

      if (!report) {
        return { kind: "not_found" as const }
      }

      if (scope === PermissionScope.OWN && report.consultantId !== session.user.id) {
        return { kind: "forbidden" as const }
      }

      if (day != null) {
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

      const activity = await tx.activity.create({
        data: {
          monthlyReportId,
          day: day ?? null,
          description,
          contactName,
          startTime: startTime ?? null,
          endTime: endTime ?? null,
          hours,
          status: status ?? "EN_PROCESO",
        },
      })

      const totals = await tx.activity.aggregate({
        where: { monthlyReportId, deletedAt: null },
        _sum: { hours: true },
      })

      await tx.monthlyReport.update({
        where: { id: monthlyReportId },
        data: { totalHours: totals._sum.hours || 0 },
      })

      return { kind: "ok" as const, activity }
    })

    if (result.kind === "not_found") {
      return NextResponse.json({ error: "Report not found" }, { status: 404 })
    }
    if (result.kind === "forbidden") {
      return NextResponse.json(
        { error: "You don't have permission to add activities to this report" },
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

    return NextResponse.json(result.activity, { status: 201 })
  } catch (error) {
    console.error("Error creating activity:", error)
    return NextResponse.json(
      { error: "Failed to create activity" },
      { status: 500 }
    )
  }
}
