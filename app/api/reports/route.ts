import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission, getPermissionScope } from "@/lib/permissions"
import { PermissionScope } from "@/lib/permissions"
import { createReportSchema } from "@/lib/validations"
import { writeReportAudit } from "@/lib/audit/report"

export async function GET(request: NextRequest) {
  try {
    const authResult = await requirePermission("reports", "view")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    // Extract query parameters
    const { searchParams } = new URL(request.url)
    const page = parseInt(searchParams.get("page") || "1")
    const limit = parseInt(searchParams.get("limit") || "20")
    const search = searchParams.get("search") || ""
    const status = searchParams.get("status") || "ALL"
    const startMonth = searchParams.get("startMonth") ? parseInt(searchParams.get("startMonth")!) : null
    const startYear = searchParams.get("startYear") ? parseInt(searchParams.get("startYear")!) : null
    const endMonth = searchParams.get("endMonth") ? parseInt(searchParams.get("endMonth")!) : null
    const endYear = searchParams.get("endYear") ? parseInt(searchParams.get("endYear")!) : null
    const consultantIds = searchParams.get("consultantIds")?.split(",").filter(Boolean) || []
    const clientIds = searchParams.get("clientIds")?.split(",").filter(Boolean) || []
    const projectIds = searchParams.get("projectIds")?.split(",").filter(Boolean) || []
    const sortField = searchParams.get("sortField") || "date"
    const sortDirection = searchParams.get("sortDirection") || "desc"

    // Calculate pagination
    const skip = (page - 1) * limit

    // Build date range filter
    const dateFilters: any[] = []

    if (startYear && startMonth) {
      // Filter reports from startYear/startMonth onwards
      dateFilters.push({
        OR: [
          { year: { gt: startYear } },
          { AND: [{ year: startYear }, { month: { gte: startMonth } }] }
        ]
      })
    } else if (startYear) {
      dateFilters.push({ year: { gte: startYear } })
    } else if (startMonth) {
      dateFilters.push({ month: { gte: startMonth } })
    }

    if (endYear && endMonth) {
      // Filter reports up to endYear/endMonth
      dateFilters.push({
        OR: [
          { year: { lt: endYear } },
          { AND: [{ year: endYear }, { month: { lte: endMonth } }] }
        ]
      })
    } else if (endYear) {
      dateFilters.push({ year: { lte: endYear } })
    } else if (endMonth) {
      dateFilters.push({ month: { lte: endMonth } })
    }

    // Determine scope-based filtering
    const viewScope = getPermissionScope(session, "reports", "view")

    // Build base where clause (without status filter, for counting per-status)
    const baseWhere: any = {
      deletedAt: null,
      // OWN scope for consultants: only see their own reports
      ...(viewScope === PermissionScope.OWN && !session.user.isClientRole && {
        consultantId: session.user.id,
      }),
      // Client role: only see reports for their client
      ...(session.user.isClientRole && {
        clientId: session.user.clientId,
      }),
      // Date range filters
      ...(dateFilters.length > 0 && {
        AND: dateFilters
      }),
      // Consultant filter
      ...(consultantIds.length > 0 && {
        consultantId: {
          in: consultantIds
        }
      }),
      // Client filter
      ...(clientIds.length > 0 && {
        clientId: {
          in: clientIds
        }
      }),
      // Project filter
      ...(projectIds.length > 0 && {
        projectId: {
          in: projectIds
        }
      }),
      // Search filter (search across client name, project name, consultant name)
      ...(search && {
        OR: [
          {
            client: {
              name: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
          },
          {
            project: {
              name: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
          },
          {
            consultant: {
              name: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
          },
        ],
      }),
    }

    // Build filtered where clause (with status filter applied)
    const where: any = {
      ...baseWhere,
      ...(status !== "ALL" && { status }),
    }

    // Get total count for pagination and per-status counts in parallel
    const [totalCount, draftCount, publishedCount] = await Promise.all([
      prisma.monthlyReport.count({ where }),
      prisma.monthlyReport.count({ where: { ...baseWhere, status: "DRAFT" } }),
      prisma.monthlyReport.count({ where: { ...baseWhere, status: "PUBLISHED" } }),
    ])

    // Build orderBy clause based on sortField
    let orderBy: any = [
      { year: "desc" },
      { month: "desc" },
      { createdAt: "desc" },
    ]

    if (sortField === "client") {
      orderBy = [
        { client: { name: sortDirection } },
        { year: "desc" },
        { month: "desc" },
      ]
    } else if (sortField === "hours") {
      orderBy = [
        { totalHours: sortDirection },
        { year: "desc" },
        { month: "desc" },
      ]
    } else if (sortField === "status") {
      orderBy = [
        { status: sortDirection },
        { year: "desc" },
        { month: "desc" },
      ]
    } else if (sortField === "consultant") {
      orderBy = [
        { consultant: { name: sortDirection } },
        { year: "desc" },
        { month: "desc" },
      ]
    }
    // Default is date (year/month desc) which is already set

    // Get paginated reports
    const reports = await prisma.monthlyReport.findMany({
      where,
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
        _count: {
          select: {
            activities: {
              where: {
                deletedAt: null,
              },
            },
          },
        },
      },
      orderBy,
      skip,
      take: limit,
    })

    // Calculate pagination metadata
    const totalPages = Math.ceil(totalCount / limit)

    return NextResponse.json({
      reports,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages,
      },
      statusCounts: {
        total: draftCount + publishedCount,
        drafts: draftCount,
        published: publishedCount,
      },
    })
  } catch (error) {
    console.error("Error fetching reports:", error)
    return NextResponse.json(
      { error: "Failed to fetch reports" },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requirePermission("reports", "create")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    const body = await request.json()

    // Validate input with Zod
    const validation = createReportSchema.safeParse(body)
    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.issues },
        { status: 400 }
      )
    }

    const { clientId, projectId, month, year, supportTypes } = validation.data

    // Validate that company clients have at least one contact
    const client = await prisma.client.findUnique({
      where: { id: clientId },
      include: { contacts: true }
    })

    if (!client) {
      return NextResponse.json(
        { error: "Client not found" },
        { status: 404 }
      )
    }

    if (client.type === "COMPANY" && client.contacts.length === 0) {
      return NextResponse.json(
        { error: "Cannot create report for a company without contacts. Please add at least one contact first." },
        { status: 400 }
      )
    }

    const consultantId = session?.user?.id || ""

    // Look up any existing report for this key — including soft-deleted ones.
    // The partial unique index (see migration 20260505_partial_unique_active_monthly_reports)
    // only enforces uniqueness on non-deleted rows, so a soft-deleted row here
    // means the user previously had this report and deleted it; we restore it
    // instead of erroring, mirroring the behavior of /api/tasks/[taskId]/add-to-report.
    const existing = await prisma.monthlyReport.findFirst({
      where: {
        consultantId,
        clientId,
        projectId,
        month,
        year,
      },
    })

    if (existing && existing.deletedAt === null) {
      return NextResponse.json(
        { error: "You already have a report for this client, project, and month" },
        { status: 409 }
      )
    }

    const monthNames = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
    const period = `${monthNames[month - 1]}-${year.toString().slice(-2)}`

    // Wrap the create-or-restore branch + audit write in a single transaction
    // so the audit row can't drift from the mutation. See
    // docs/adr/0005-report-mutation-audit-log.md.
    const report = await prisma.$transaction(async (tx) => {
      if (existing) {
        const restored = await tx.monthlyReport.update({
          where: { id: existing.id },
          data: {
            deletedAt: null,
            status: "DRAFT",
            supportTypes: supportTypes || [],
            period,
            // Clear fields that the previous (deleted) row may have populated
            // while it was PUBLISHED — the restored row must look like a fresh
            // DRAFT, not a half-deleted PUBLISHED one. totalHours gets
            // recomputed from activities on the next activity mutation.
            publishedAt: null,
            pdfPath: null,
            totalHours: 0,
            observations: null,
            clientAuthorization: null,
            autoCreated: false,
          },
          include: {
            client: true,
            project: true,
            consultant: { select: { id: true, name: true } },
          },
        })

        await writeReportAudit(tx, {
          reportId: existing.id,
          userId: consultantId,
          action: "RESTORED",
          before: {
            deletedAt: existing.deletedAt?.toISOString() ?? null,
            status: existing.status,
          },
          after: { status: "DRAFT", deletedAt: null },
          metadata: {
            // Capture the original soft-delete instant so an auditor can
            // correlate the restore with the prior SOFT_DELETED row.
            originalDeletedAt: existing.deletedAt?.toISOString() ?? null,
          },
        })

        return restored
      }

      const created = await tx.monthlyReport.create({
        data: {
          clientId,
          projectId,
          consultantId,
          month,
          year,
          period,
          supportTypes: supportTypes || [],
          status: "DRAFT",
          autoCreated: false,
        },
        include: {
          client: true,
          project: true,
          consultant: { select: { id: true, name: true } },
        },
      })

      await writeReportAudit(tx, {
        reportId: created.id,
        userId: consultantId,
        action: "CREATED",
        before: null,
        after: {
          clientId,
          projectId,
          consultantId,
          month,
          year,
          supportTypes: supportTypes || [],
        },
      })

      return created
    })

    return NextResponse.json(report, { status: existing ? 200 : 201 })
  } catch (error: any) {
    console.error("Error creating report:", error)

    // Defensive: with the partial unique index + restore-on-soft-deleted logic
    // above, P2002 should be unreachable. Keep this branch as a guard against
    // a race between two concurrent creates landing the same key.
    if (error.code === 'P2002') {
      return NextResponse.json(
        { error: "A report already exists for this consultant, client, project, and month." },
        { status: 409 }
      )
    }

    return NextResponse.json(
      { error: "Failed to create report" },
      { status: 500 }
    )
  }
}
