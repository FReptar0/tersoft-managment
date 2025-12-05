import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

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

    // Verify ownership - consultants can only view their own reports
    if (session.user.role === "CONSULTANT" && report.consultantId !== session.user.id) {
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
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { id } = await params
    const body = await request.json()
    const { supportTypes, observations } = body

    // Fetch report to verify ownership
    const existingReport = await prisma.monthlyReport.findUnique({
      where: { id, deletedAt: null },
    })

    if (!existingReport) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 })
    }

    // Verify ownership - consultants can only update their own reports
    if (session.user.role === "CONSULTANT" && existingReport.consultantId !== session.user.id) {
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
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { id } = await params

    // Fetch report to verify ownership and status
    const report = await prisma.monthlyReport.findUnique({
      where: { id, deletedAt: null },
    })

    if (!report) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 })
    }

    // Permission check based on role
    if (session.user.role === "CONSULTANT") {
      // Consultants can only delete their own draft reports
      if (report.consultantId !== session.user.id) {
        return NextResponse.json(
          { error: "You don't have permission to delete this report" },
          { status: 403 }
        )
      }
      // Consultants cannot delete published reports
      if (report.status === "PUBLISHED") {
        return NextResponse.json(
          { error: "Cannot delete published reports" },
          { status: 400 }
        )
      }
    } else if (session.user.role === "SUPERVISOR") {
      // Supervisors need explicit permission to delete published reports
      if (report.status === "PUBLISHED") {
        // Fetch user to check permission
        const user = await prisma.user.findUnique({
          where: { id: session.user.id },
          select: { canDeletePublishedReports: true }
        })

        if (!user?.canDeletePublishedReports) {
          return NextResponse.json(
            { error: "You don't have permission to delete published reports. Contact an administrator." },
            { status: 403 }
          )
        }
      }
    }
    // SUPERADMIN and ADMIN can always delete any report (including published ones)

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
