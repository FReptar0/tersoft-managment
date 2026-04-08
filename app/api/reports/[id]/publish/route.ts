import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission, getPermissionScope } from "@/lib/permissions"
import { PermissionScope } from "@/lib/permissions"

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

    // Update the report to PUBLISHED status (PDF is generated on-demand when downloading)
    const publishedReport = await prisma.monthlyReport.update({
      where: { id: reportId },
      data: {
        status: "PUBLISHED",
        publishedAt: new Date(),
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

    return NextResponse.json(publishedReport)
  } catch (error) {
    console.error("Error publishing report:", error)
    return NextResponse.json(
      { error: "Failed to publish report" },
      { status: 500 }
    )
  }
}
