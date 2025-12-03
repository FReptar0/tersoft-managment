import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Only ADMIN and SUPERVISOR can unpublish reports
    if (session.user.role !== "ADMIN" && session.user.role !== "SUPERVISOR") {
      return NextResponse.json(
        { error: "Only administrators and supervisors can unpublish reports" },
        { status: 403 }
      )
    }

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

    // Update the report back to DRAFT status
    const unpublishedReport = await prisma.monthlyReport.update({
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

    return NextResponse.json(unpublishedReport)
  } catch (error) {
    console.error("Error unpublishing report:", error)
    return NextResponse.json(
      { error: "Failed to unpublish report" },
      { status: 500 }
    )
  }
}
