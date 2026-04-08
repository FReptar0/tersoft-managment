import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission, getPermissionScope } from "@/lib/permissions"
import { PermissionScope } from "@/lib/permissions"

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requirePermission("activities", "delete")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    const { id } = await params

    const activity = await prisma.activity.findUnique({
      where: { id },
      include: {
        monthlyReport: true,
      },
    })

    if (!activity || activity.deletedAt) {
      return NextResponse.json({ error: "Activity not found" }, { status: 404 })
    }

    // OWN scope: can only delete activities in own reports
    const scope = getPermissionScope(session, "activities", "delete")
    if (scope === PermissionScope.OWN && activity.monthlyReport.consultantId !== session.user.id) {
      return NextResponse.json(
        { error: "You don't have permission to delete this activity" },
        { status: 403 }
      )
    }

    const monthlyReportId = activity.monthlyReportId

    // Soft delete - set deletedAt timestamp
    await prisma.activity.update({
      where: { id },
      data: { deletedAt: new Date() },
    })

    // Recalculate total hours for the report (exclude deleted activities)
    const totalHours = await prisma.activity.aggregate({
      where: {
        monthlyReportId,
        deletedAt: null,
      },
      _sum: {
        hours: true,
      },
    })

    await prisma.monthlyReport.update({
      where: { id: monthlyReportId },
      data: {
        totalHours: totalHours._sum.hours || 0,
      },
    })

    return NextResponse.json({ message: "Activity deleted successfully" })
  } catch (error) {
    console.error("Error deleting activity:", error)
    return NextResponse.json(
      { error: "Failed to delete activity" },
      { status: 500 }
    )
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requirePermission("activities", "edit")
    if (!authResult.authorized) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }
    const { session } = authResult

    const { id } = await params
    const body = await request.json()
    const { day, description, contactName, startTime, endTime, hours, status } = body

    const existingActivity = await prisma.activity.findUnique({
      where: { id },
      include: {
        monthlyReport: true,
      },
    })

    if (!existingActivity || existingActivity.deletedAt) {
      return NextResponse.json({ error: "Activity not found" }, { status: 404 })
    }

    // OWN scope: can only update activities in own reports
    const scope = getPermissionScope(session, "activities", "edit")
    if (scope === PermissionScope.OWN && existingActivity.monthlyReport.consultantId !== session.user.id) {
      return NextResponse.json(
        { error: "You don't have permission to update this activity" },
        { status: 403 }
      )
    }

    const activity = await prisma.activity.update({
      where: { id },
      data: {
        day: day || null,
        description,
        contactName,
        startTime: startTime || null,
        endTime: endTime || null,
        hours: parseFloat(hours),
        status: status || "EN_PROCESO",
      },
    })

    // Recalculate total hours for the report (exclude deleted activities)
    const totalHours = await prisma.activity.aggregate({
      where: {
        monthlyReportId: activity.monthlyReportId,
        deletedAt: null,
      },
      _sum: {
        hours: true,
      },
    })

    await prisma.monthlyReport.update({
      where: { id: activity.monthlyReportId },
      data: {
        totalHours: totalHours._sum.hours || 0,
      },
    })

    return NextResponse.json(activity)
  } catch (error) {
    console.error("Error updating activity:", error)
    return NextResponse.json(
      { error: "Failed to update activity" },
      { status: 500 }
    )
  }
}
