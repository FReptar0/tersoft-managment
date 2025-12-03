import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"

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

    // Fetch activity with report to verify ownership
    const activity = await prisma.activity.findUnique({
      where: { id },
      include: {
        monthlyReport: true,
      },
    })

    if (!activity || activity.deletedAt) {
      return NextResponse.json({ error: "Activity not found" }, { status: 404 })
    }

    // Verify ownership - consultants can only delete activities in their own reports
    if (session.user.role === "CONSULTANT" && activity.monthlyReport.consultantId !== session.user.id) {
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
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { id } = await params
    const body = await request.json()
    const { day, description, contactName, startTime, endTime, hours, status } = body

    // Fetch activity to verify ownership
    const existingActivity = await prisma.activity.findUnique({
      where: { id },
      include: {
        monthlyReport: true,
      },
    })

    if (!existingActivity || existingActivity.deletedAt) {
      return NextResponse.json({ error: "Activity not found" }, { status: 404 })
    }

    // Verify ownership - consultants can only update activities in their own reports
    if (session.user.role === "CONSULTANT" && existingActivity.monthlyReport.consultantId !== session.user.id) {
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
