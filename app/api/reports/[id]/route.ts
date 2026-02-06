import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission, getPermissionScope, hasPermission } from "@/lib/permissions"
import { PermissionScope } from "@/lib/permissions"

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
    const { supportTypes, observations } = body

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

    const report = await prisma.monthlyReport.update({
      where: { id },
      data: {
        supportTypes: supportTypes || [],
        observations,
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

    return NextResponse.json(report)
  } catch (error) {
    console.error("Error updating report:", error)
    return NextResponse.json(
      { error: "Failed to update report" },
      { status: 500 }
    )
  }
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

    // Soft delete the report
    await prisma.monthlyReport.update({
      where: { id },
      data: { deletedAt: new Date() },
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
