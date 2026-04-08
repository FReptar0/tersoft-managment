import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requirePermission } from "@/lib/permissions"

export async function GET() {
  try {
    const authResult = await requirePermission("dashboard", "view_stats")
    if (!authResult.authorized) {
      return NextResponse.json(
        { error: authResult.error },
        { status: authResult.status }
      )
    }

    // 1. Get all projects (exclude soft-deleted)
    const projects = await prisma.project.findMany({
      where: { deletedAt: null },
      include: {
        client: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    })

    // 2. Calculate active projects (endDate is null or >= today)
    const now = new Date()
    now.setHours(0, 0, 0, 0) // Start of today
    const activeProjects = projects.filter((p) => {
      if (!p.endDate) return true
      const endDate = new Date(p.endDate)
      endDate.setHours(0, 0, 0, 0)
      return endDate >= now
    }).length

    const completedProjects = projects.length - activeProjects

    // 3. Get total hours from all monthly reports
    const totalHoursResult = await prisma.monthlyReport.aggregate({
      where: { deletedAt: null },
      _sum: { totalHours: true },
    })

    const totalHours = totalHoursResult._sum.totalHours || 0

    // 4. Group projects by client
    const clientGroups: Record<
      string,
      {
        clientId: string
        clientName: string
        projectCount: number
      }
    > = {}

    projects.forEach((project) => {
      const clientId = project.client.id
      if (!clientGroups[clientId]) {
        clientGroups[clientId] = {
          clientId,
          clientName: project.client.name,
          projectCount: 0,
        }
      }
      clientGroups[clientId].projectCount++
    })

    const projectsByClient = Object.values(clientGroups).sort(
      (a, b) => b.projectCount - a.projectCount
    )

    return NextResponse.json({
      totalProjects: projects.length,
      activeProjects,
      completedProjects,
      totalHours,
      projectsByClient,
    })
  } catch (error) {
    console.error("Error fetching project stats:", error)
    return NextResponse.json(
      { error: "Failed to fetch project stats" },
      { status: 500 }
    )
  }
}
