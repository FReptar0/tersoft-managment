import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission, getPermissionScope, PermissionScope } from "@/lib/permissions"

// GET /api/reports/[id]/audit — returns the full audit trail for one report,
// ordered oldest → newest (the UI flips it for display). Gated by
// reports:view_audit; falls back to reports:view OWN-scope ownership so a
// Supervisor with reports:view OWN can still only see audits for their own
// reports. See docs/adr/0005-report-mutation-audit-log.md Phase B.

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requirePermission("reports", "view_audit")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult
    const { id: reportId } = await params

    const report = await prisma.monthlyReport.findUnique({
      where: { id: reportId },
      select: { id: true, consultantId: true, clientId: true, deletedAt: true },
    })

    if (!report) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 })
    }

    // Ownership gate: even with view_audit, OWN-scoped reports:view means
    // the user can only see audits for their own reports. Client-role users
    // are filtered separately by clientId. Soft-deleted reports remain
    // viewable through the audit endpoint so admins can investigate after
    // a deletion — the audit IS the history of the delete.
    const viewScope = getPermissionScope(session, "reports", "view")
    if (
      viewScope === PermissionScope.OWN &&
      !session.user.isClientRole &&
      report.consultantId !== session.user.id
    ) {
      return NextResponse.json(
        { error: "You don't have permission to view this report's audit" },
        { status: 403 }
      )
    }
    if (session.user.isClientRole && report.clientId !== session.user.clientId) {
      return NextResponse.json(
        { error: "You don't have permission to view this report's audit" },
        { status: 403 }
      )
    }

    const entries = await prisma.reportAuditLog.findMany({
      where: { reportId },
      orderBy: { createdAt: "asc" },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    })

    return NextResponse.json({ entries })
  } catch (error) {
    console.error("Error fetching report audit:", error)
    return NextResponse.json(
      { error: "Failed to fetch report audit" },
      { status: 500 }
    )
  }
}
