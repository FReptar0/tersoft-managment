import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireAuth } from "@/lib/auth-utils"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ taskId: string }> }
) {
  try {
    const authResult = await requireAuth()
    if (!authResult.authorized || !authResult.session) {
      return NextResponse.json({ error: authResult.error }, { status: authResult.status })
    }

    const { taskId } = await params
    const currentUserId = authResult.session.user.id

    // Get activities linked to this task for the current user's reports only
    const activities = await prisma.activity.findMany({
      where: {
        taskId,
        deletedAt: null,
        monthlyReport: {
          deletedAt: null,
          consultantId: currentUserId, // Only show reports created by current user
        },
      },
      include: {
        monthlyReport: {
          select: {
            id: true,
            period: true,
            month: true,
            year: true,
            client: {
              select: {
                name: true,
              },
            },
            project: {
              select: {
                name: true,
              },
            },
          },
        },
      },
      orderBy: {
        monthlyReport: {
          year: 'desc',
        },
      },
    })

    // Get unique reports (task might have multiple activities in same report)
    const uniqueReports = Array.from(
      new Map(
        activities.map(a => [
          a.monthlyReport.id,
          {
            reportId: a.monthlyReport.id,
            period: a.monthlyReport.period,
            month: a.monthlyReport.month,
            year: a.monthlyReport.year,
            client: a.monthlyReport.client.name,
            project: a.monthlyReport.project.name,
          }
        ])
      ).values()
    )

    return NextResponse.json({
      count: uniqueReports.length,
      reports: uniqueReports,
    })
  } catch (error) {
    console.error("Error fetching task report count:", error)
    return NextResponse.json(
      { error: "Failed to fetch report count" },
      { status: 500 }
    )
  }
}
