import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission, getPermissionScope, hasPermission } from "@/lib/permissions"
import { PermissionScope } from "@/lib/permissions"
import { updateReportSchema } from "@/lib/validations"
import { daysInMonth } from "@/lib/utils"
import { writeReportAudit } from "@/lib/audit/report"

const MONTH_NAMES = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"] as const

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requirePermission("reports", "view")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    const { id } = await params

    const report = await prisma.monthlyReport.findUnique({
      where: { id, deletedAt: null },
      include: {
        client: {
          include: {
            contacts: true,
          },
        },
        project: true,
        consultant: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        activities: {
          where: {
            deletedAt: null,
          },
          orderBy: {
            day: "asc",
          },
        },
      },
    })

    if (!report) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 })
    }

    // OWN scope: can only view own reports
    const viewScope = getPermissionScope(session, "reports", "view")
    if (viewScope === PermissionScope.OWN && !session.user.isClientRole && report.consultantId !== session.user.id) {
      return NextResponse.json(
        { error: "You don't have permission to view this report" },
        { status: 403 }
      )
    }

    return NextResponse.json(report)
  } catch (error) {
    console.error("Error fetching report:", error)
    return NextResponse.json(
      { error: "Failed to fetch report" },
      { status: 500 }
    )
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requirePermission("reports", "edit")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    const { id } = await params
    const body = await request.json()

    const validation = updateReportSchema.safeParse(body)
    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.issues },
        { status: 400 }
      )
    }
    const { supportTypes, observations, month, year } = validation.data

    const existingReport = await prisma.monthlyReport.findUnique({
      where: { id, deletedAt: null },
    })

    if (!existingReport) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 })
    }

    // OWN scope: can only update own reports
    const editScope = getPermissionScope(session, "reports", "edit")
    if (editScope === PermissionScope.OWN && existingReport.consultantId !== session.user.id) {
      return NextResponse.json(
        { error: "You don't have permission to update this report" },
        { status: 403 }
      )
    }

    const isPeriodChange =
      (month !== undefined && month !== existingReport.month) ||
      (year !== undefined && year !== existingReport.year)

    // Period changes are only allowed on DRAFT reports. Other field edits on
    // PUBLISHED reports are intentionally left unchanged here — see TODO in
    // commit message.
    if (isPeriodChange && existingReport.status !== "DRAFT") {
      return NextResponse.json(
        { error: "Solo se puede cambiar la fecha de un reporte en borrador" },
        { status: 403 }
      )
    }

    if (isPeriodChange) {
      const targetMonth = month ?? existingReport.month
      const targetYear = year ?? existingReport.year

      try {
        const report = await prisma.$transaction(async (tx) => {
          // Lock the report row to serialize concurrent date changes / activity
          // creations against the same report.
          await tx.$executeRaw`SELECT id FROM "monthly_reports" WHERE id = ${id} FOR UPDATE`

          const conflicting = await tx.monthlyReport.findFirst({
            where: {
              consultantId: existingReport.consultantId,
              clientId: existingReport.clientId,
              projectId: existingReport.projectId,
              month: targetMonth,
              year: targetYear,
              deletedAt: null,
              NOT: { id },
            },
            select: { id: true, status: true },
          })

          if (conflicting) {
            throw new PeriodConflictError(targetMonth, targetYear, conflicting.id, conflicting.status)
          }

          const maxDay = daysInMonth(targetYear, targetMonth)
          const outOfRange = await tx.activity.findMany({
            where: {
              monthlyReportId: id,
              deletedAt: null,
              day: { gt: maxDay },
            },
            select: {
              id: true,
              day: true,
              description: true,
              contactName: true,
              hours: true,
            },
            orderBy: { day: "asc" },
          })

          if (outOfRange.length > 0) {
            throw new ActivityDayOutOfRangeError(targetMonth, targetYear, maxDay, outOfRange)
          }

          const period = `${MONTH_NAMES[targetMonth - 1]}-${targetYear.toString().slice(-2)}`

          const updated = await tx.monthlyReport.update({
            where: { id },
            data: {
              month: targetMonth,
              year: targetYear,
              period,
              autoCreated: false,
              ...(supportTypes !== undefined && { supportTypes }),
              ...(observations !== undefined && { observations }),
            },
            include: {
              client: true,
              project: true,
              activities: {
                where: { deletedAt: null },
              },
            },
          })

          await writeReportAudit(tx, {
            reportId: id,
            userId: session.user.id,
            action: "PERIOD_CHANGED",
            before: {
              month: existingReport.month,
              year: existingReport.year,
              period: existingReport.period,
            },
            after: {
              month: targetMonth,
              year: targetYear,
              period,
            },
          })

          return updated
        })

        return NextResponse.json(report)
      } catch (err) {
        if (err instanceof PeriodConflictError) {
          return NextResponse.json(
            {
              error: `Ya tienes un reporte de ${formatPeriodEs(err.month, err.year)} para este cliente y proyecto`,
              code: "PERIOD_ALREADY_EXISTS",
              targetMonth: err.month,
              targetYear: err.year,
              conflictingReportId: err.reportId,
              conflictingReportStatus: err.reportStatus,
            },
            { status: 409 }
          )
        }
        if (err instanceof ActivityDayOutOfRangeError) {
          return NextResponse.json(
            {
              error: "Algunas actividades tienen un día que no existe en el mes destino",
              code: "ACTIVITY_DAY_OUT_OF_RANGE",
              targetMonth: err.month,
              targetYear: err.year,
              maxDayInTargetMonth: err.maxDay,
              conflictingActivities: err.activities,
            },
            { status: 422 }
          )
        }
        throw err
      }
    }

    // Non-period field edits (supportTypes / observations) are only allowed on
    // DRAFT reports — publishing freezes the report. Mirrors the gate on
    // period-change above, so the published-state contract is symmetric.
    // To correct a PUBLISHED report: unpublish (existing endpoint), edit,
    // republish. See docs/adr/0003-published-report-edit-guard.md.
    if (existingReport.status !== "DRAFT") {
      return NextResponse.json(
        {
          error: "No se puede editar un reporte publicado. Despublique el reporte para editarlo.",
        },
        { status: 403 }
      )
    }

    // Compute the per-field diff. Only fields that actually changed go into
    // the audit row's before/after so the payload stays small and the diff
    // renders cleanly downstream.
    const beforeDiff: Record<string, unknown> = {}
    const afterDiff: Record<string, unknown> = {}
    if (supportTypes !== undefined &&
        JSON.stringify(existingReport.supportTypes) !== JSON.stringify(supportTypes)) {
      beforeDiff.supportTypes = existingReport.supportTypes
      afterDiff.supportTypes = supportTypes
    }
    if (observations !== undefined && existingReport.observations !== observations) {
      beforeDiff.observations = existingReport.observations
      afterDiff.observations = observations
    }
    const hasChanges = Object.keys(afterDiff).length > 0

    const report = await prisma.$transaction(async (tx) => {
      const updated = await tx.monthlyReport.update({
        where: { id },
        data: {
          ...(supportTypes !== undefined && { supportTypes }),
          ...(observations !== undefined && { observations }),
        },
        include: {
          client: true,
          project: true,
          activities: {
            where: {
              deletedAt: null,
            },
          },
        },
      })

      // Skip the audit row entirely on no-op PUTs (e.g., client sends the same
      // values back). Otherwise the audit log fills with empty-diff noise.
      if (hasChanges) {
        await writeReportAudit(tx, {
          reportId: id,
          userId: session.user.id,
          action: "UPDATED",
          before: beforeDiff,
          after: afterDiff,
        })
      }

      return updated
    })

    return NextResponse.json(report)
  } catch (error: any) {
    console.error("Error updating report:", error)

    // Defensive: with the partial unique index + pre-check inside the
    // transaction, P2002 should be unreachable. Kept as a guard against a
    // race between two concurrent date changes targeting the same key.
    if (error.code === 'P2002') {
      return NextResponse.json(
        { error: "Otro reporte ya ocupa esa combinación de cliente, proyecto y mes." },
        { status: 409 }
      )
    }

    return NextResponse.json(
      { error: "Failed to update report" },
      { status: 500 }
    )
  }
}

class PeriodConflictError extends Error {
  constructor(
    public month: number,
    public year: number,
    public reportId: string,
    public reportStatus: string
  ) {
    super("PERIOD_ALREADY_EXISTS")
  }
}

class ActivityDayOutOfRangeError extends Error {
  constructor(
    public month: number,
    public year: number,
    public maxDay: number,
    public activities: Array<{
      id: string
      day: number | null
      description: string
      contactName: string
      hours: number
    }>
  ) {
    super("ACTIVITY_DAY_OUT_OF_RANGE")
  }
}

function formatPeriodEs(month: number, year: number): string {
  const names = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"]
  return `${names[month - 1]} ${year}`
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requirePermission("reports", "delete")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    const { id } = await params

    const report = await prisma.monthlyReport.findUnique({
      where: { id, deletedAt: null },
    })

    if (!report) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 })
    }

    // Check ownership for OWN scope
    const deleteScope = getPermissionScope(session, "reports", "delete")
    if (deleteScope === PermissionScope.OWN && report.consultantId !== session.user.id) {
      return NextResponse.json(
        { error: "You don't have permission to delete this report" },
        { status: 403 }
      )
    }

    // Published report deletion requires delete_published permission
    if (report.status === "PUBLISHED") {
      if (!hasPermission(session, "reports", "delete_published")) {
        return NextResponse.json(
          { error: "You don't have permission to delete published reports. Contact an administrator." },
          { status: 403 }
        )
      }
    }

    // Soft delete the report and audit-log in the same transaction so the log
    // can't drift from reality. See docs/adr/0005-report-mutation-audit-log.md.
    const deletedAt = new Date()
    await prisma.$transaction(async (tx) => {
      await tx.monthlyReport.update({
        where: { id },
        data: { deletedAt },
      })
      await writeReportAudit(tx, {
        reportId: id,
        userId: session.user.id,
        action: "SOFT_DELETED",
        before: { deletedAt: null, status: report.status },
        after: { deletedAt: deletedAt.toISOString() },
      })
    })

    return NextResponse.json({ message: "Report deleted successfully" })
  } catch (error) {
    console.error("Error deleting report:", error)
    return NextResponse.json(
      { error: "Failed to delete report" },
      { status: 500 }
    )
  }
}
