import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission, getPermissionScope } from "@/lib/permissions"
import { PermissionScope } from "@/lib/permissions"
import { daysInMonth } from "@/lib/utils"
import { writeReportAudit } from "@/lib/audit/report"

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requirePermission("reports", "publish")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    const { id: reportId } = await params

    // Fetch the report with activities (exclude deleted activities)
    const report = await prisma.monthlyReport.findUnique({
      where: { id: reportId, deletedAt: null },
      include: {
        activities: {
          where: {
            deletedAt: null,
          },
        },
      },
    })

    if (!report) {
      return NextResponse.json(
        { error: "Report not found" },
        { status: 404 }
      )
    }

    // OWN scope: consultants can only publish their own reports
    const publishScope = getPermissionScope(session, "reports", "publish")
    if (publishScope === PermissionScope.OWN && report.consultantId !== session.user.id) {
      return NextResponse.json(
        { error: "You don't have permission to publish this report" },
        { status: 403 }
      )
    }

    // Validate that the report is in DRAFT status
    if (report.status !== "DRAFT") {
      return NextResponse.json(
        { error: "Only draft reports can be published" },
        { status: 400 }
      )
    }

    // Validate that the report has at least one activity
    if (report.activities.length === 0) {
      return NextResponse.json(
        { error: "Cannot publish a report with no activities. Please add at least one activity first." },
        { status: 400 }
      )
    }

    // Validate that at least one support type is selected
    if (!report.supportTypes || report.supportTypes.length === 0) {
      return NextResponse.json(
        { error: "Cannot publish a report without support types. Please select at least one support type." },
        { status: 400 }
      )
    }

    // Belt-and-suspenders against legacy / racey inconsistencies: a report may
    // hold activities whose `day` is outside the report's month if T1 was ever
    // bypassed or if a period change committed before the day-bound activity
    // write. Refuse to publish in that case; force the consultant to fix the
    // out-of-range activities first.
    const maxDay = daysInMonth(report.year, report.month)
    const outOfRange = report.activities
      .filter((a) => a.day != null && a.day > maxDay)
      .map((a) => ({
        id: a.id,
        day: a.day,
        description: a.description,
        contactName: a.contactName,
        hours: a.hours,
      }))

    if (outOfRange.length > 0) {
      return NextResponse.json(
        {
          error: "Algunas actividades tienen un día que no existe en el mes del reporte",
          code: "ACTIVITY_DAY_OUT_OF_RANGE",
          reportMonth: report.month,
          reportYear: report.year,
          maxDayInReportMonth: maxDay,
          conflictingActivities: outOfRange,
        },
        { status: 422 }
      )
    }

    // Update the report to PUBLISHED status and audit-log in the same
    // transaction so the log can't drift from reality. PDF is generated
    // on-demand when downloading. See docs/adr/0005-report-mutation-audit-log.md.
    const publishedAt = new Date()
    const publishedReport = await prisma.$transaction(async (tx) => {
      const updated = await tx.monthlyReport.update({
        where: { id: reportId },
        data: {
          status: "PUBLISHED",
          publishedAt,
        },
        include: {
          client: true,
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

      await writeReportAudit(tx, {
        reportId,
        userId: session.user.id,
        action: "PUBLISHED",
        before: { status: "DRAFT" },
        after: { status: "PUBLISHED", publishedAt: publishedAt.toISOString() },
      })

      return updated
    })

    return NextResponse.json(publishedReport)
  } catch (error) {
    console.error("Error publishing report:", error)
    return NextResponse.json(
      { error: "Failed to publish report" },
      { status: 500 }
    )
  }
}
