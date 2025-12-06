import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()
    const { reportIds, action } = body

    if (!reportIds || !Array.isArray(reportIds) || reportIds.length === 0) {
      return NextResponse.json(
        { error: "Report IDs are required" },
        { status: 400 }
      )
    }

    if (!["publish", "unpublish", "delete"].includes(action)) {
      return NextResponse.json(
        { error: "Invalid action. Must be publish, unpublish, or delete" },
        { status: 400 }
      )
    }

    // Check permissions
    const isAdmin = session.user.role === "ADMIN"
    const isSupervisor = session.user.role === "SUPERVISOR"
    const isConsultant = session.user.role === "CONSULTANT"

    // Get reports to verify ownership and permissions
    const reports = await prisma.monthlyReport.findMany({
      where: {
        id: { in: reportIds },
        deletedAt: null,
      },
      select: {
        id: true,
        status: true,
        consultantId: true,
      },
    })

    if (reports.length === 0) {
      return NextResponse.json(
        { error: "No valid reports found" },
        { status: 404 }
      )
    }

    // Permission checks based on action
    if (action === "publish") {
      // All roles can publish their own draft reports
      const invalidReports = reports.filter(r =>
        r.status === "PUBLISHED" ||
        (isConsultant && r.consultantId !== session.user.id)
      )

      if (invalidReports.length > 0) {
        return NextResponse.json(
          { error: "Some reports are already published or you don't have permission" },
          { status: 403 }
        )
      }

      // Publish reports
      await prisma.monthlyReport.updateMany({
        where: { id: { in: reports.map(r => r.id) } },
        data: { status: "PUBLISHED" },
      })

      return NextResponse.json({
        success: true,
        message: `${reports.length} report(s) published successfully`,
        count: reports.length,
      })
    }

    if (action === "unpublish") {
      // Only admins and supervisors can unpublish
      if (!isAdmin && !isSupervisor) {
        return NextResponse.json(
          { error: "Only admins and supervisors can unpublish reports" },
          { status: 403 }
        )
      }

      const invalidReports = reports.filter(r => r.status === "DRAFT")

      if (invalidReports.length > 0) {
        return NextResponse.json(
          { error: "Some reports are already drafts" },
          { status: 400 }
        )
      }

      // Unpublish reports
      await prisma.monthlyReport.updateMany({
        where: { id: { in: reports.map(r => r.id) } },
        data: { status: "DRAFT" },
      })

      return NextResponse.json({
        success: true,
        message: `${reports.length} report(s) unpublished successfully`,
        count: reports.length,
      })
    }

    if (action === "delete") {
      // Only admins can delete, or consultants can delete their own drafts
      if (isConsultant) {
        const invalidReports = reports.filter(r =>
          r.consultantId !== session.user.id || r.status === "PUBLISHED"
        )

        if (invalidReports.length > 0) {
          return NextResponse.json(
            { error: "You can only delete your own draft reports" },
            { status: 403 }
          )
        }
      } else if (!isAdmin && !isSupervisor) {
        return NextResponse.json(
          { error: "Insufficient permissions" },
          { status: 403 }
        )
      }

      // Soft delete reports
      await prisma.monthlyReport.updateMany({
        where: { id: { in: reports.map(r => r.id) } },
        data: { deletedAt: new Date() },
      })

      return NextResponse.json({
        success: true,
        message: `${reports.length} report(s) deleted successfully`,
        count: reports.length,
      })
    }

    return NextResponse.json(
      { error: "Invalid action" },
      { status: 400 }
    )
  } catch (error) {
    console.error("Error processing bulk action:", error)
    return NextResponse.json(
      { error: "Failed to process bulk action" },
      { status: 500 }
    )
  }
}
