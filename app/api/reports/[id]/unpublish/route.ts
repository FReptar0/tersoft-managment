import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission } from "@/lib/permissions"
import { writeReportAudit } from "@/lib/audit/report"

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requirePermission("reports", "unpublish")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    const { id: reportId } = await params

    // Fetch the report
    const report = await prisma.monthlyReport.findUnique({
      where: { id: reportId, deletedAt: null },
    })

    if (!report) {
      return NextResponse.json(
        { error: "Report not found" },
        { status: 404 }
      )
    }

    // Validate that the report is currently PUBLISHED
    if (report.status !== "PUBLISHED") {
      return NextResponse.json(
        { error: "Only published reports can be unpublished" },
        { status: 400 }
      )
    }

    // Update the report back to DRAFT status and audit-log atomically.
    // See docs/adr/0005-report-mutation-audit-log.md.
    const unpublishedReport = await prisma.$transaction(async (tx) => {
      const updated = await tx.monthlyReport.update({
        where: { id: reportId },
        data: {
          status: "DRAFT",
          publishedAt: null,
          // Keep the PDF path so it can be regenerated if needed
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
            orderBy: {
              day: "asc",
            },
          },
        },
      })

      await writeReportAudit(tx, {
        reportId,
        userId: session.user.id,
        action: "UNPUBLISHED",
        before: {
          status: "PUBLISHED",
          publishedAt: report.publishedAt?.toISOString() ?? null,
        },
        after: { status: "DRAFT", publishedAt: null },
      })

      return updated
    })

    return NextResponse.json(unpublishedReport)
  } catch (error) {
    console.error("Error unpublishing report:", error)
    return NextResponse.json(
      { error: "Failed to unpublish report" },
      { status: 500 }
    )
  }
}
