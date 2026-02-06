import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission, hasPermission, getPermissionScope } from "@/lib/permissions"
import { PermissionScope } from "@/lib/permissions"

export async function POST(request: NextRequest) {
  try {
    // Require at least bulk_actions permission
    const authResult = await requirePermission("reports", "bulk_actions")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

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

    // Check specific permission for the requested action
    if (action === "publish" && !hasPermission(session, "reports", "publish")) {
      return NextResponse.json(
        { error: "You don't have permission to publish reports" },
        { status: 403 }
      )
    }
    if (action === "unpublish" && !hasPermission(session, "reports", "unpublish")) {
      return NextResponse.json(
        { error: "You don't have permission to unpublish reports" },
        { status: 403 }
      )
    }
    if (action === "delete" && !hasPermission(session, "reports", "delete")) {
      return NextResponse.json(
        { error: "You don't have permission to delete reports" },
        { status: 403 }
      )
    }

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
      const publishScope = getPermissionScope(session, "reports", "publish")

      const invalidReports = reports.filter(r =>
        r.status === "PUBLISHED" ||
        (publishScope === PermissionScope.OWN && r.consultantId !== session.user.id)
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
      const deleteScope = getPermissionScope(session, "reports", "delete")

      // OWN scope: can only delete own draft reports
      if (deleteScope === PermissionScope.OWN) {
        const invalidReports = reports.filter(r =>
          r.consultantId !== session.user.id || r.status === "PUBLISHED"
        )

        if (invalidReports.length > 0) {
          return NextResponse.json(
            { error: "You can only delete your own draft reports" },
            { status: 403 }
          )
        }
      }

      // Check if any are published and user lacks delete_published permission
      const publishedReports = reports.filter(r => r.status === "PUBLISHED")
      if (publishedReports.length > 0 && !hasPermission(session, "reports", "delete_published")) {
        return NextResponse.json(
          { error: "You don't have permission to delete published reports" },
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
