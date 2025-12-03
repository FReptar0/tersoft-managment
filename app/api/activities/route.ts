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
    const { monthlyReportId, day, description, contactName, startTime, endTime, hours, status } = body

    if (!monthlyReportId || !description || !contactName || hours === undefined) {
      return NextResponse.json(
        { error: "Report ID, description, contact name, and hours are required" },
        { status: 400 }
      )
    }

    const activity = await prisma.activity.create({
      data: {
        monthlyReportId,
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
