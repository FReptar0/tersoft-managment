import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { auth } from "@/lib/auth"
import { generateGroupedReportPDF } from "@/lib/pdf-generator"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth()
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Only ADMIN and SUPERVISOR can download bulk reports
    if (session.user.role !== "ADMIN" && session.user.role !== "SUPERVISOR") {
      return NextResponse.json(
        { error: "Only administrators and supervisors can download bulk reports" },
        { status: 403 }
      )
    }

    const { id: projectId } = await params
    const { searchParams } = new URL(request.url)
    const month = searchParams.get("month")
    const year = searchParams.get("year")

    if (!month || !year) {
      return NextResponse.json(
        { error: "Month and year parameters are required" },
        { status: 400 }
      )
    }

    // Fetch the project to get client info
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      include: {
        client: true,
      },
    })

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 })
    }

    // Fetch all published reports for this project and period with full data for PDF generation
    const reports = await prisma.monthlyReport.findMany({
      where: {
        projectId,
        month: parseInt(month),
        year: parseInt(year),
        status: "PUBLISHED",
        deletedAt: null,
      },
      include: {
        consultant: {
          select: {
            name: true,
            email: true,
          },
        },
        client: {
          select: {
            name: true,
            type: true,
            contacts: {
              where: { deletedAt: null },
              select: {
                name: true,
                email: true,
                phone: true,
                isPrimary: true,
              },
            },
          },
        },
        project: {
          select: {
            name: true,
          },
        },
        activities: {
          where: { deletedAt: null },
          orderBy: { day: "asc" },
        },
      },
    })

    if (reports.length === 0) {
      return NextResponse.json(
        { error: "No published reports found for this period" },
        { status: 404 }
      )
    }

    // Generate combined PDF with all consultant reports (multi-page)
    const { buffer, fileName } = await generateGroupedReportPDF(reports)

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Content-Length": buffer.length.toString(),
      },
    })
  } catch (error) {
    console.error("Error downloading bulk reports:", error)
    return NextResponse.json(
      { error: "Failed to download reports" },
      { status: 500 }
    )
  }
}
