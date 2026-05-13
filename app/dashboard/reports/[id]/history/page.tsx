import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { ArrowLeft } from "lucide-react"

import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import {
  hasPermission,
  getPermissionScope,
  PermissionScope,
} from "@/lib/permissions"
import { Breadcrumb } from "@/components/breadcrumb"
import { Button } from "@/components/ui/button"
import { AuditTimeline, type AuditEntry } from "@/components/audit/audit-timeline"

// ADR-0005 phase B — append-only audit history for one MonthlyReport.
// Gated by reports:view_audit (Supervisor+ by default per the permissions
// seed). OWN-scoped reports:view still applies, so a Supervisor with only
// OWN scope can't view another consultant's audit log.
//
// Server component: pulls the audit entries via Prisma directly so we save a
// round-trip and stream the rendered timeline to the client.

export default async function ReportHistoryPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await auth()
  if (!session) redirect("/login")

  if (!hasPermission(session, "reports", "view_audit")) {
    // Anyone landing here without view_audit shouldn't see the page; mask as
    // 404 rather than 403 to avoid leaking the existence of an audit page to
    // unauthorized roles.
    notFound()
  }

  const { id: reportId } = await params

  const report = await prisma.monthlyReport.findUnique({
    where: { id: reportId },
    select: {
      id: true,
      period: true,
      consultantId: true,
      clientId: true,
      client: { select: { name: true } },
      project: { select: { name: true } },
      consultant: { select: { name: true } },
    },
  })

  if (!report) notFound()

  // Honour OWN scope on reports:view: even with view_audit, the user can only
  // see audits for reports they could otherwise view. This matches the API
  // endpoint's gate so the two stay in sync.
  const viewScope = getPermissionScope(session, "reports", "view")
  if (
    viewScope === PermissionScope.OWN &&
    !session.user.isClientRole &&
    report.consultantId !== session.user.id
  ) {
    notFound()
  }
  if (session.user.isClientRole && report.clientId !== session.user.clientId) {
    notFound()
  }

  const entries: AuditEntry[] = (
    await prisma.reportAuditLog.findMany({
      where: { reportId },
      orderBy: { createdAt: "asc" },
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
    })
  ).map((row) => ({
    id: row.id,
    reportId: row.reportId,
    userId: row.userId,
    action: row.action,
    payload: row.payload as AuditEntry["payload"],
    createdAt: row.createdAt.toISOString(),
    user: row.user,
  }))

  return (
    <div className="space-y-6 max-w-4xl">
      <Breadcrumb
        items={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Reportes", href: "/dashboard/reports" },
          { label: report.period, href: `/dashboard/reports/${reportId}` },
          { label: "Historial" },
        ]}
      />

      <div className="flex items-center gap-2">
        <Link href={`/dashboard/reports/${reportId}`}>
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4 sm:mr-2" />
            <span className="hidden sm:inline">Volver al reporte</span>
          </Button>
        </Link>
      </div>

      <div>
        <h1 className="text-2xl sm:text-3xl font-bold break-words">
          Historial de cambios
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground mt-1 line-clamp-2">
          {report.period} · {report.client.name} · {report.project.name} ·{" "}
          {report.consultant.name}
        </p>
      </div>

      <AuditTimeline entries={entries} />
    </div>
  )
}
