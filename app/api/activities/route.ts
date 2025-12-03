import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"
import { createActivitySchema } from "@/lib/validations"

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const body = await request.json()

    // Validate input with Zod
    const validation = createActivitySchema.safeParse(body)
    if (!validation.success) {
      return NextResponse.json(
        { error: "Validation failed", details: validation.error.issues },
        { status: 400 }
      )
    }

    const { monthlyReportId, day, description, contactName, startTime, endTime, hours, status } = validation.data

    // Verify report ownership - consultants can only add activities to their own reports
    const report = await prisma.monthlyReport.findUnique({
      where: { id: monthlyReportId, deletedAt: null },
    })

    if (!report) {
      return NextResponse.json(
        { error: "Report not found" },
        { status: 404 }
      )
    }

    if (session.user.role === "CONSULTANT" && report.consultantId !== session.user.id) {
      return NextResponse.json(
        { error: "You don't have permission to add activities to this report" },
        { status: 403 }
      )
    }

    const activity = await prisma.activity.create({
      data: {
        monthlyReportId,
        day: day ?? null,
        description,
        contactName,
        startTime: startTime ?? null,
        endTime: endTime ?? null,
        hours,
        status: status ?? "EN_PROCESO",
      },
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

    return NextResponse.json(activity, { status: 201 })
  } catch (error) {
    console.error("Error creating activity:", error)
    return NextResponse.json(
      { error: "Failed to create activity" },
      { status: 500 }
    )
  }
}
